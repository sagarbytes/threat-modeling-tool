import React from 'react'
import './BoundaryNode.css'

interface BoundaryNodeData {
  label: string
  type: string
  details?: string
  defaultToWorstCase?: boolean
}

export function BoundaryNode({ data }: { data: BoundaryNodeData }) {
  return (
    <div className={`boundary-node boundary-node--${data.type.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}>
      <div className="boundary-node__header">
        <span className="boundary-node__label">{data.label}</span>
        <span className="boundary-node__type">Zone Type: {data.type}</span>
      </div>
      
      {data.details && (
        <div className="boundary-node__details truncate" title={data.details}>
          {data.details}
        </div>
      )}

      {data.defaultToWorstCase && (
        <div className="boundary-node__worst-case">
          ⚠️ defaultToWorstCase (untrusted)
        </div>
      )}
    </div>
  )
}
export default BoundaryNode
