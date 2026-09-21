import type { ARD, Component, TrustBoundary, DataFlow, APIEndpoint, SecuritySnippet } from '../types/architecture'

// ─── Section splitter ─────────────────────────────────────────────────────────

function splitSections(md: string): Record<string, string> {
  const sections: Record<string, string> = {}
  const headingRe = /^## (.+)$/gm
  let match: RegExpExecArray | null
  const positions: { title: string; start: number }[] = []
  while ((match = headingRe.exec(md)) !== null) {
    positions.push({ title: match[1].trim(), start: match.index })
  }
  for (let i = 0; i < positions.length; i++) {
    const end = i + 1 < positions.length ? positions[i + 1].start : md.length
    sections[positions[i].title] = md.slice(positions[i].start, end)
  }
  return sections
}

// ─── Component type inference ─────────────────────────────────────────────────

function inferComponentType(sectionName: string, name: string): Component['type'] {
  const sl = sectionName.toLowerCase()
  const nl = name.toLowerCase()
  if (sl.includes('frontend')) return 'frontend'
  if (sl.includes('database')) return 'database'
  if (sl.includes('external')) return 'external'
  if (nl.includes('database') || nl.includes('db') || nl.includes('sqlite') || nl.includes('nosql') || nl.includes('redis') || nl.includes('mongo') || nl.includes('postgres')) return 'database'
  return 'backend_service'
}

// ─── Endpoint parser ──────────────────────────────────────────────────────────

function parseEndpoints(block: string): APIEndpoint[] {
  const endpointRe = /`(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+([^`]+)`\s*\((Auth Required|No Auth)\)\s*\[File:\s*`([^`]+)`\]/g
  const endpoints: APIEndpoint[] = []
  let m: RegExpExecArray | null
  while ((m = endpointRe.exec(block)) !== null) {
    endpoints.push({
      method: m[1],
      path: m[2].trim(),
      authRequired: m[3] === 'Auth Required',
      file: m[4].trim(),
    })
  }
  return endpoints
}

// ─── Security snippets parser ─────────────────────────────────────────────────

