import React from 'react'
import type { Finding } from '../../types/finding'
import { SeverityBadge } from '../ui/Badge'
import './FindingRow.css'

interface FindingRowProps {
  finding: Finding
  onClick: () => void
  isSelected: boolean
  hasRiskScores: boolean
}

export function FindingRow({ finding, onClick, isSelected, hasRiskScores }: FindingRowProps) {
  return (
    <tr 
      className={`finding-row ${isSelected ? 'finding-row--selected' : ''}`}
      onClick={onClick}
    >
      <td className="finding-row__cell finding-row__cell--id">
        {finding.id}
      </td>
      <td className="finding-row__cell">
        <SeverityBadge severity={finding.severityBand} size="sm" />
      </td>
      <td className="finding-row__cell finding-row__cell--component">
        {finding.component}
      </td>
      <td className="finding-row__cell">
        {finding.category}
      </td>
      {hasRiskScores && (
        <td className="finding-row__cell finding-row__cell--score">
          {finding.compositeScore.toFixed(1)}
        </td>
      )}
      <td className="finding-row__cell finding-row__cell--desc truncate">
        {finding.description}
      </td>
    </tr>
  )
}
export default FindingRow
