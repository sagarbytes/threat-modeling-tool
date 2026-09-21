import type { Finding, Severity } from './finding'
import type { ARD } from './architecture'

export interface ThreatsMeta {
  schemaVersion: string
  date: string
  runId: string
  classification: string
  coverageGateStatus: 'pass' | 'fail'
  riskSummary: Record<Severity, number>
  componentCoverage: ComponentCoverage[]
}

export interface ComponentCoverage {
  component: string
  S: number
  T: number
  R: number
  I: number
  D: number
  E: number
  AG: number
  LLM: number
  total: number
}

export interface ScanData {
  id: string               // URL-encoded outputDir path
  outputDir: string
  loadedAt: string         // ISO date string
  meta: ThreatsMeta
  ard: ARD
  findings: Finding[]
  attackTrees: Record<string, string>   // findingId → mermaid source
  reportHtml: string
  combinedReportHtml?: string      // combined-report.md rendered as HTML
  combinedReportMd?: string        // combined-report.md raw markdown (for download)
  // Derived
  findingsByComponent: Record<string, Finding[]>
  riskSummary: Record<Severity, number>
  overallScore: number
  topFindings: Finding[]
  hasRiskScores: boolean
  promotedInventory?: any[]
  methodologyHtml?: string
}

export interface ScanHistoryEntry {
  id: string
  repoName: string
  repoPath?: string
  outputDir: string
  scanDate: string
  lastOpenedAt: string
  provider?: string
  model?: string
  scanDuration?: number   // seconds
  riskSummary?: Record<Severity, number>
  overallScore?: number
  findingCount?: number
}

export interface AppSettings {
  provider: string
  apiKey: string
  model: string
  anthropicApiKey?: string
  openaiApiKey?: string
  geminiApiKey?: string
}
