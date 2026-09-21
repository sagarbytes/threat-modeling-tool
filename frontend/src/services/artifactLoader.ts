/**
 * Artifact Loader Service
 * 
 * This is the dedicated loading layer that sits between Electron IPC and the
 * parser layer. It is the single place responsible for:
 *   1. Reading all artifact files from the output directory via IPC
 *   2. Passing raw content to the appropriate parsers
 *   3. Assembling the complete ScanData object
 *   4. Deriving computed fields (findingsByComponent, topFindings, overallScore)
 * 
 * No page or component should ever read files directly — always go through this layer.
 * 
 * Electron → ArtifactLoader → Parser Layer → Application State → React Components
 */

import type { ScanData, ThreatsMeta } from '../types/scan'
import type { ARD } from '../types/architecture'
import type { Finding, Severity } from '../types/finding'
import { parseSarif } from '../parsers/parseSarif'
import { parseArchitecture } from '../parsers/parseArchitecture'
import { parseThreats, parsePromotedFindingsInventory } from '../parsers/parseThreats'
import { parseRiskScoresMd } from '../parsers/parseRiskScoresMd'
import { parseFindingsFromThreatsMd } from '../parsers/parseFindingsFromThreatsMd'
import { filenameToFindingId, extractMermaidSource } from '../parsers/parseAttackTrees'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

interface ElectronAPI {
  readFile: (path: string) => Promise<{ ok: boolean; content?: string; error?: string }>
  readFileIfExists: (path: string) => Promise<{ ok: boolean; content?: string | null; error?: string }>
  listDir: (path: string) => Promise<{ ok: boolean; entries?: DirEntry[]; error?: string }>
  fileExists: (path: string) => Promise<boolean>
  writeFile: (path: string, content: string) => Promise<{ ok: boolean; error?: string }>
  openInFinder: (path: string) => Promise<void>
  openDirectory: () => Promise<string | null>
  openFile: (filters: { name: string; extensions: string[] }[]) => Promise<string | null>
  openMultipleFiles: (filters: { name: string; extensions: string[] }[]) => Promise<string[] | null>
  saveDirectory: (defaultPath: string) => Promise<string | null>
  readHistory: () => Promise<{ ok: boolean; history: ScanHistoryEntryRaw[] }>
  writeHistory: (history: unknown[]) => Promise<{ ok: boolean; error?: string }>
  readSettings: () => Promise<{ ok: boolean; settings: Record<string, string>; error?: string }>
  writeSettings: (updates: Record<string, string>) => Promise<{ ok: boolean; error?: string }>
  getTachiDir: () => Promise<string>
  startScan: (opts: ScanStartOpts) => Promise<{ ok: boolean; error?: string }>
  cancelScan: () => Promise<{ ok: boolean }>
  onScanLog: (cb: (line: string) => void) => () => void
  onScanComplete: (cb: (result: { ok: boolean; error?: string }) => void) => () => void
  getVersion: () => Promise<string>
  getDefaultOutputBase: () => Promise<string>
  exportPdf: (opts: { defaultFileName?: string }) => Promise<{ ok: boolean; canceled?: boolean; filePath?: string; error?: string }>
}

interface DirEntry {
  name: string
  isDir: boolean
  path: string
}

interface ScanHistoryEntryRaw {
  id: string
  repoName: string
  repoPath?: string
  outputDir: string
  scanDate: string
  lastOpenedAt: string
  provider?: string
  model?: string
  scanDuration?: number
  riskSummary?: Record<string, number>
  overallScore?: number
  findingCount?: number
}

interface ScanStartOpts {
  inputType: 'directory' | 'ard' | 'url'
  inputPath: string
  outputDir: string
  provider: string
  model: string
  apiKey?: string
}

// ─── Path helpers ─────────────────────────────────────────────────────────────

function join(...parts: string[]): string {
  return parts.join('/').replace(/\/+/g, '/')
}

function encodeScanId(outputDir: string): string {
  return encodeURIComponent(outputDir)
}

// ─── Validation ───────────────────────────────────────────────────────────────

// ─── File Mapper & Validation ──────────────────────────────────────────────────

export function mapFilesByRole(paths: string[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const p of paths) {
    const filename = p.split(/[/\\]/).pop() || ''
    const lower = filename.toLowerCase()

    if (lower === 'architecture.md' || lower === 'architecture_discovered.md') {
      map['architecture.md'] = p
    } else if (lower === 'threats.md') {
      map['threats.md'] = p
    } else if (lower === 'threat-report.md') {
      map['threat-report.md'] = p
    } else if (lower === 'risk-scores.sarif') {
      map['risk-scores.sarif'] = p
    } else if (lower === 'risk-scores.md') {
      map['risk-scores.md'] = p
    } else if (lower === 'threats.sarif') {
      map['threats.sarif'] = p
    } else {
      const match = /^([a-zA-Z0-9]+-\d+)(?:-attack-tree)?\.md$/i.exec(filename)
      if (match) {
        const findingId = match[1].toUpperCase()
        map[`attack-tree-${findingId}`] = p
      }
    }
  }
  return map
}

