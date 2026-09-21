import type { Finding, Severity } from '../types/finding'

// Concept Aliases for header name mapping
export const ALIASES: Record<string, string[]> = {
  id: ['id'],
  component: ['component', 'target'],
  maestroLayer: ['maestro layer', 'maestro_layer'],
  cvssBase: ['cvss base', 'cvss', 'cvss_base_score', 'cvss_base'],
  compositeScore: ['composite score', 'composite', 'composite_score'],
  severityBand: ['severity band', 'severity', 'severity_band', 'risk level', 'risk_level'],
  exploitability: ['exploitability', 'exploit.', 'exploitability_score'],
  scalability: ['scalability', 'scale.', 'scalability_score'],
  reachability: ['reachability', 'reach.', 'reachability_score'],
  threatDescription: ['threat', 'category', 'description', 'threat summary', 'threat_summary'],
  mitigation: ['mitigation', 'remediation', 'mitigation_action'],
  category: ['category', 'threat category'],
  tier: ['tier', 'confidence tier', 'confidence_tier', 'evidence tier', 'evidence_tier'],
  owner: ['owner', 'risk owner', 'risk_owner'],
  sla: ['sla', 'remediation sla', 'remediation_sla', 'sla_days', 'sla days'],
  disposition: ['disposition', 'risk disposition', 'risk_disposition'],
  reviewDate: ['review date', 'review_date'],
  status: ['status']
}

function parseSeverity(band: string): Severity {
  const normalized = band?.toLowerCase().trim()
  if (normalized === 'critical') return 'Critical'
  if (normalized === 'high') return 'High'
  if (normalized === 'medium') return 'Medium'
  if (normalized === 'low') return 'Low'
  if (normalized === 'info' || normalized === 'informational' || normalized === 'note') return 'Note'
  return 'Note'
}

function categoryFromId(id: string): string {
  const clean = id.toUpperCase().trim()
  if (clean.startsWith('S-')) return 'Spoofing'
  if (clean.startsWith('T-')) return 'Tampering'
  if (clean.startsWith('R-')) return 'Repudiation'
  if (clean.startsWith('I-')) return 'Information Disclosure'
  if (clean.startsWith('D-')) return 'Denial of Service'
  if (clean.startsWith('E-')) return 'Elevation of Privilege'
  if (clean.startsWith('AG-')) return 'Agentic Threat'
  if (clean.startsWith('LLM-')) return 'LLM Threat'
  return 'General'
}

// Character-by-character unescaped pipe cell splitter
export function splitCells(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inCode = false
  let escaped = false

  const trimmed = line.trim()
  if (!trimmed.startsWith('|')) return []

  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i]
    if (char === '\\') {
      escaped = !escaped
      current += char
    } else if (char === '`' && !escaped) {
      inCode = !inCode
      escaped = false
      current += char
    } else if (char === '|' && !escaped && !inCode) {
      cells.push(current)
      current = ''
    } else {
      escaped = false
      current += char
    }
  }
  cells.push(current)

  const processed = cells.map(c => c.trim())

  // Strip empty first and last elements since rows start and end with '|'
  if (trimmed.startsWith('|') && processed.length > 0) {
    processed.shift()
  }
  if (trimmed.endsWith('|') && processed.length > 0) {
    processed.pop()
  }

  return processed
}

// Normalize and match header cell text to a known concept key
export function getKnownFieldKey(header: string): string | null {
  const norm = header.toLowerCase().replace(/\*/g, '').trim()
  for (const [key, aliases] of Object.entries(ALIASES)) {
    if (aliases.includes(norm)) return key
  }
  return null
}

// Helper to find index of a column by concept aliases
export function getColumnIndex(headers: string[], aliases: string[]): number {
  const normalizedAliases = aliases.map(a => a.toLowerCase())
  return headers.findIndex(h => {
    const normalizedHeader = h.toLowerCase().replace(/\*/g, '').trim()
    return normalizedAliases.includes(normalizedHeader)
  })
}

// Parser for Markdown tables
export function parseTableRows(content: string, headerKeyword: string): { headers: string[]; rows: string[][] } | null {
  const lines = content.split('\n')
  let headerIndex = -1

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(headerKeyword)) {
      headerIndex = i
      break
    }
  }

  if (headerIndex === -1) return null

  let tableHeaderIndex = -1
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line.startsWith('|')) {
      tableHeaderIndex = i
      break
    }
    if (line.startsWith('#')) break
  }

  if (tableHeaderIndex === -1) return null

  const headers = splitCells(lines[tableHeaderIndex])
  if (headers.length === 0) return null

  let dataIndex = tableHeaderIndex + 1
  if (dataIndex < lines.length) {
    const nextLine = lines[dataIndex].trim()
    if (/^\|[\s\-:|]+\|$/.test(nextLine)) {
      dataIndex++
    }
  }

  const rows: string[][] = []
  for (let i = dataIndex; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line.startsWith('|')) break
    const cells = splitCells(line)
    while (cells.length < headers.length) cells.push('')
    rows.push(cells.slice(0, headers.length))
  }

  return { headers, rows }
}