function parseSecuritySnippets(block: string): SecuritySnippet[] {
  const snippets: SecuritySnippet[] = []
  // Match >[!WARNING] blocks with reason and code
  const warnRe = />\s*\[!WARNING\][^\n]*\n>\s*\*\*(?:Security Review Promoted Source Snippet|Snippet from).*?\*\*.*?\n>\s*Reason:\s*\*([^*]+)\*\n([\s\S]*?)(?=\n>\s*\[!WARNING\]|$)/g
  let m: RegExpExecArray | null
  while ((m = warnRe.exec(block)) !== null) {
    const reason = m[1].trim()
    const codeBlock = m[2]
    // Extract code from ```...```
    const codeMatch = /```[\w]*\n([\s\S]*?)```/g.exec(codeBlock)
    const code = codeMatch ? codeMatch[1].trim() : ''
    // Try to extract file name from snippet header
    const fileMatch = /Snippet from `([^`]+)`/.exec(m[0])
    snippets.push({ reason, code, file: fileMatch?.[1] ?? '' })
  }
  return snippets
}

// ─── Promoted findings in architecture.md Section 5 ──────────────────────────

function parsePromotedFindings(section5: string): Map<string, SecuritySnippet[]> {
  const map = new Map<string, SecuritySnippet[]>()
  // Split by ### Component: name
  const compRe = /### Component:\s*(.+)$/gm
  let match: RegExpExecArray | null
  const positions: { name: string; start: number }[] = []
  while ((match = compRe.exec(section5)) !== null) {
    positions.push({ name: match[1].trim(), start: match.index })
  }
  for (let i = 0; i < positions.length; i++) {
    const end = i + 1 < positions.length ? positions[i + 1].start : section5.length
    const block = section5.slice(positions[i].start, end)
    map.set(positions[i].name, parseSecuritySnippets(block))
  }
  return map
}

// ─── Core Components section parser ──────────────────────────────────────────

function parseCoreComponents(section: string, promotedMap: Map<string, SecuritySnippet[]>): Component[] {
  const components: Component[] = []
  // Split into subsections (Frontend Applications, Backend Services, Databases, External)
  const subRe = /^### (.+)$/gm
  let match: RegExpExecArray | null
  const subsections: { title: string; start: number }[] = []
  while ((match = subRe.exec(section)) !== null) {
    subsections.push({ title: match[1].trim(), start: match.index })
  }

  for (let s = 0; s < subsections.length; s++) {
    const sEnd = s + 1 < subsections.length ? subsections[s + 1].start : section.length
    const subContent = section.slice(subsections[s].start, sEnd)
    const subTitle = subsections[s].title

    // Split by #### component name
    const compRe = /^#### (.+?)(\s*\*\(single-signal — verify\)\*)?$/gm
    let cm: RegExpExecArray | null
    const compPositions: { name: string; singleSignal: boolean; start: number }[] = []
    while ((cm = compRe.exec(subContent)) !== null) {
      compPositions.push({
        name: cm[1].trim(),
        singleSignal: !!cm[2],
        start: cm.index,
      })
    }

    for (let c = 0; c < compPositions.length; c++) {
      const cEnd = c + 1 < compPositions.length ? compPositions[c + 1].start : subContent.length
      const block = subContent.slice(compPositions[c].start, cEnd)
      const compName = compPositions[c].name

      // Tech stack
      const techMatch = /\*\*Technology Stack\*\*:\s*(.+)$/.exec(block.split('\n').find(l => l.includes('Technology Stack')) ?? '')
      const techRaw = techMatch?.[1]?.trim() ?? ''
      const techStack = techRaw ? techRaw.split(/[,;]/).map(t => t.trim()).filter(Boolean) : []

      // Capabilities
      const capMatch = /\*\*Architectural Capabilities\*\*:([\s\S]*?)(?=\*\*|$)/.exec(block)
      const capabilities: string[] = []
      if (capMatch) {
        const capLines = capMatch[1].split('\n').filter(l => l.trim().startsWith('-'))
        for (const line of capLines) {
          const content = line.replace(/^[\s-]+/, '').trim()
          if (content) capabilities.push(content)
        }
      }

      // Internal modules
      const modMatch = /\*\*Internal Modules[^:]*\*\*:\s*`([^`]+)`/.exec(block)
      const internalModules = modMatch ? modMatch[1].split(',').map(m => m.trim()) : []

      // Architecture notes
      const notes: string[] = []
      const noteMatch = /\*\*Architecture Note\*\*:\s*(.+)$/.exec(block.split('\n').find(l => l.includes('Architecture Note')) ?? '')
      if (noteMatch) notes.push(noteMatch[1].trim())

      components.push({
        name: compName,
        type: inferComponentType(subTitle, compName),
        techStack,
        endpoints: parseEndpoints(block),
        capabilities,
        internalModules,
        notes,
        securitySnippets: promotedMap.get(compName) ?? [],
        singleSignalWarning: compPositions[c].singleSignal,
        trustZone: '', // populated later from trust boundaries
        logicalLayer: subTitle,
      })
    }
  }

  return components
}

// ─── Trust Boundaries parser ──────────────────────────────────────────────────

function parseTrustBoundaries(section: string): TrustBoundary[] {
  const boundaries: TrustBoundary[] = []
  const boundaryRe = /^### Boundary:\s*(.+?)\s*\(Type:\s*`([^`]+)`\)/gm
  let match: RegExpExecArray | null
  const positions: { name: string; type: string; start: number }[] = []
  while ((match = boundaryRe.exec(section)) !== null) {
    positions.push({ name: match[1].trim(), type: match[2].trim(), start: match.index })
  }
  for (let i = 0; i < positions.length; i++) {
    const end = i + 1 < positions.length ? positions[i + 1].start : section.length
    const block = section.slice(positions[i].start, end)

    const compMatch = /\*\*Contained Components\*\*:\s*(.+)$/.exec(
      block.split('\n').find(l => l.includes('Contained Components')) ?? ''
    )
    const comps = compMatch ? compMatch[1].split(',').map(c => c.trim()).filter(Boolean) : []

    const stanceMatch = /`defaultToWorstCase\s*=\s*(true|false)`/.exec(block)
    const worstCase = stanceMatch?.[1] === 'true'

    const detailMatch = /\*\*Details\*\*:\s*(.+)$/.exec(
      block.split('\n').find(l => l.includes('Details')) ?? ''
    )

    boundaries.push({
      name: positions[i].name,
      type: positions[i].type,
      components: comps,
      defaultToWorstCase: worstCase,
      details: detailMatch?.[1]?.trim(),
    })
  }
  return boundaries
}

