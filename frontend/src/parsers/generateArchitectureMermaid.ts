import type { ARD, Component } from '../types/architecture'

// Helper to clean names for Mermaid compatibility
export function cleanNodeId(name: string): string {
  return 'node_' + name.replace(/[^a-zA-Z0-9_]/g, '_')
}

export function generateArchitectureMermaid(ard: ARD): string {
  let code = 'graph TD\n'
  
  // Custom styles & class definitions to make the graph look highly premium
  code += '  classDef default fill:#f9fafb,stroke:#d1d5db,stroke-width:1px,color:#111827;\n'
  code += '  classDef frontend fill:#eff6ff,stroke:#2563eb,stroke-width:1.5px,color:#1e40af;\n'
  code += '  classDef backend fill:#f0fdf4,stroke:#16a34a,stroke-width:1.5px,color:#166534;\n'
  code += '  classDef database fill:#fdf2f8,stroke:#db2777,stroke-width:1.5px,color:#9d174d;\n'
  code += '  classDef external fill:#fffbeb,stroke:#d97706,stroke-width:1.5px,color:#92400e;\n\n'

  const componentMap = new Map(ard.components.map(c => [c.name, c]))
  const componentsInBoundaries = new Set<string>()

  // Helper to define a node inside Mermaid
  const getNodeDef = (comp: Component): string => {
    const id = cleanNodeId(comp.name)
    const escapedName = comp.name.replace(/"/g, '\\"')
    if (comp.type === 'database') {
      return `${id}[("${escapedName}")]`
    }
    if (comp.type === 'external') {
      return `${id}["☁️ ${escapedName}"]`
    }
    if (comp.type === 'frontend') {
      return `${id}["💻 ${escapedName}"]`
    }
    return `${id}["⚙️ ${escapedName}"]`
  }

  // 1. Render trust boundaries (subgraphs)
  if (ard.trustBoundaries && ard.trustBoundaries.length > 0) {
    ard.trustBoundaries.forEach((boundary, index) => {
      const boundaryId = `tb_${index}`
      code += `  subgraph ${boundaryId} ["🛡️ ${boundary.name} (${boundary.type})"]\n`
      
      boundary.components.forEach(compName => {
        const comp = componentMap.get(compName)
        if (comp) {
          componentsInBoundaries.add(compName)
          code += `    ${getNodeDef(comp)}\n`
        }
      })
      
      code += '  end\n'
      code += `  style ${boundaryId} fill:#fafafa,stroke:#9ca3af,stroke-width:1.5px,stroke-dasharray: 5 5\n\n`
    })
  }

  // 2. Render remaining components not in any trust boundary
  ard.components.forEach(comp => {
    if (!componentsInBoundaries.has(comp.name)) {
      code += `  ${getNodeDef(comp)}\n`
    }
  })
  code += '\n'

  // 3. Render data flows (edges)
  ard.dataFlows.forEach(flow => {
    const sourceId = cleanNodeId(flow.source)
    const targetId = cleanNodeId(flow.target)
    
    // Define source/target if they weren't in components list to avoid broken flows
    if (!componentMap.has(flow.source)) {
      code += '  ' + sourceId + '["' + flow.source.replace(/"/g, '\\"') + '"]\n'
    }
    if (!componentMap.has(flow.target)) {
      code += '  ' + targetId + '["' + flow.target.replace(/"/g, '\\"') + '"]\n'
    }

    const hasProtocol = flow.protocol && flow.protocol !== 'unknown'
    const label = hasProtocol ? `|"${flow.protocol}"|` : ''
    code += `  ${sourceId} -->${label} ${targetId}\n`
  })
  code += '\n'

  // 4. Assign class styles to components
  ard.components.forEach(comp => {
    const id = cleanNodeId(comp.name)
    if (comp.type === 'frontend') {
      code += `  class ${id} frontend;\n`
    } else if (comp.type === 'database') {
      code += `  class ${id} database;\n`
    } else if (comp.type === 'external') {
      code += `  class ${id} external;\n`
    } else {
      code += `  class ${id} backend;\n`
    }
  })

  return code
}