export function validateFileMap(fileMap: Record<string, string>): {
  valid: boolean
  missing: string[]
} {
  const missing: string[] = []
  if (!fileMap['architecture.md']) missing.push('architecture.md')
  if (!fileMap['threats.md']) missing.push('threats.md')
  return {
    valid: missing.length === 0,
    missing
  }
}

export async function validateOutputDir(outputDir: string): Promise<{
  valid: boolean
  hasRiskSarif: boolean
  hasThreats: boolean
  hasArchitecture: boolean
  missing: string[]
}> {
  const api = window.electronAPI
  const files = {
    riskSarif: join(outputDir, 'risk-scores.sarif'),
    riskMd: join(outputDir, 'risk-scores.md'),
    threats: join(outputDir, 'threats.md'),
    architecture: join(outputDir, 'architecture.md'),
  }
  const [hasRiskSarif, hasRiskMd, hasThreats, hasArchitecture] = await Promise.all([
    api.fileExists(files.riskSarif),
    api.fileExists(files.riskMd),
    api.fileExists(files.threats),
    api.fileExists(files.architecture),
  ])
  const missing: string[] = []
  if (!hasThreats) missing.push('threats.md')
  if (!hasArchitecture) missing.push('architecture.md')
  return {
    valid: hasThreats && hasArchitecture,
    hasRiskSarif: hasRiskSarif || hasRiskMd,
    hasThreats,
    hasArchitecture,
    missing,
  }
}

// ─── In-memory Combined Report Builder ───────────────────────────────────────
// Mirrors generate_combined_report.py logic for use in the frontend when
// combined-report.md is not available on disk (custom imports, older scans).

interface CombinedReportInputs {
  threatsMd: string
  reportMd: string
  riskMd: string
  attackTrees: Record<string, string> // findingId → mermaid source
}

