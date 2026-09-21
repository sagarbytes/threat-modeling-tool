import React, { useEffect, useState, useRef } from 'react'
import mermaid from 'mermaid'
import type { Severity } from '../../types/finding'

// Initialize Mermaid with a clean light-themed style
mermaid.initialize({
  startOnLoad: false,
  theme: 'neutral',
  securityLevel: 'loose',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  flowchart: {
    useMaxWidth: true,
    htmlLabels: true
  }
})

// Helper to wrap node labels at a maximum character limit to allow dynamic height resizing
function wrapNodeLabels(chartText: string, maxLen: number = 32): string {
  const nodeDeclRegex = /([a-zA-Z0-9_-]+)(\[|\[\(|\[\[|\(|\(\()("[^"]+"|[^\n\]\)]+)(\]|\]\)|\]\]|\)|\)\))/g

  return chartText.replace(nodeDeclRegex, (match, nodeId, openBracket, labelText, closeBracket) => {
    let cleanText = labelText.trim()
    let hasQuotes = false
    if (cleanText.startsWith('"') && cleanText.endsWith('"')) {
      cleanText = cleanText.substring(1, cleanText.length - 1)
      hasQuotes = true
    }

    // Strip any existing <br/> tags to wrap from scratch
    cleanText = cleanText.replace(/<br\s*\/?>/gi, ' ').replace(/\n/g, ' ')

    const words = cleanText.split(/\s+/)
    const lines: string[] = []
    let currentLine = ''

    for (const word of words) {
      if (currentLine.length + word.length + 1 <= maxLen) {
        currentLine += (currentLine ? ' ' : '') + word
      } else {
        if (currentLine) lines.push(currentLine)
        currentLine = word
      }
    }
    if (currentLine) lines.push(currentLine)

    const wrappedText = lines.join('<br/>')
    const finalLabel = hasQuotes ? `"${wrappedText}"` : wrappedText

    return `${nodeId}${openBracket}${finalLabel}${closeBracket}`
  })
}

interface MermaidDiagramProps {
  chart: string
  id: string
  onNodeClick?: (nodeId: string) => void
  severity?: Severity
}

export function MermaidDiagram({ chart, id, onNodeClick, severity }: MermaidDiagramProps) {
  const [svg, setSvg] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!svg || !containerRef.current) return

    const container = containerRef.current

    // Enforce clean system font family and size on all text nodes to prevent clipping/truncation
    const allTexts = container.querySelectorAll('text, span, .label')
    allTexts.forEach(el => {
      if (el instanceof HTMLElement) {
        el.style.setProperty('font-size', '11px', 'important')
        el.style.setProperty('font-family', 'system-ui, -apple-system, sans-serif', 'important')
      } else if (el instanceof SVGElement) {
        el.style.setProperty('font-size', '11px', 'important')
        el.style.setProperty('font-family', 'system-ui, -apple-system, sans-serif', 'important')
      }
    })

    // Apply severity-based dynamic color-coding to SVG nodes and edges
    if (severity) {
      const colors: Record<Severity, { fill: string; stroke: string; text: string }> = {
        Critical: { fill: '#fee2e2', stroke: '#ef4444', text: '#991b1b' },
        High: { fill: '#fff7ed', stroke: '#f97316', text: '#c2410c' },
        Medium: { fill: '#fef9c3', stroke: '#eab308', text: '#854d0e' },
        Low: { fill: '#eff6ff', stroke: '#3b82f6', text: '#1d4ed8' },
        Note: { fill: '#f3f4f6', stroke: '#6b7280', text: '#374151' }
      }
      const activeColor = colors[severity] || colors.Note

      // Node background shapes
      const svgNodes = container.querySelectorAll('.node')
      svgNodes.forEach(node => {
        const shapes = node.querySelectorAll('rect, circle, polygon, path')
        shapes.forEach(shape => {
          if (shape instanceof SVGElement) {
            shape.style.setProperty('fill', activeColor.fill, 'important')
            shape.style.setProperty('stroke', activeColor.stroke, 'important')
            shape.style.setProperty('stroke-width', '2px', 'important')
          }
        })
        const labels = node.querySelectorAll('.label, text')
        labels.forEach(label => {
          if (label instanceof HTMLElement) {
            label.style.setProperty('color', activeColor.text, 'important')
          } else if (label instanceof SVGElement) {
            label.style.setProperty('fill', activeColor.text, 'important')
          }
        })
      })

      // Connecting path edges
      const edgePaths = container.querySelectorAll('.edgePaths path')
      edgePaths.forEach(path => {
        if (path instanceof SVGElement) {
          path.style.setProperty('stroke', activeColor.stroke, 'important')
          path.style.setProperty('stroke-width', '2px', 'important')
        }
      })

      // Arrowheads (markers)
      const markerPaths = container.querySelectorAll('marker path')
      markerPaths.forEach(marker => {
        if (marker instanceof SVGElement) {
          marker.style.setProperty('fill', activeColor.stroke, 'important')
        }
      })
    }

    if (!onNodeClick) return

    const nodes = container.querySelectorAll('.node')
    const clickHandlers: Array<{ el: Element; handler: EventListener; enter?: EventListener; leave?: EventListener }> = []

    nodes.forEach(node => {
      const idAttr = node.getAttribute('id') || ''
      const parts = idAttr.split('-')
      if (parts[0] === 'flowchart' && parts[1]) {
        let nodeId = parts[1]
        if (nodeId.startsWith('node_')) {
          nodeId = nodeId.substring(5)
        }

        const handler = (e: Event) => {
          e.preventDefault()
          e.stopPropagation()
          onNodeClick(nodeId)
        }
        
        node.addEventListener('click', handler)
        
        let enterHandler: EventListener | undefined
        let leaveHandler: EventListener | undefined

        if (node instanceof HTMLElement) {
          node.style.cursor = 'pointer'
          node.style.transition = 'transform 0.15s ease, filter 0.15s ease'
          
          enterHandler = () => {
            node.style.filter = 'brightness(0.95) drop-shadow(0px 2px 4px rgba(0,0,0,0.15))'
            node.style.transform = 'scale(1.02)'
          }
          leaveHandler = () => {
            node.style.filter = ''
            node.style.transform = ''
          }
          
          node.addEventListener('mouseenter', enterHandler)
          node.addEventListener('mouseleave', leaveHandler)
        }
        
        clickHandlers.push({ el: node, handler, enter: enterHandler, leave: leaveHandler })
      }
    })

    return () => {
      clickHandlers.forEach(({ el, handler, enter, leave }) => {
        el.removeEventListener('click', handler)
        if (enter) el.removeEventListener('mouseenter', enter)
        if (leave) el.removeEventListener('mouseleave', leave)
      })
    }
  }, [svg, onNodeClick, severity])

  useEffect(() => {
    let active = true

    async function renderChart() {
      if (!chart.trim()) return

      try {
        setError(null)
        // Clean up text format slightly to avoid parse issues
        let cleanChart = chart.replace(/\\n/g, '\n')
        
        // Wrap node labels programmatically to allow correct multi-line sizing
        cleanChart = wrapNodeLabels(cleanChart, 32)
        
        // Sanitize the ID to be strictly alphanumeric / underscores
        const cleanId = id.replace(/[^a-zA-Z0-9_]/g, '_')
        // Render mermaid asynchronously
        const { svg: renderedSvg } = await mermaid.render(`mermaid-${cleanId}`, cleanChart)
        
        if (active) {
          setSvg(renderedSvg)
        }
      } catch (e: any) {
        console.error('Mermaid render error:', e)
        if (active) {
          setError(e.message || 'Failed to parse attack tree diagram')
        }
      }
    }

    renderChart()

    return () => {
      active = false
    }
  }, [chart, id])

  if (error) {
    return (
      <div style={{
        padding: '16px',
        border: '1px solid var(--severity-critical-border)',
        background: 'var(--severity-critical-bg)',
        color: 'var(--severity-critical)',
        borderRadius: '8px',
        fontSize: '13px',
        fontFamily: 'var(--font-mono)'
      }}>
        <p style={{ fontWeight: 600, marginBottom: '4px' }}>Diagram Rendering Error</p>
        <p>{error}</p>
      </div>
    )
  }

  return (
    <div 
      ref={containerRef}
      className="mermaid-container"
      style={{ 
        width: '100%', 
        overflowX: 'auto', 
        display: 'flex', 
        justifyContent: 'center',
        padding: '16px',
        background: 'var(--color-bg)',
        borderRadius: '8px',
        border: '1px solid var(--color-border)'
      }}
      dangerouslySetInnerHTML={{ __html: svg || '<div class="spinner"></div>' }}
    />
  )
}
export default MermaidDiagram
