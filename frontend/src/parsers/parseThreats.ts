import type { ThreatsMeta, ComponentCoverage } from '../types/scan'
import type { Severity } from '../types/finding'

export function parseYamlFrontMatter(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  let fmText = ''
  
  // Try standard frontmatter
  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content.trim())
  if (fmMatch) {
    fmText = fmMatch[1]
  } else {
    // Try codeblock-wrapped frontmatter
    const codeMatch = /```yaml\r?\n([\s\S]*?)\r?\n```/.exec(content)
    if (codeMatch) {
      fmText = codeMatch[1]
    }
  }

  if (!fmText) return result

  // Remove nesting code fences inside
  fmText = fmText.replace(/```yaml\r?\n|```\r?\n/g, '')

  const lines = fmText.split(/\r?\n/)
  for (const line of lines) {
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '')
    if (key && !key.startsWith(' ')) result[key] = val
  }
  return result
}

function parseCoverageMatrix(content: string): ComponentCoverage[] {
  const tableStart = content.indexOf('## 5. Coverage Matrix')
  if (tableStart === -1) return []
  const tableSection = content.slice(tableStart, tableStart + 2000)
  const rows: ComponentCoverage[] = []
  const lines = tableSection.split(/\r?\n/)
  let headerFound = false
  for (const line of lines) {
    if (!headerFound) {
      if (/\| Component/.test(line)) { headerFound = true }
      continue
    }
    if (/^[\s|:-]+$/.test(line)) continue
    const cells = line.split('|').map(c => c.trim()).filter(Boolean)
    if (cells.length < 9) continue
    rows.push({
      component: cells[0],
      S: parseInt(cells[1]) || 0,
      T: parseInt(cells[2]) || 0,
      R: parseInt(cells[3]) || 0,
      I: parseInt(cells[4]) || 0,
      D: parseInt(cells[5]) || 0,
      E: parseInt(cells[6]) || 0,
      AG: parseInt(cells[7]) || 0,
      LLM: parseInt(cells[8]) || 0,
      total: parseInt(cells[9]) || 0,
    })
  }
  return rows
}

function parseRiskSummary(content: string): Record<Severity, number> {
  const summary: Record<Severity, number> = { Critical: 0, High: 0, Medium: 0, Low: 0, Note: 0 }
  const sectionStart = content.indexOf('### Risk Distribution')
  if (sectionStart === -1) return summary
  const section = content.slice(sectionStart, sectionStart + 400)
  const rows = section.split(/\r?\n/).filter(l => l.trim().startsWith('|'))
  for (const row of rows) {
    const cells = row.split('|').map(c => c.trim()).filter(Boolean)
    if (cells.length < 2) continue
    const levelStr = cells[0]
    const level = levelStr as Severity
    const count = parseInt(cells[1]) || 0
    if (level in summary) {
      summary[level] = count
    } else if (levelStr === 'Info' || levelStr === 'Informational') {
      summary['Note'] = count
    }
  }
  return summary
}

export function parseThreats(content: string): ThreatsMeta {
  const fm = parseYamlFrontMatter(content)
  const coverageGateStatus = (() => {
    const nested = /coverage_gate:\s*\n\s*status:\s*"?(pass|fail)"?/.exec(content)
    return (nested?.[1] ?? 'pass') as 'pass' | 'fail'
  })()

  return {
    schemaVersion: fm['schema_version'] ?? '1.0',
    date: fm['date'] ?? '',
    runId: fm['run_id'] ?? '',
    classification: fm['classification'] ?? '',
    coverageGateStatus,
    riskSummary: parseRiskSummary(content),
    componentCoverage: parseCoverageMatrix(content),
  }
}

export interface PromotedFindingEntry {
  findingNumber: number
  totalFindings: number
  component: string
  line: string
  description: string
  strideCategory: string
}

export function parsePromotedFindingsInventory(content: string): PromotedFindingEntry[] {
  const sectionStart = content.indexOf('## 0. Promoted Findings Inventory')
  if (sectionStart === -1) return []
  const sectionText = content.slice(sectionStart)
  const lines = sectionText.split(/\r?\n/)
  const entries: PromotedFindingEntry[] = []
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line.startsWith('## ')) break // stop at next section
    if (!line.startsWith('[')) continue
    
    // Parse format: [Finding 1 of 23] frontend:24 — Potential hardcoded secret... — Assigned to STRIDE category: Information Disclosure
    const match = /^\[Finding\s+(\d+)\s+of\s+(\d+)\]\s+([^:]+):([^\s—]+)?\s*—\s*(.+?)\s*—\s*Assigned to STRIDE category:\s*(.+)$/i.exec(line)
    if (match) {
      entries.push({
        findingNumber: parseInt(match[1]) || 0,
        totalFindings: parseInt(match[2]) || 0,
        component: match[3].trim(),
        line: match[4]?.trim() || 'Unknown',
        description: match[5].trim(),
        strideCategory: match[6].trim(),
      })
    }
  }
  return entries
}