// ─── Data Flows parser ────────────────────────────────────────────────────────

function parseDataFlows(section: string): DataFlow[] {
  const flows: DataFlow[] = []

  // High-level paths (bullet list)
  const highLevelRe = /^- `(.+?)` -> `(.+?)`/gm
  let m: RegExpExecArray | null
  while ((m = highLevelRe.exec(section)) !== null) {
    flows.push({
      id: `hl-${m[1]}-${m[2]}`,
      source: m[1].trim(),
      target: m[2].trim(),
      protocol: 'unknown',
      description: '',
    })
  }

  // Linked data flow table rows: | id | source | target | protocol | description | fileLink |
  const tableRe = /^\|\s*`?([^|`]+)`?\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*`?([^|`]+)`?\s*\|\s*([^|]+)\|\s*`?([^|`]*)`?\s*\|/gm
  while ((m = tableRe.exec(section)) !== null) {
    const id = m[1].replace(/`/g, '').trim()
    if (id === 'ID' || id === '---') continue // skip header/divider
    
    const source = m[2].replace(/`/g, '').trim()
    const target = m[3].replace(/`/g, '').trim()
    const protocol = m[4].replace(/`/g, '').trim()
    const description = m[5].trim()
    const fileLink = m[6].replace(/`/g, '').trim() || undefined

    flows.push({
      id,
      source,
      target,
      protocol,
      description,
      fileLink,
    })
  }

  // Deduplicate by id (linked table takes precedence over high-level)
  const seen = new Set<string>()
  const deduped: DataFlow[] = []
  for (let i = flows.length - 1; i >= 0; i--) {
    if (!seen.has(flows[i].id)) {
      seen.add(flows[i].id)
      deduped.unshift(flows[i])
    }
  }
  return deduped
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function parseArchitecture(content: string): ARD {
  const sections = splitSections(content)

  // Extract overview from beginning (before first ##)
  const firstSection = Object.keys(sections)[0]
  const firstPos = firstSection ? content.indexOf('## ') : content.length
  const overview = content.slice(0, firstPos).replace(/^# .+\n/, '').trim()

  // Promoted findings (Section 5)
  const sec5Key = Object.keys(sections).find(k => k.includes('Promoted'))
  const promotedMap = sec5Key ? parsePromotedFindings(sections[sec5Key]) : new Map<string, SecuritySnippet[]>()

  // Core components (Section 1)
  const sec1Key = Object.keys(sections).find(k => /1\.|Core Components/i.test(k))
  const components = sec1Key ? parseCoreComponents(sections[sec1Key], promotedMap) : []

  // Trust boundaries (Section 2)
  const sec2Key = Object.keys(sections).find(k => /2\.|Trust Bound/i.test(k))
  const trustBoundaries = sec2Key ? parseTrustBoundaries(sections[sec2Key]) : []

  // Populate trustZone on components
  for (const boundary of trustBoundaries) {
    for (const compName of boundary.components) {
      const comp = components.find(c => c.name === compName)
      if (comp) comp.trustZone = boundary.name
    }
  }

  // Data flows (Section 3)
  const sec3Key = Object.keys(sections).find(k => /3\.|Data Flow/i.test(k))
  const dataFlows = sec3Key ? parseDataFlows(sections[sec3Key]) : []

  // Security notes (Section 4)
  const sec4Key = Object.keys(sections).find(k => /4\.|Security.+Note/i.test(k))
  const securityNotes: string[] = []
  if (sec4Key) {
    const noteLines = sections[sec4Key].split('\n').filter(l => l.trim().startsWith('*'))
    for (const line of noteLines) {
      securityNotes.push(line.replace(/^\*\s*/, '').trim())
    }
  }

  return { overview, components, trustBoundaries, dataFlows, securityNotes }
}
