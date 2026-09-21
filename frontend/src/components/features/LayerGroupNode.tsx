import React from 'react'
import { Handle, Position } from '@xyflow/react'
import './LayerGroupNode.css'

interface LayerGroupNodeData {
  label: string
  isCollapsed: boolean
  componentsCount: number
  apiCount: number
  findingsCount: number
  highestSeverity?: string
  techStackSummary: string[]
  onToggleCollapse: () => void
}

export function LayerGroupNode({ data }: { data: LayerGroupNodeData }) {
  if (data.isCollapsed) {
    const getSeverityBadgeClass = () => {
      const sev = data.highestSeverity?.toLowerCase()
      if (!sev) return ''
      return `layer-group-node__sev-badge--${sev}`
    }

    return (
      <div className="layer-group-node layer-group-node--collapsed">
        <Handle type="target" position={Position.Left} style={{ background: '#9CA3AF', width: '8px', height: '8px' }} />
        <div className="layer-group-node__header">
          <span className="layer-group-node__title">{data.label}</span>
          <span className="layer-group-node__badge">{data.componentsCount} Component{data.componentsCount > 1 ? 's' : ''}</span>
        </div>
        
        <div className="layer-group-node__stats">
          <div className="layer-group-node__stat-item">
            <span className="layer-group-node__stat-label">APIs:</span>
            <span className="layer-group-node__stat-val">{data.apiCount}</span>
          </div>
          <div className="layer-group-node__stat-item">
            <span className="layer-group-node__stat-label">Findings:</span>
            <span className="layer-group-node__stat-val">{data.findingsCount}</span>
          </div>
          {data.highestSeverity && (
            <div className="layer-group-node__stat-item">
              <span className={`layer-group-node__sev-badge ${getSeverityBadgeClass()}`}>
                {data.highestSeverity}
              </span>
            </div>
          )}
        </div>

        {data.techStackSummary.length > 0 && (
          <div className="layer-group-node__tech truncate" title={data.techStackSummary.join(', ')}>
            {data.techStackSummary.slice(0, 3).join(', ')}
            {data.techStackSummary.length > 3 ? '...' : ''}
          </div>
        )}
        
        <button 
          type="button" 
          className="layer-group-node__toggle-btn"
          onClick={(e) => {
            e.stopPropagation()
            data.onToggleCollapse()
          }}
        >
          ➕ Expand Layer View
        </button>
        <Handle type="source" position={Position.Right} style={{ background: '#9CA3AF', width: '8px', height: '8px' }} />
      </div>
    )
  }

  // Expanded View (Container perimeter wrapper)
  return (
    <div className="layer-group-node layer-group-node--expanded">
      <div className="layer-group-node__expanded-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="layer-group-node__expanded-title">{data.label}</span>
          <span className="layer-group-node__badge">{data.componentsCount} Component{data.componentsCount > 1 ? 's' : ''}</span>
        </div>
        <button 
          type="button" 
          className="layer-group-node__expanded-toggle"
          onClick={(e) => {
            e.stopPropagation()
            data.onToggleCollapse()
          }}
        >
          ➖ Collapse
        </button>
      </div>
    </div>
  )
}
export default LayerGroupNode
