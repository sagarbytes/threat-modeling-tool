import React from 'react'
import type { Severity } from '../../types/finding'
import './Badge.css'

interface BadgeProps {
  severity: Severity
  size?: 'sm' | 'md'
}

const LABELS: Record<Severity, string> = {
  Critical: 'CRITICAL',
  High: 'HIGH',
  Medium: 'MEDIUM',
  Low: 'LOW',
  Note: 'INFO',
}

export function SeverityBadge({ severity, size = 'md' }: BadgeProps) {
  return (
    <span
      className={`severity-badge severity-badge--${severity.toLowerCase()} severity-badge--${size}`}
      aria-label={`Severity: ${severity}`}
    >
      <span className="severity-badge__dot" aria-hidden="true" />
      {LABELS[severity]}
    </span>
  )
}

interface CategoryBadgeProps {
  label: string
}

export function CategoryBadge({ label }: CategoryBadgeProps) {
  return <span className="category-badge">{label}</span>
}
