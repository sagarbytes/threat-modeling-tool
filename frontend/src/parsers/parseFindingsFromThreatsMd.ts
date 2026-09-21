import type { Finding, Severity } from '../types/finding'
import { ALIASES, splitCells, getColumnIndex, getKnownFieldKey } from './parseRiskScoresMd'

function parseSeverity(level: string): Severity {
  const normalized = level?.toLowerCase().trim()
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

export function parseFindingsFromThreatsMd(threatsContent: string): Finding[] {
  const findings: Finding[] = []
  const seenIds = new Set<string>()
  const lines = threatsContent.split('\n')

  let i = 0
  while (i < lines.length) {
    const line = lines[i].trim()
    // Identify a table header row containing ID and Component (or similar target indicators)
    if (line.startsWith('|') && (line.toLowerCase().includes('| id |') || line.toLowerCase().includes('| id '))) {
      const headers = splitCells(line)
      const idIndex = getColumnIndex(headers, ALIASES.id)

      if (idIndex !== -1) {
        // Skip table separator row
        i++
        if (i < lines.length && /^\|[\s\-:|]+\|$/.test(lines[i].trim())) {
          i++
        }

        // Parse subsequent data rows belonging to this table
        while (i < lines.length) {
          const dataLine = lines[i].trim()
          if (!dataLine.startsWith('|')) break

          const cells = splitCells(dataLine)
          // Pad cells list if shorter than headers
          while (cells.length < headers.length) cells.push('')

          const id = cells[idIndex]
          // Confirm it is a valid finding ID (e.g. S-1, AG-2, etc.) and not parsed yet
          if (id && /^[a-zA-Z]+-\d+$/.test(id) && !seenIds.has(id)) {
            seenIds.add(id)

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
              } else if (key === 'severityBand') {
                finding.severityBand = parseSeverity(cellVal)
              } else if (key === 'threatDescription') {
                finding.description = cellVal
              } else if (key === 'mitigation') {
                finding.mitigation = cellVal
              } else if (key === 'tier') {
                finding.tier = cellVal || undefined
              } else if (key !== 'id') {
                finding.additionalFields = finding.additionalFields || {}
                finding.additionalFields[header] = cellVal
              }
            }
            findings.push(finding)
          }
          i++
        }
      }
    }
    i++
  }

  return findings
}
export default parseFindingsFromThreatsMd