function extractHeadingBlock(text: string, headingRegex: RegExp): string {
  const m = headingRegex.exec(text)
  if (!m) return ''
  const levelStr = m[0].match(/^#+/)
  const level = levelStr ? levelStr[0].length : 2
  const start = m.index + m[0].length
  const rest = text.slice(start)
  // Stop at: next heading of equal or higher level OR a --- horizontal rule on its own line
  const stopPat = new RegExp(`(\n#{1,${level}}[\\s#]|\n---\\s*\n)`)
  const stop = stopPat.exec(rest)
  return stop ? rest.slice(0, stop.index).trim() : rest.trim()
}

function severityBadge(level: string): string {
  const map: Record<string, string> = {
    critical: '🔴 **CRITICAL**',
    high: '🟠 **HIGH**',
    medium: '🟡 **MEDIUM**',
    low: '🟢 **LOW**',
    note: '🔵 **NOTE**',
  }
  return map[level.toLowerCase()] ?? `**${level.toUpperCase()}**`
}

interface RiskRow {
  id: string; category: string; component: string; maestro: string
  cvss: string; exploit: string; scal: string; reach: string
  composite: string; severity: string; assets: string
}

function parseRiskTable(riskMd: string): RiskRow[] {
  const section = extractHeadingBlock(riskMd, /^##\s+2\.\s+Scored Threat Table/m)
  const rows: RiskRow[] = []
  let headerCols: string[] = []
  const severityWords = ['critical', 'high', 'medium', 'low', 'note']

  for (const line of section.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('|')) continue
    // Skip divider rows (only dashes and pipes)
    if (/^\|[-\s|]+\|$/.test(t)) continue
    const parts = t.split('|').slice(1, -1).map(p => p.trim())
    if (parts.length < 2) continue

    // Detect header row: first col is "ID" (case-insensitive) or no header yet
    const firstLower = parts[0].toLowerCase().replace(/\s+/g, '')
    if (headerCols.length === 0 || firstLower === 'id') {
      headerCols = parts.map(p => p.toLowerCase().replace(/[^a-z0-9]/g, ''))
      continue
    }

    if (parts.length < 4) continue

    // Column lookup helper
    const col = (...names: string[]): string => {
      for (const name of names) {
        const idx = headerCols.findIndex(h => h === name || h.includes(name))
        if (idx >= 0 && idx < parts.length) return parts[idx]
      }
      return ''
    }

    const id = col('id') || parts[0]
    const category = col('category') || ''
    const component = col('component', 'comp') || ''
    const maestro = col('maestrolayer', 'maestro', 'layer') || ''
    let cvss = col('cvss') || ''
    const exploit = col('exploit', 'exploitability') || ''
    const scal = col('scale', 'scal', 'scalability') || ''
    const reach = col('reach', 'reachability') || ''
    let composite = col('composite') || ''
    let severity = col('severity', 'severityband', 'band') || ''
    const assets = col('affectedassets', 'assets') || ''

    // Safety net: if severity looks like a number or SLA ("7d", "24h"), scan for keyword
    if (!severityWords.includes(severity.toLowerCase())) {
      const found = parts.find(p => severityWords.includes(p.toLowerCase()))
      if (found) severity = found
    }

    // If composite is empty or non-numeric, use the value just before the severity column
    if (!composite || isNaN(parseFloat(composite))) {
      const sevIdx = parts.findIndex(p => severityWords.includes(p.toLowerCase()))
      if (sevIdx > 0) composite = parts[sevIdx - 1]
    }

    rows.push({ id, category, component, maestro, cvss, exploit, scal, reach, composite, severity, assets })
  }
  return rows
}


function parseRiskDimensional(riskMd: string): Record<string, string> {
  const section3 = extractHeadingBlock(riskMd, /^##\s+3\.\s+Dimensional Breakdown/m)
  const result: Record<string, string> = {}
  const subPat = /^###\s+([\w-]+)\s+—/gm
  let m: RegExpExecArray | null
  const matches: { id: string; start: number }[] = []
  while ((m = subPat.exec(section3)) !== null) {
    matches.push({ id: m[1], start: m.index + m[0].length })
  }
  for (let i = 0; i < matches.length; i++) {
    const end = i + 1 < matches.length ? matches[i + 1].start - matches[i + 1].id.length - 10 : section3.length
    result[matches[i].id] = section3.slice(matches[i].start, end).trim()
  }
  return result
}

function parseRiskSummaryTable(riskMd: string): Record<string, string> {
  const summary: Record<string, string> = {}
  const severityWords = ['critical', 'high', 'medium', 'low', 'note']

  // Try specific heading patterns only — do NOT fall back to whole-doc scan
  // (whole-doc scan picks up numeric data rows from dimensional breakdown)
  const patterns: RegExp[] = [
    /^###\s+Severity Distribution/m,
    /\*\*Severity Distribution[:\*\s]*/m,
  ]
  let section = ''
  for (const pat of patterns) {
    section = extractHeadingBlock(riskMd, pat)
    if (section) break
  }
  if (!section) return summary // caller will derive counts from riskRows

  for (const line of section.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('|') || /^\|[-\s|]+\|$/.test(t)) continue
    const parts = t.split('|').slice(1, -1).map(p => p.trim())
    if (parts.length < 2) continue
    const label = parts[0].replace(/[^a-zA-Z]/g, '').toLowerCase()
    if (severityWords.includes(label)) {
      const key = label.charAt(0).toUpperCase() + label.slice(1)
      // Only accept values that are pure numbers
      const count = parts[1].trim()
      if (/^\d+$/.test(count)) summary[key] = count
    }
  }
  return summary
}


function parseYamlMeta(threats_md: string): Record<string, string> {
  // Strip ```yaml ... ``` fences some LLMs wrap around frontmatter
  const stripped = threats_md.replace(/^```ya?ml\s*\n/m, '').replace(/\n```\s*$/m, '')
  const fm = stripped.match(/^---\s*\n([\s\S]*?)\n---\s*/m)
  if (!fm) return {}
  const meta: Record<string, string> = {}
  for (const key of ['date', 'classification', 'run_id', 'schema_version']) {
    const m = fm[1].match(new RegExp(`${key}:\\s*["']?([^"'\\n]+)["']?`))
    if (m) meta[key] = m[1].trim()
  }
  return meta
}

function formatPfiTableTS(pfiText: string): string {
  if (!pfiText || !pfiText.trim()) return '*No promoted findings inventoried.*'

  const lines = pfiText.trim().split('\n')
  const tableRows: string[] = []
  const pattern = /^\[Finding\s+(\d+)\s+of\s+\d+\]\s+([^—\n]+?)\s*—\s*(.*?)\s*—\s*Assigned to STRIDE category:\s*(.*)$/i

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('>')) continue
    const m = trimmed.match(pattern)
    if (m) {
      tableRows.push(`| **${m[1].trim()}** | \`${m[2].trim()}\` | ${m[3].trim()} | **${m[4].trim()}** |`)
    } else if (trimmed.startsWith('[Finding')) {
      const clean = trimmed.replace(/^\[Finding\s+\d+\s+of\s+\d+\]\s*/, '')
      const parts = clean.split('—').map(p => p.trim())
      if (parts.length >= 2) {
        tableRows.push(`| • | \`${parts[0]}\` | ${parts.slice(1).join(' — ')} | Unclassified |`)
      }
    }
  }

  if (tableRows.length > 0) {
    return [
      '| # | Source Location & Line | Finding Description | STRIDE Category |',
      '|---|------------------------|---------------------|-----------------|',
      ...tableRows
    ].join('\n')
  }
  return pfiText
}

function getTargetInputSourceTS(meta: Record<string, string>): string {
  const inp = (meta['input_format'] ?? '').toLowerCase()
  const src = (meta['source'] ?? '').toLowerCase()

  if (inp.includes('git') || src.includes('git') || src.includes('github') || src.includes('http')) {
    return '`Git Repository URL`'
  }
  if (inp.includes('ard') || src.includes('ard') || inp.includes('markdown')) {
    return '`ARD (Use existing markdown ARD)`'
  }

  return '`Codebase (Scan directory)` *(Default)*'
}


