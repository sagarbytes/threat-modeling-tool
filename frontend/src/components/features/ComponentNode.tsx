import React from 'react'
import { Handle, Position } from '@xyflow/react'
import './ComponentNode.css'

interface ComponentNodeData {
  label: string
  type: 'frontend' | 'backend_service' | 'database' | 'external' | 'unknown'
  techStack: string[]
  findingsCount: number
  highestSeverity?: string
  singleSignalWarning: boolean
  isSelected: boolean
}

export function ComponentNode({ data }: { data: ComponentNodeData }) {
  const getIcon = () => {
    switch (data.type) {
      case 'frontend': return '💻'
      case 'backend_service': return '⚙️'
      case 'database': return '🗄️'
      case 'external': return '☁️'
      default: return '📦'
    }
  }

  const getSeverityBadgeClass = () => {
    const sev = data.highestSeverity?.toLowerCase()
    if (!sev) return ''
    return `component-node__sev-badge--${sev}`
  }

  return (
    <div className={`component-node component-node--${data.type} ${data.isSelected ? 'component-node--selected' : ''} ${data.singleSignalWarning ? 'component-node--low-confidence' : ''}`}>
      {/* Handles for connections */}
      <Handle type="target" position={Position.Left} className="component-node__handle" />
      
      <div className="component-node__body">
        <div className="component-node__meta">
          <span className="component-node__type-label">{data.type.replace('_', ' ')}</span>
          {data.findingsCount > 0 && (
            <span className="component-node__count-badge">{data.findingsCount}</span>
          )}
        </div>

        <div className="component-node__header">
          <span className="component-node__icon">{getIcon()}</span>
          <span className="component-node__label truncate" title={data.label}>{data.label}</span>
        </div>

        <div className="component-node__footer">
          <span className="component-node__techtruncate">
            {data.techStack[0] || 'Unknown'}
          </span>
          {data.highestSeverity && (
            <span className={`component-node__sev-badge ${getSeverityBadgeClass()}`}>
              {data.highestSeverity}
            </span>
          )}
        </div>

        {data.singleSignalWarning && (
          <div className="component-node__warning">
            ⚠️ Review needed
          </div>
        )}
      </div>

      <Handle type="source" position={Position.Right} className="component-node__handle" />
    </div>
  )
}
export default ComponentNode