export function parseRiskScoresMd(riskScoresContent: string, threatsContent?: string): Finding[] {
  const findings: Finding[] = []

  // 1. Parse the Scored Threat Table (Section 2) using name-based column mapping
  const tableData = parseTableRows(riskScoresContent, '## 2. Scored Threat Table')
  if (tableData) {
    const { headers, rows } = tableData
    const idIndex = getColumnIndex(headers, ALIASES.id)

    if (idIndex !== -1) {
      for (const cells of rows) {
        const id = cells[idIndex]
        if (!id || id.toLowerCase() === 'id' || /^-+$/.test(id)) continue

        const finding: Finding = {
          id,
          ruleId: `tachi/stride/${id.toLowerCase().startsWith('llm') ? 'llm-threats' : id.toLowerCase().startsWith('ag') ? 'agentic-threats' : 'general'}`,
          category: categoryFromId(id),
          description: '',
          mitigation: '',
          component: '',
          trustZone: '',
          maestroLayer: '',
          compositeScore: 0,
          cvssBase: 0,
          cvssVector: '',
          exploitability: 0,
          scalability: 0,
          reachability: 0,
          severityBand: 'Note',
          sla: '',
          disposition: '',
          reviewDate: '',
          affectedAssets: [],
          hasAttackTree: false,
          additionalFields: {}
        }

        for (let j = 0; j < headers.length; j++) {
          const header = headers[j]
          const cellVal = cells[j]
          const key = getKnownFieldKey(header)

          if (key === 'component') {
            finding.component = cellVal
          } else if (key === 'maestroLayer') {
            finding.maestroLayer = cellVal
          } else if (key === 'cvssBase') {
            finding.cvssBase = parseFloat(cellVal) || 0
          } else if (key === 'compositeScore') {
            finding.compositeScore = parseFloat(cellVal.replace(/\*/g, '')) || 0
          } else if (key === 'severityBand') {
            finding.severityBand = parseSeverity(cellVal)
          } else if (key === 'exploitability') {
            finding.exploitability = parseFloat(cellVal) || 0
          } else if (key === 'scalability') {
            finding.scalability = parseFloat(cellVal) || 0
          } else if (key === 'reachability') {
            finding.reachability = parseFloat(cellVal) || 0
          } else if (key === 'threatDescription') {
            finding.description = cellVal
          } else if (key === 'mitigation') {
            finding.mitigation = cellVal
          } else if (key === 'tier') {
            finding.tier = cellVal || undefined
          } else if (key !== 'id') {
            // Store additional unrecognized columns
            finding.additionalFields = finding.additionalFields || {}
            finding.additionalFields[header] = cellVal
          }
        }
        findings.push(finding)
      }
    }
  }

  // 2. Parse Dimensional Breakdown (Section 3) details
  const dimensionalIndex = riskScoresContent.indexOf('## 3. Dimensional Breakdown')
  if (dimensionalIndex !== -1) {
    const afterDimensional = riskScoresContent.slice(dimensionalIndex)
    const sections = afterDimensional.split('### ').slice(1) // skip the header title

    for (const section of sections) {
      const lines = section.split('\n')
      const firstLine = lines[0].trim()
      const matchId = /^([a-zA-Z0-9-]+)\s+(.+)$/.exec(firstLine)
      if (!matchId) continue

      const id = matchId[1]
      const finding = findings.find(f => f.id === id)
      if (!finding) continue

      for (const line of lines) {
        if (line.includes('CVSS Base:')) {
          const cvssMatch = /Base:\*\*?\s*([\d.]+)\s*\(([^)]+)\)/.exec(line)
          if (cvssMatch) {
            finding.cvssBase = parseFloat(cvssMatch[1]) || 0
            finding.cvssVector = cvssMatch[2]
          }
        } else if (line.includes('Exploitability:')) {
          const m = /Exploitability:\*\*?\s*([\d.]+)/.exec(line)
          if (m) finding.exploitability = parseFloat(m[1]) || 0
        } else if (line.includes('Scalability:')) {
          const m = /Scalability:\*\*?\s*([\d.]+)/.exec(line)
          if (m) finding.scalability = parseFloat(m[1]) || 0
        } else if (line.includes('Reachability:')) {
          const m = /Reachability:\*\*?\s*([\d.]+)/.exec(line)
          if (m) finding.reachability = parseFloat(m[1]) || 0
        }
      }
    }
  }

  // 3. Parse Governance Fields (Section 4) using name-based column mapping
  const govData = parseTableRows(riskScoresContent, '## 4. Governance Fields')
  if (govData) {
    const { headers, rows } = govData
    const idIndex = getColumnIndex(headers, ALIASES.id)

    if (idIndex !== -1) {
      for (const cells of rows) {
        const id = cells[idIndex]
        const finding = findings.find(f => f.id === id)
        if (!finding) continue

        for (let j = 0; j < headers.length; j++) {
          if (j === idIndex) continue
          const header = headers[j]
          const cellVal = cells[j]
          const key = getKnownFieldKey(header)

          if (key === 'sla') {
            finding.sla = cellVal
          } else if (key === 'disposition') {
            finding.disposition = cellVal
          } else if (key === 'reviewDate') {
            finding.reviewDate = cellVal
          } else {
            finding.additionalFields = finding.additionalFields || {}
            finding.additionalFields[header] = cellVal
          }
        }
      }
    }
  }

  // 4. Enrich Mitigations from threats.md if available using unescaped pipe splitting
  if (threatsContent) {
    const lines = threatsContent.split('\n')
    for (const line of lines) {
      if (!line.startsWith('|')) continue
      const cells = splitCells(line)
      if (cells.length < 2) continue
      const id = cells[0]

      if (/^[a-zA-Z0-9-]+$/.test(id)) {
        const finding = findings.find(f => f.id === id)
        if (finding) {
          const lastCell = cells[cells.length - 1]
          if (lastCell && lastCell !== 'Mitigation') {
            finding.mitigation = lastCell
          }
        }
      }
    }
  }

  return findings
}
export default parseRiskScoresMd
