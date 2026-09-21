export interface APIEndpoint {
  method: string
  path: string
  authRequired: boolean
  file: string
}

export interface SecuritySnippet {
  reason: string
  code: string
  file: string
}

export interface Component {
  name: string
  type: 'frontend' | 'backend_service' | 'database' | 'external' | 'unknown'
  techStack: string[]
  endpoints: APIEndpoint[]
  capabilities: string[]
  internalModules: string[]
  notes: string[]
  securitySnippets: SecuritySnippet[]
  singleSignalWarning: boolean
  trustZone: string    // derived from trust boundary containment
  logicalLayer?: string // parsed from Markdown subsection headers
}

export interface TrustBoundary {
  name: string
  type: string
  components: string[]
  defaultToWorstCase: boolean
  details?: string
}

export interface DataFlow {
  id: string
  source: string
  target: string
  protocol: string
  description: string
  fileLink?: string
}

export interface ARD {
  overview: string
  components: Component[]
  trustBoundaries: TrustBoundary[]
  dataFlows: DataFlow[]
  securityNotes: string[]
}
