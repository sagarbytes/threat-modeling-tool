export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Note'

export interface Finding {
  id: string                // e.g. "S-1"
  ruleId: string            // e.g. "tachi/stride/spoofing"
  category: string          // e.g. "Spoofing"
  description: string       // message.text
  mitigation: string        // message.markdown
  component: string         // logicalLocations[0].name
  trustZone: string         // logicalLocations[0].fullyQualifiedName prefix
  maestroLayer: string      // properties["maestro-layer"]
  compositeScore: number    // properties["security-severity"]
  cvssBase: number          // properties["cvss-base-score"]
  cvssVector: string        // properties["cvss-vector"]
  exploitability: number    // properties["exploitability"]
  scalability: number       // properties["scalability"]
  reachability: number      // properties["reachability"]
  severityBand: Severity
  sla: string               // properties["remediation-sla"]
  disposition: string       // properties["risk-disposition"]
  reviewDate: string        // properties["review-date"]
  affectedAssets: string[]
  hasAttackTree: boolean    // populated after attack-trees are loaded
  tier?: string             // parsed from threats.md or SARIF if present
  additionalFields?: Record<string, string> // generic map for unrecognized columns
}

export const SEVERITY_ORDER: Record<Severity, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
  Note: 4,
}
