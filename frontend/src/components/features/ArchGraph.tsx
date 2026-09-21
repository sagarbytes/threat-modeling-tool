import React, { useMemo, useState, useEffect } from 'react'
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  Panel,
  MarkerType,
  useReactFlow,
  ReactFlowProvider
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { ARD, Component } from '../../types/architecture'
import type { Finding } from '../../types/finding'
import ComponentNode from './ComponentNode'
import LayerGroupNode from './LayerGroupNode'

// Register custom node types
const nodeTypes = {
  componentNode: ComponentNode,
  boundaryNode: LayerGroupNode
}

interface ArchGraphProps {
  ard: ARD
  findingsByComponent: Record<string, Finding[]>
  selectedComponent: string | null
  onSelectComponent: (componentName: string | null) => void
}

function ArchGraphInner({
  ard,
  findingsByComponent,
  selectedComponent,
  onSelectComponent
}: ArchGraphProps) {

  const { fitView, setCenter, getNode } = useReactFlow()

  // Track collapsed layers. Collapses any layer that contains > 3 components on load.
  const [collapsedLayers, setCollapsedLayers] = useState<Set<string>>(new Set())
  const [hasInitializedCollapsed, setHasInitializedCollapsed] = useState(false)

  useEffect(() => {
    if (!hasInitializedCollapsed && ard.components.length > 0) {
      const initial = new Set<string>()
      const counts: Record<string, number> = {}
      ard.components.forEach(c => {
        const layer = c.logicalLayer || 'Other'
        counts[layer] = (counts[layer] || 0) + 1
      })
      Object.entries(counts).forEach(([layer, count]) => {
        if (count > 3) {
          initial.add(layer)
        }
      })
      setCollapsedLayers(initial)
      setHasInitializedCollapsed(true)
    }
  }, [ard, hasInitializedCollapsed])

  const handleToggleCollapse = (layerName: string) => {
    setCollapsedLayers(prev => {
      const next = new Set(prev)
      if (next.has(layerName)) {
        next.delete(layerName)
      } else {
        next.add(layerName)
        if (selectedComponent) {
          const comp = ard.components.find(c => c.name === selectedComponent)
          if (comp && (comp.logicalLayer || 'Other') === layerName) {
            onSelectComponent(null)
          }
        }
      }
      return next
    })
  }

  // Layout logic for components and edges (horizontal flow columns, no bounding box containers)
  const { nodes, edges } = useMemo(() => {
    const nodesList: any[] = []
    const edgesList: any[] = []

    // Helper to map component to column index (0: Client, 1: Frontend, 2: Backend/Logic, 3: DB/APIs)
    const getComponentColIdx = (c: Component): number => {
      const name = c.name.toLowerCase()
      const layer = (c.logicalLayer || '').toLowerCase()
      
      if (name.includes('client') || name.includes('user') || layer.includes('client') || layer.includes('user')) {
        return 0
      }
      if (name.includes('frontend') || name.includes('ui') || name.includes('web') || layer.includes('frontend') || layer.includes('ui') || layer.includes('web')) {
        return 1
      }
      if (name.includes('database') || name.includes('db') || name.includes('sqlite') || name.includes('marsdb') || name.includes('data') || layer.includes('database') || layer.includes('db') || layer.includes('store')) {
        return 3
      }
      if (name.includes('api') || name.includes('external') || layer.includes('external') || layer.includes('saas')) {
        return 3
      }
      // Backend/logic (routes, lib, server, juice-shop, etc.)
      return 2
    }

    const colWidth = 260
    const colSpacing = 120
    const rowHeight = 110
    const startX = 50
    const startY = 100

    // Group components by column
    const colComps: Record<number, Component[]> = { 0: [], 1: [], 2: [], 3: [] }
    
    // Sort components to columns
    ard.components.forEach(c => {
      const col = getComponentColIdx(c)
      colComps[col].push(c)
    })

    // Track occupied columns
    const columnsWithNodes = Object.keys(colComps)
      .map(Number)
      .filter(col => colComps[col].length > 0)
      .sort((a, b) => a - b)

    // Map column index to sequential screen column index
    const colToSeqMap = new Map<number, number>()
    columnsWithNodes.forEach((col, seqIdx) => {
      colToSeqMap.set(col, seqIdx)
    })

    // Establish selection connection mappings
    const connectedNodeIds = new Set<string>()
    if (selectedComponent) {
      connectedNodeIds.add(selectedComponent)
      
      ard.dataFlows.forEach((flow) => {
        const sourceLower = flow.source.toLowerCase()
        const targetLower = flow.target.toLowerCase()
        const selLower = selectedComponent.toLowerCase()
        
        if (sourceLower === selLower) {
          connectedNodeIds.add(flow.target)
        }
        if (targetLower === selLower) {
          connectedNodeIds.add(flow.source)
        }
      })
    }

    // Instantiate component nodes (top-level directly on canvas)
    columnsWithNodes.forEach((col) => {
      const comps = colComps[col]
      const seqIdx = colToSeqMap.get(col) ?? 0
      const x = startX + seqIdx * (colWidth + colSpacing)

      const numRows = comps.length
      comps.forEach((comp, rowIdx) => {
        const y = startY + rowIdx * rowHeight

        const findings = findingsByComponent[comp.name] || []
        let highestCompSeverity = ''
        if (findings.length > 0) {
          const bands = ['critical', 'high', 'medium', 'low', 'note']
          for (const band of bands) {
            if (findings.some(f => f.severityBand.toLowerCase() === band)) {
              highestCompSeverity = band
              break
            }
          }
        }

        const isSelectedState = selectedComponent !== null
        const isChildHighlighted = !isSelectedState || connectedNodeIds.has(comp.name)
        const childOpacity = isChildHighlighted ? 1.0 : 0.35

        nodesList.push({
          id: comp.name,
          type: 'componentNode',
          position: { x, y },
          style: { opacity: childOpacity, transition: 'opacity 0.2s' },
          data: {
            label: comp.name,
            type: comp.type,
            techStack: comp.techStack,
            findingsCount: findings.length,
            highestSeverity: highestCompSeverity,
            singleSignalWarning: comp.singleSignalWarning,
            isSelected: comp.name === selectedComponent
          }
        })
      })
    })

    // Process data flows & instantiate clean, direct edges between components
    const edgeKeyMap = new Map<string, {
      id: string
      source: string
      target: string
      protocols: Set<string>
      animated: boolean
    }>()

    ard.dataFlows.forEach((flow) => {
      const sourceNodeId = flow.source
      const targetNodeId = flow.target

      const key = `${sourceNodeId}→${targetNodeId}`
      const isAnimated = flow.protocol.toLowerCase().includes('http') || flow.protocol.toLowerCase().includes('ws')
      const cleanProtocol = flow.protocol.replace(/`/g, '').trim()

      if (edgeKeyMap.has(key)) {
        const existing = edgeKeyMap.get(key)!
        if (cleanProtocol && cleanProtocol !== 'unknown') {
          existing.protocols.add(cleanProtocol)
        }
        if (isAnimated) {
          existing.animated = true
        }
      } else {
        const protocols = new Set<string>()
        if (cleanProtocol && cleanProtocol !== 'unknown') {
          protocols.add(cleanProtocol)
        }
        edgeKeyMap.set(key, {
          id: flow.id,
          source: sourceNodeId,
          target: targetNodeId,
          protocols,
          animated: isAnimated
        })
      }
    })

    edgeKeyMap.forEach((aggEdge) => {
      const isSelectedState = selectedComponent !== null
      const isConnected = selectedComponent && (aggEdge.source === selectedComponent || aggEdge.target === selectedComponent)

      let edgeColor = 'var(--color-border-strong, #d1d5db)'
      let edgeWidth = 1.5
      let isAnimated = aggEdge.animated

      if (isSelectedState) {
        if (isConnected) {
          edgeColor = 'var(--color-accent, #3b82f6)'
          edgeWidth = 3.0
          isAnimated = true
        } else {
          edgeColor = 'rgba(209, 213, 219, 0.15)'
          edgeWidth = 1.0
          isAnimated = false
        }
      }

      const labelText = Array.from(aggEdge.protocols).join(', ')

      edgesList.push({
        id: `edge-${aggEdge.source}-${aggEdge.target}`,
        source: aggEdge.source,
        target: aggEdge.target,
        label: labelText || undefined,
        animated: isAnimated,
        style: { stroke: edgeColor, strokeWidth: edgeWidth, transition: 'stroke 0.2s, stroke-width 0.2s' },
        labelStyle: { fill: isSelectedState && !isConnected ? 'rgba(156, 163, 175, 0.15)' : 'var(--color-text-muted)', fontSize: 9, fontFamily: 'var(--font-ui)', fontWeight: 600 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 10,
          height: 10,
          color: edgeColor
        }
      })
    })

    return { nodes: nodesList, edges: edgesList }
  }, [ard, findingsByComponent, selectedComponent])

  // Center view on selection
  useEffect(() => {
    if (selectedComponent) {
      const node = getNode(selectedComponent)
      if (node) {
        let x = node.position.x
        let y = node.position.y
        if (node.parentId) {
          const parent = getNode(node.parentId)
          if (parent) {
            x += parent.position.x
            y += parent.position.y
          }
        }
        setCenter(x + 90, y + 40, { zoom: 1.15, duration: 800 })
      }
    }
  }, [selectedComponent, setCenter, getNode])

  // Fit view automatically on mount/init load
  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ padding: 0.15, duration: 600 })
    }, 200)
    return () => clearTimeout(timer)
  }, [fitView])

  const onNodeClick = (_: any, node: any) => {
    onSelectComponent(node.id)
  }

  const onPaneClick = () => {
    onSelectComponent(null)
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.2}
        maxZoom={2.0}
      >
        <Controls showInteractive={false} style={{ boxShadow: 'var(--shadow-sm)' }} />
        <MiniMap
          nodeColor={(n) => {
            if (n.id === selectedComponent) return 'var(--color-accent)'
            return 'var(--color-border-strong)'
          }}
          style={{ border: '1px solid var(--color-border)', borderRadius: '6px' }}
        />
        <Background color="var(--color-border)" gap={16} size={1} />

        <Panel position="top-left" style={{
          background: 'rgba(255, 255, 255, 0.95)',
          padding: '8px 12px',
          borderRadius: '6px',
          border: '1px solid var(--color-border)',
          fontSize: '11px',
          color: 'var(--color-text-muted)',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div>💡 Select a component node in the diagram to inspect details</div>
        </Panel>

        {/* Framing & Viewport Action buttons */}
        <Panel position="bottom-right" style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => fitView({ duration: 500 })}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              background: '#ffffff',
              padding: '6px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '12px',
              color: '#374151',
              boxShadow: '0 1px 2px 0 rgba(0,0,0,0.05)'
            }}
          >
            🔍 Frame Fit
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectComponent(null)
              setTimeout(() => fitView({ duration: 600 }), 50)
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              background: '#ffffff',
              padding: '6px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '12px',
              color: '#374151',
              boxShadow: '0 1px 2px 0 rgba(0,0,0,0.05)'
            }}
          >
            🔄 Reset View
          </button>
        </Panel>
      </ReactFlow>
    </div>
  )
}

export function ArchGraph(props: ArchGraphProps) {
  return (
    <ReactFlowProvider>
      <ArchGraphInner {...props} />
    </ReactFlowProvider>
  )
}
export default ArchGraph
