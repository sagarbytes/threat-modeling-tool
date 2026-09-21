import React from 'react'
import './ScoreBar.css'

interface ScoreBarProps {
  score: number // 0 to 10
  label: string
}

export function ScoreBar({ score, label }: ScoreBarProps) {
  // Determine color category based on CVSS scoring thresholds
  const getColorClass = (val: number) => {
    if (val >= 9.0) return 'score-bar__fill--critical'
    if (val >= 7.0) return 'score-bar__fill--high'
    if (val >= 4.0) return 'score-bar__fill--medium'
    if (val > 0.0) return 'score-bar__fill--low'
    return 'score-bar__fill--note'
  }

  const fillPercent = Math.min(Math.max(score * 10, 0), 100)

  return (
    <div className="score-bar">
      <div className="score-bar__header">
        <span className="score-bar__label">{label}</span>
        <span className="score-bar__value">{score.toFixed(1)}</span>
      </div>
      <div className="score-bar__track">
        <div 
          className={`score-bar__fill ${getColorClass(score)}`} 
          style={{ width: `${fillPercent}%` }}
        />
      </div>
    </div>
  )
}