export function buildCombinedReportInMemory(inputs: CombinedReportInputs): string {
  const { threatsMd, reportMd, riskMd, attackTrees } = inputs
  if (!threatsMd && !reportMd && !riskMd) return ''

  const meta = parseYamlMeta(threatsMd)
  const today = meta['date'] ?? new Date().toISOString().split('T')[0]
  const classification = (meta['classification'] ?? 'confidential').toUpperCase()
  const runId = meta['run_id'] ?? 'N/A'
  const schemaVersion = meta['schema_version'] ?? '1.4'

  const riskRows = parseRiskTable(riskMd)
  const riskDimensional = parseRiskDimensional(riskMd)

  // Derive severity distribution directly from parsed rows (most reliable)
  const countBySev = (sev: string) => riskRows.filter(r => r.severity.toLowerCase() === sev).length
  const riskSummary: Record<string, string> = {
    Critical: String(countBySev('critical')),
    High: String(countBySev('high')),
    Medium: String(countBySev('medium')),
    Low: String(countBySev('low')),
    Note: String(countBySev('note')),
  }

  const critical = riskRows.filter(r => r.severity.toLowerCase() === 'critical')
  const high = riskRows.filter(r => r.severity.toLowerCase() === 'high')
  const medium = riskRows.filter(r => r.severity.toLowerCase() === 'medium')
  const lowNote = riskRows.filter(r => ['low', 'note'].includes(r.severity.toLowerCase()))

  const execSummary = extractHeadingBlock(reportMd, /^##\s+1\.\s+Executive Summary/m)
  const archOverview = extractHeadingBlock(reportMd, /^##\s+2\.\s+Architecture/m)
  const remediation = extractHeadingBlock(reportMd, /^##\s+6\.\s+Remediation Roadmap/m)
  const methodologyLimits = extractHeadingBlock(reportMd, /^##\s+7\.\s+Methodology/m)
  const riskExec = extractHeadingBlock(riskMd, /^##\s+1\.\s+Executive Summary/m)
  const govTable = extractHeadingBlock(riskMd, /^##\s+4\.\s+Governance Fields/m) || extractHeadingBlock(riskMd, /^##\s+4\.\s+Governance/m)
  const scoringMethod = extractHeadingBlock(riskMd, /^##\s+5\.\s+Scoring Methodology/m) || extractHeadingBlock(riskMd, /^##\s+3\.\s+Scoring Methodology/m)
  const pfiSection = extractHeadingBlock(threatsMd, /^##\s+0\.\s+Promoted Findings Inventory/m)

  const lines: string[] = []

  const findingDetail = (r: RiskRow) => {
    const fid = r.id
    const dim = riskDimensional[fid] ?? ''
    const at = attackTrees[fid] ?? ''
    lines.push(`### ${fid} — ${r.category} — Composite Score ${r.composite}`)
    lines.push('')
    lines.push('| Field | Value |')
    lines.push('|-------|-------|')
    lines.push(`| **Severity** | ${severityBadge(r.severity)} |`)
    lines.push(`| **Component** | \`${r.component}\` |`)
    lines.push(`| **MAESTRO Layer** | ${r.maestro} |`)
    lines.push(`| **CVSS Base Score** | ${r.cvss} |`)
    lines.push(`| **Exploitability** | ${r.exploit} |`)
    lines.push(`| **Scalability** | ${r.scal} |`)
    lines.push(`| **Reachability** | ${r.reach} |`)
    lines.push(`| **Composite Score** | **${r.composite}** |`)
    lines.push(`| **Affected Assets** | ${r.assets} |`)
    lines.push('')
    if (dim) {
      lines.push('**Dimensional Analysis:**')
      lines.push('')
      lines.push(dim)
      lines.push('')
    }
    if (at) {
      lines.push('**Attack Tree:**')
      lines.push('')
      lines.push('```mermaid')
      lines.push(at)
      lines.push('```')
      lines.push('')
    }
    lines.push('---')
    lines.push('')
  }

  const targetName = meta['target_system'] ?? meta['project_name'] ?? 'Target Application Architecture'
  const targetInputSource = getTargetInputSourceTS(meta)

  // Cover
  lines.push('<!-- combined-report.md — Auto-generated by tachi. Do not hand-edit. -->')
  lines.push('')
  lines.push('---')
  lines.push('')
  lines.push('<div align="center">')
  lines.push('')
  lines.push('# Threat Modeling & Security Risk Assessment')
  lines.push(`### **Target Assessment Scope:** \`${targetName}\``)
  lines.push('')
  lines.push('</div>')
  lines.push('')
  lines.push('| Assessment Executive Metadata | Specification / Value |')
  lines.push('|-------------------------------|-----------------------|')
  lines.push(`| **Target Application / Repository** | \`${targetName}\` |`)
  lines.push(`| **Target Input Source** | ${targetInputSource} |`)
  lines.push(`| **Assessment Date** | ${today} |`)
  lines.push(`| **Data Classification** | \`${classification}\` |`)
  lines.push(`| **Total Scored Findings** | **${riskRows.length}** |`)
  lines.push(`| **Threat Modeling Framework** | \`OWASP STRIDE & MAESTRO Security Model\` |`)
  lines.push(`| **Assessment Execution Run ID** | \`${runId}\` |`)
  lines.push(`| **Engine & Schema Version** | \`v${schemaVersion}\` |`)
  lines.push('')
  lines.push('### 📊 Severity Distribution Breakdown')
  lines.push('')
  lines.push('| Severity Band | Count | Governance Action SLA |')
  lines.push('|---------------|-------|-----------------------|')
  lines.push(`| ${severityBadge('Critical')} | **${riskSummary['Critical'] ?? '0'}** | Immediate Emergency Fix (**24 Hours**) |`)
  lines.push(`| ${severityBadge('High')} | **${riskSummary['High'] ?? '0'}** | High Priority Fix (**7 Days**) |`)
  lines.push(`| ${severityBadge('Medium')} | **${riskSummary['Medium'] ?? '0'}** | Standard Remediation (**30 Days**) |`)
  lines.push(`| ${severityBadge('Low')} | **${riskSummary['Low'] ?? '0'}** | Routine Maintenance (**90 Days**) |`)
  lines.push(`| ${severityBadge('Note')} | **${riskSummary['Note'] ?? '0'}** | Informational / Guidance |`)
  lines.push('')
  lines.push('---')
  lines.push('')
  lines.push('> [!NOTE]')
  lines.push('> ### 📐 Risk Scoring Notation, Formulas & Scaling Matrix')
  lines.push('> ')
  lines.push('> All security findings are evaluated using a multi-dimensional risk scoring model combining intrinsic CVSS v3.1 base metrics with contextual environmental threat vectors.')
  lines.push('> ')
  lines.push('> #### **1. Composite Risk Score Calculation Formula**')
  lines.push('> $$\\text{Composite Score} = (0.35 \\times \\text{CVSS}) + (0.30 \\times \\text{Exploitability}) + (0.15 \\times \\text{Scalability}) + (0.20 \\times \\text{Reachability})$$')
  lines.push('> ')
  lines.push('> #### **2. Metric Component Scaling ($0.0 - 10.0$)**')
  lines.push('> - **CVSS Base Score ($35\\%$)**: Intrinsic severity score based on CVSS v3.1 standard (Attack Vector, Privileges Required, Scope, Impact).')
  lines.push('> - **Exploitability Metric ($30\\%$)**: Rates technical skill requirements, prerequisite access barriers, automation capability, and detection difficulty.')
  lines.push('> - **Scalability Metric ($15\\%$)**: Rates attack repeatability across targets, concurrent blast radius, and compute resource bounds.')
  lines.push('> - **Reachability Metric ($20\\%$)**: Rates network perimeter location, trust boundary positioning, and architectural defense-in-depth controls.')
  lines.push('> ')
  lines.push('> #### **3. Severity Classification Matrix**')
  lines.push('> | Severity Band | Composite Score Range | Action Required & SLA |')
  lines.push('> |---------------|-----------------------|-----------------------|')
  lines.push('> | 🔴 **CRITICAL** | **9.0 – 10.0** | Emergency mitigation required within **24 Hours** |')
  lines.push('> | 🟠 **HIGH** | **7.0 – 8.9** | Scheduled engineering fix required within **7 Days** |')
  lines.push('> | 🟡 **MEDIUM** | **4.0 – 6.9** | Standard sprint backlog item; fix within **30 Days** |')
  lines.push('> | 🟢 **LOW** | **0.1 – 3.9** | Review during routine maintenance (**90 Days**) |')
  lines.push('> | 🔵 **NOTE** | **0.0** | Informational security best practice |')
  lines.push('')
  lines.push('---')
  lines.push('')

  // §1 Executive Summary
  lines.push('## 1. Executive Summary')
  lines.push('')
  lines.push(execSummary || '*Executive summary not available.*')
  lines.push('')
  lines.push('---')
  lines.push('')

  // §2 Architecture
  lines.push('## 2. Architecture & Attack Surface Overview')
  lines.push('')
  lines.push(archOverview || '*Architecture overview not available.*')
  lines.push('')
  lines.push('---')
  lines.push('')

  // §3 Risk Score Summary
  lines.push('## 3. Risk Score Summary')
  lines.push('')
  if (riskExec) { lines.push(riskExec); lines.push('') }
  if (riskRows.length > 0) {
    lines.push('### All Findings — Sorted by Risk Score')
    lines.push('')
    lines.push('| ID | Category | Component | CVSS | Exploit | Scal. | Reach | Composite | Severity | Affected Assets |')
    lines.push('|----|----------|-----------|------|---------|-------|-------|-----------|----------|-----------------|')
    for (const r of riskRows) {
      lines.push(`| ${r.id} | ${r.category} | ${r.component} | ${r.cvss} | ${r.exploit} | ${r.scal} | ${r.reach} | **${r.composite}** | ${severityBadge(r.severity)} | ${r.assets} |`)
    }
    lines.push('')
    lines.push('> **Composite formula:** `0.35 × CVSS + 0.30 × Exploitability + 0.15 × Scalability + 0.20 × Reachability`')
  }
  lines.push('')
  lines.push('---')
  lines.push('')

  // §4 Critical
  if (critical.length > 0) {
    lines.push('## 4. 🔴 Critical Findings')
    lines.push('')
    lines.push('> These findings represent immediate, high-confidence risks requiring urgent remediation.')
    lines.push('')
    critical.forEach(findingDetail)
  }

  // §5 High
  if (high.length > 0) {
    lines.push('## 5. 🟠 High Findings')
    lines.push('')
    lines.push('> High-severity findings that should be addressed within the remediation SLA (typically 7 days).')
    lines.push('')
    high.forEach(findingDetail)
  }

  // §6 Medium
  if (medium.length > 0) {
    lines.push('## 6. 🟡 Medium Findings')
    lines.push('')
    lines.push('| ID | Category | Component | CVSS | Composite | Affected Assets |')
    lines.push('|----|----------|-----------|------|-----------|-----------------|')
    for (const r of medium) {
      lines.push(`| ${r.id} | ${r.category} | ${r.component} | ${r.cvss} | **${r.composite}** | ${r.assets} |`)
    }
    lines.push('')
    lines.push('---')
    lines.push('')
  }

  // §7 Low/Note
  if (lowNote.length > 0) {
    lines.push('## 7. 🟢 Low & Note Findings')
    lines.push('')
    lines.push('> These findings have been retained and dispositioned. They are primarily SAST false positives or low-risk observations.')
    lines.push('')
    lines.push('| ID | Category | Component | CVSS | Composite | Severity | Affected Assets |')
    lines.push('|----|----------|-----------|------|-----------|----------|-----------------|')
    for (const r of lowNote) {
      lines.push(`| ${r.id} | ${r.category} | ${r.component} | ${r.cvss} | ${r.composite} | ${severityBadge(r.severity)} | ${r.assets} |`)
    }
    lines.push('')
    lines.push('---')
    lines.push('')
  }

  // §8 Remediation
  lines.push('## 8. Remediation Roadmap')
  lines.push('')
  lines.push(remediation || '*Remediation roadmap not available.*')
  lines.push('')
  lines.push('---')
  lines.push('')

  // §9 Governance
  lines.push('## 9. Governance & SLA')
  lines.push('')
  lines.push(govTable || '*Governance table not available.*')
  lines.push('')
  lines.push('---')
  lines.push('')

  // §10 Promoted Findings Inventory
  if (pfiSection) {
    lines.push('## 10. Promoted Findings Inventory')
    lines.push('')
    lines.push('> Structured catalog of source-code security findings inventoried during static & architectural analysis.')
    lines.push('')
    lines.push(formatPfiTableTS(pfiSection))
    lines.push('')
    lines.push('---')
    lines.push('')
  }

  // §11 Scoring Methodology
  lines.push('## 11. Scoring Methodology')
  lines.push('')
  lines.push(scoringMethod || '*Scoring methodology not available.*')
  lines.push('')
  lines.push('---')
  lines.push('')

  // §12 Methodology/Limitations
  lines.push('## 12. Methodology, Coverage & Limitations')
  lines.push('')
  lines.push(methodologyLimits || '*Methodology and limitations section not available.*')
  lines.push('')
  lines.push('---')
  lines.push('')

  lines.push(`*This combined report was auto-generated by tachi on ${today}. Classification: CONFIDENTIAL. Do not distribute without authorisation.*`)
  lines.push('')

  return lines.join('\n')
}

// ─── Main loader ──────────────────────────────────────────────────────────────

export async function loadScan(input: string): Promise<ScanData> {
  const api = window.electronAPI
  let fileMap: Record<string, string> = {}
  console.log('[ArtifactLoader] Starting loadScan with input:', input)
  let isCustomFileMap = false
  let outputDir = ''

  if (input.startsWith('custom:')) {
    isCustomFileMap = true
    console.log('[ArtifactLoader] Detected custom file map import')
    try {
      fileMap = JSON.parse(decodeURIComponent(input.substring(7)))
      console.log('[ArtifactLoader] Parsed custom fileMap successfully:', fileMap)
    } catch (e: any) {
      console.error('[ArtifactLoader] JSON parse of custom file map failed:', e)
      throw new Error('Failed to parse custom file mapping')
    }
    const archPath = fileMap['architecture.md']
    outputDir = archPath ? archPath.substring(0, archPath.lastIndexOf('/')) : ''
  } else {
    outputDir = input
    console.log('[ArtifactLoader] Loading standard directory scan:', outputDir)
    const p = (filename: string) => join(outputDir, filename)
    fileMap = {
      'risk-scores.sarif': p('risk-scores.sarif'),
      'risk-scores.md': p('risk-scores.md'),
      'threats.sarif': p('threats.sarif'),
      'threats.md': p('threats.md'),
      'architecture.md': p('architecture.md'),
      'threat-report.md': p('threat-report.md'),
      'combined-report.md': p('combined-report.md'),
    }
  }

  console.log('[ArtifactLoader] Resolving files to read in parallel...')
  // 1. Read all files in parallel
  const [
    riskSarifResult,
    threatsSarifResult,
    threatsResult,
    archResult,
    reportResult,
    riskScoresMdResult,
    combinedReportResult,
  ] = await Promise.all([
    fileMap['risk-scores.sarif'] ? api.readFileIfExists(fileMap['risk-scores.sarif']) : Promise.resolve({ ok: true, content: null }),
    fileMap['threats.sarif'] ? api.readFileIfExists(fileMap['threats.sarif']) : Promise.resolve({ ok: true, content: null }),
    fileMap['threats.md'] ? api.readFileIfExists(fileMap['threats.md']) : Promise.resolve({ ok: true, content: null }),
    fileMap['architecture.md'] ? api.readFileIfExists(fileMap['architecture.md']).then(r =>
      r.ok && r.content ? r : (fileMap['architecture_discovered.md'] ? api.readFileIfExists(fileMap['architecture_discovered.md']) : Promise.resolve({ ok: true, content: null }))
    ) : Promise.resolve({ ok: true, content: null }),
    fileMap['threat-report.md'] ? api.readFileIfExists(fileMap['threat-report.md']) : Promise.resolve({ ok: true, content: null }),
    fileMap['risk-scores.md'] ? api.readFileIfExists(fileMap['risk-scores.md']) : Promise.resolve({ ok: true, content: null }),
    fileMap['combined-report.md'] ? api.readFileIfExists(fileMap['combined-report.md']) : Promise.resolve({ ok: true, content: null }),
  ])
  console.log('[ArtifactLoader] All file reads resolved. File checks:', {
    riskSarif: !!riskSarifResult.content,
    threatsSarif: !!threatsSarifResult.content,
    threatsMd: !!threatsResult.content,
    architecture: !!archResult.content,
    threatReport: !!reportResult.content,
    riskScoresMd: !!riskScoresMdResult.content,
    combinedReport: !!combinedReportResult.content,
  })

  // 2. Parse attack trees
  console.log('[ArtifactLoader] Parsing attack trees...')
  let attackTrees: Record<string, string> = {}
  try {
    if (!isCustomFileMap) {
      const attackTreesDir = join(outputDir, 'attack-trees')
      const atListResult = await api.listDir(attackTreesDir)
      if (atListResult.ok && atListResult.entries) {
        const atFiles = atListResult.entries.filter(e => !e.isDir && e.name.endsWith('.md'))
        console.log(`[ArtifactLoader] Found ${atFiles.length} attack trees to load`)
        const atContents = await Promise.all(atFiles.map(f => api.readFile(f.path)))
        for (let i = 0; i < atFiles.length; i++) {
          if (atContents[i].ok && atContents[i].content) {
            const findingId = filenameToFindingId(atFiles[i].name)
            attackTrees[findingId] = extractMermaidSource(atContents[i].content!)
          }
        }
      }
    } else {
      // Custom files: match 'attack-tree-ID' keys
      const atKeys = Object.keys(fileMap).filter(k => k.startsWith('attack-tree-'))
      console.log(`[ArtifactLoader] Found ${atKeys.length} custom attack trees mapping keys`)
      const atContents = await Promise.all(atKeys.map(k => api.readFile(fileMap[k])))
      for (let i = 0; i < atKeys.length; i++) {
        if (atContents[i].ok && atContents[i].content) {
          const findingId = atKeys[i].substring(12) // strip 'attack-tree-'
          attackTrees[findingId] = extractMermaidSource(atContents[i].content!)
        }
      }
    }
    console.log('[ArtifactLoader] Attack trees parsed successfully')
  } catch (err) {
    console.error('[ArtifactLoader] Failed to parse attack trees:', err)
  }

  // 3. Parse findings
  console.log('[ArtifactLoader] Parsing findings...')
  let findings: Finding[] = []
  let hasRiskScores = false

  try {
    // Establish primary findings list from threats.md STRIDE/AI tables
    if (threatsResult.ok && threatsResult.content) {
      console.log('[ArtifactLoader] Loading baseline findings from threats.md STRIDE tables')
      findings = parseFindingsFromThreatsMd(threatsResult.content)
    }

    // Load supplementary scoring findings from secondary files
    let scoredFindings: Finding[] = []
    if (riskSarifResult.ok && riskSarifResult.content) {
      console.log('[ArtifactLoader] Parsing risk scores from risk-scores.sarif')
      scoredFindings = parseSarif(riskSarifResult.content)
      hasRiskScores = true
    } else if (threatsSarifResult.ok && threatsSarifResult.content) {
      console.log('[ArtifactLoader] Parsing findings from threats.sarif')
      scoredFindings = parseSarif(threatsSarifResult.content)
      hasRiskScores = true
    } else if (riskScoresMdResult.ok && riskScoresMdResult.content) {
      console.log('[ArtifactLoader] Parsing risk scores from risk-scores.md')
      scoredFindings = parseRiskScoresMd(riskScoresMdResult.content, threatsResult.content || undefined)
      hasRiskScores = true
    }

    // Enrich the canonical findings with parsed scoring metadata
    if (scoredFindings.length > 0) {
      for (const sf of scoredFindings) {
        const canonical = findings.find(f => f.id === sf.id)
        if (canonical) {
          console.log(`[ArtifactLoader] Enriched finding ${sf.id} with CVSS metrics and risk scores`)
          canonical.compositeScore = sf.compositeScore
          canonical.cvssBase = sf.cvssBase
          canonical.cvssVector = sf.cvssVector
          canonical.exploitability = sf.exploitability
          canonical.scalability = sf.scalability
          canonical.reachability = sf.reachability
          canonical.severityBand = sf.severityBand
          canonical.sla = sf.sla
          canonical.disposition = sf.disposition
          canonical.reviewDate = sf.reviewDate
          canonical.affectedAssets = sf.affectedAssets
          if (sf.mitigation) {
            canonical.mitigation = sf.mitigation
          }
          if (sf.maestroLayer) {
            canonical.maestroLayer = sf.maestroLayer
          }
          if (sf.tier) {
            canonical.tier = sf.tier
          }
          if (sf.additionalFields) {
            canonical.additionalFields = {
              ...canonical.additionalFields,
              ...sf.additionalFields
            }
          }
        } else {
          console.warn(`risk-scores.md contains scoring for unknown finding ID '${sf.id}' — ignored, no matching finding in threats.md`)
        }
      }
    }

    console.log(`[ArtifactLoader] Found and enriched ${findings.length} findings. hasRiskScores:`, hasRiskScores)
  } catch (err) {
    console.error('[ArtifactLoader] Failed to parse findings:', err)
  }

  // Mark which findings have attack trees
  for (const finding of findings) {
    finding.hasAttackTree = finding.id in attackTrees
  }

  // Secondary: architecture.md
  console.log('[ArtifactLoader] Parsing architecture...')
  let ard: ARD = { overview: '', components: [], trustBoundaries: [], dataFlows: [], securityNotes: [] }
  try {
    if (archResult.ok && archResult.content) {
      ard = parseArchitecture(archResult.content)
    }
    console.log('[ArtifactLoader] Architecture parsed with components count:', ard.components.length)
  } catch (err) {
    console.error('[ArtifactLoader] Failed to parse architecture:', err)
  }

  // Tertiary: threats.md metadata
  console.log('[ArtifactLoader] Parsing threats meta...')
  let meta: ThreatsMeta = {
    schemaVersion: '1.0', date: '', runId: '', classification: '',
    coverageGateStatus: 'pass',
    riskSummary: { Critical: 0, High: 0, Medium: 0, Low: 0, Note: 0 },
    componentCoverage: [],
  }
  let promotedInventory: any[] = []
  try {
    if (threatsResult.ok && threatsResult.content) {
      meta = parseThreats(threatsResult.content)
      promotedInventory = parsePromotedFindingsInventory(threatsResult.content)
    }
    console.log('[ArtifactLoader] Threats meta parsed')
  } catch (err) {
    console.error('[ArtifactLoader] Failed to parse threats metadata:', err)
  }

  // Threat report HTML
  console.log('[ArtifactLoader] Rendering threat-report markdown...')
  let reportHtml = ''
  if (reportResult.ok && reportResult.content) {
    try {
      const raw = await marked(reportResult.content)
      reportHtml = DOMPurify.sanitize(raw)
      console.log('[ArtifactLoader] Threat report markdown rendered successfully')
    } catch (err) {
      console.error('[ArtifactLoader] Error during markdown parse of reportHtml:', err)
    }
  }

  // Combined report — load from disk or assemble in-memory
  console.log('[ArtifactLoader] Loading combined report...')
  let combinedReportMd = ''
  let combinedReportHtml = ''
  try {
    if (combinedReportResult.ok && combinedReportResult.content) {
      // Loaded from disk (standard scan)
      combinedReportMd = combinedReportResult.content
      console.log('[ArtifactLoader] Combined report loaded from disk')
    } else {
      // Assemble in-memory (custom import or scan pre-dates combined report feature)
      combinedReportMd = buildCombinedReportInMemory({
        threatsMd: threatsResult.content || '',
        reportMd: reportResult.content || '',
        riskMd: riskScoresMdResult.content || '',
        attackTrees: attackTrees,
      })
      if (combinedReportMd) {
        console.log('[ArtifactLoader] Combined report assembled in-memory')
      }
    }
    if (combinedReportMd) {
      const rawHtml = await marked(combinedReportMd)
      combinedReportHtml = DOMPurify.sanitize(rawHtml)
    }
  } catch (err) {
    console.error('[ArtifactLoader] Failed to load/assemble combined report:', err)
  }

  // 4. Derive computed fields
  console.log('[ArtifactLoader] Deriving computed fields...')
  const findingsByComponent: Record<string, Finding[]> = {}
  for (const f of findings) {
    if (!findingsByComponent[f.component]) findingsByComponent[f.component] = []
    findingsByComponent[f.component].push(f)
  }

  const riskSummary: Record<Severity, number> = { Critical: 0, High: 0, Medium: 0, Low: 0, Note: 0 }
  for (const f of findings) {
    riskSummary[f.severityBand] = (riskSummary[f.severityBand] ?? 0) + 1
  }

  const overallScore = findings.length > 0
    ? Math.max(...findings.map(f => f.compositeScore))
    : 0

  const topFindings = [...findings]
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .slice(0, 5)

  // Use custom serialized fileMap as scan ID if custom file mapping, otherwise standard outputDir (decoded)
  const scanId = isCustomFileMap ? input : outputDir
  console.log('[ArtifactLoader] Scan assembly complete. scanId:', scanId)

  return {
    id: scanId,
    outputDir,
    loadedAt: new Date().toISOString(),
    meta,
    ard,
    findings,
    attackTrees,
    reportHtml,
    combinedReportHtml: combinedReportHtml || undefined,
    combinedReportMd: combinedReportMd || undefined,
    findingsByComponent,
    riskSummary,
    overallScore,
    topFindings,
    hasRiskScores,
    promotedInventory
  }
}
