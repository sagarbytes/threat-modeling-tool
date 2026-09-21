import type { Finding, Severity } from '../types/finding'

// Maps SARIF ruleId to human-readable category
function categoryFromRuleId(ruleId: string): string {
  const map: Record<string, string> = {
    'tachi/stride/spoofing': 'Spoofing',
    'tachi/stride/tampering': 'Tampering',
    'tachi/stride/repudiation': 'Repudiation',
    'tachi/stride/information-disclosure': 'Information Disclosure',
    'tachi/stride/denial-of-service': 'Denial of Service',
    'tachi/stride/elevation-of-privilege': 'Elevation of Privilege',
    'tachi/ai/agentic-threats': 'Agentic Threat',
    'tachi/ai/llm-threats': 'LLM Threat',
  }
  return map[ruleId] ?? ruleId.split('/').pop() ?? ruleId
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

function safeNum(val: unknown): number {
  const n = parseFloat(String(val))
  return isNaN(n) ? 0 : n
}

export function parseSarif(content: string): Finding[] {
  let sarif: any
  try {
    sarif = JSON.parse(content)
  } catch {
    return []
  }

  const runs = sarif?.runs ?? []
  if (runs.length === 0) return []

  const run = runs[0]
  const results: any[] = run?.results ?? []

  return results.map((result): Finding => {
    const props = result.properties ?? {}
    const logLoc = result.locations?.[0]?.logicalLocations?.[0] ?? {}
    const fqn: string = logLoc.fullyQualifiedName ?? ''
    const trustZone = fqn.includes('/') ? fqn.split('/')[0] : fqn

    const assets = props.affected_assets ?? []

    return {
      id: result.partialFingerprints?.['findingId/v1'] ?? result.ruleId ?? 'UNKNOWN',
      ruleId: result.ruleId ?? '',
      category: categoryFromRuleId(result.ruleId ?? ''),
      description: result.message?.text ?? '',
      mitigation: result.message?.markdown ?? '',
      component: logLoc.name ?? '',
      trustZone,
      maestroLayer: props['maestro-layer'] ?? '',
      compositeScore: safeNum(props['security-severity']),
      cvssBase: safeNum(props['cvss-base-score']),
      cvssVector: props['cvss-vector'] ?? '',
      exploitability: safeNum(props['exploitability']),
      scalability: safeNum(props['scalability']),
      reachability: safeNum(props['reachability']),
      severityBand: parseSeverity(props['severity-band'] ?? result.level),
      sla: props['remediation-sla'] ?? '',
      disposition: props['risk-disposition'] ?? '',
      reviewDate: props['review-date'] ?? '',
      affectedAssets: Array.isArray(assets) ? assets : [],
      hasAttackTree: false, // populated later by artifactLoader
    }
  })
}
