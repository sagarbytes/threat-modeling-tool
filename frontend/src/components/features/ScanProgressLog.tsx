import React, { useEffect, useRef } from 'react'

interface ScanProgressLogProps {
  logs: string[]
}

export function ScanProgressLog({ logs }: ScanProgressLogProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Scroll to bottom on log additions
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [logs])

  return (
    <div 
      ref={containerRef}
      style={{
        background: '#0f172a', // Tailwind Slate-900 (matches terminal)
        color: '#f8fafc',
        borderRadius: '8px',
        padding: '16px',
        fontFamily: 'var(--font-mono)',
        fontSize: '11px',
        lineHeight: '1.6',
        height: '350px',
        overflowY: 'auto',
        border: '1px solid #334155',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px'
      }}
    >
      {logs.length === 0 ? (
        <span style={{ color: '#64748b' }}>Waiting for threat scan to start...</span>
      ) : (
        logs.map((log, idx) => {
          let lineStyle: React.CSSProperties = {}
          if (log.includes('::error::') || log.toLowerCase().includes('failed') || log.startsWith('[stderr]')) {
            lineStyle = { color: '#f87171' } // Red-400
          } else if (log.includes('>>> Running:') || log.includes('Executing')) {
            lineStyle = { color: '#60a5fa', fontWeight: 600 } // Blue-400
          } else if (log.toLowerCase().includes('success') || log.includes('✓')) {
            lineStyle = { color: '#4ade80' } // Green-400
          }

          return (
            <div key={idx} style={lineStyle}>
              {log}
            </div>
          )
        })
      )}
    </div>
  )
}
export default ScanProgressLog
