import React from 'react'
import type { Severity } from '../../types/finding'
import './SeverityCard.css'

interface SeverityCardProps {
  severity: Severity
  count: number
  percentage?: number
  onClick?: () => void
}

export function SeverityCard({ severity, count, percentage, onClick }: SeverityCardProps) {
  const getThemeClass = () => {
    return `severity-card--${severity.toLowerCase()}`
  }

  return (
    <div 
      className={`severity-card ${getThemeClass()} ${onClick ? 'severity-card--clickable' : ''}`}
      onClick={onClick}
    >
      <div className="severity-card__header">
        <span className="severity-card__title">{severity}</span>
        <span className="severity-card__count">{count}</span>
      </div>
      {percentage !== undefined && (
        <div className="severity-card__meta">
          <span className="severity-card__percentage">{percentage.toFixed(0)}% of total</span>
        </div>
      )}
    </div>
  )
}
export default SeverityCard
