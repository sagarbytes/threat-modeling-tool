import React, { useMemo, useState } from 'react'
import { useScan } from '@/context/ScanContext'
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts'
import { SeverityBadge } from '../components/ui/Badge'
import type { Severity } from '../types/finding'

export function RiskScores() {
  const { state: scanState } = useScan()
  const scan = scanState.scan

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [showMethodology, setShowMethodology] = useState(false)

  const toggleExpanded = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleBarClick = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    setTimeout(() => {
      const element = document.getElementById(`row-${id}`)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' })
        // Apply temporary highlight flashing effect
        element.style.transition = 'background-color 0.3s ease'
        element.style.backgroundColor = 'var(--color-accent-light, #eff6ff)'
        setTimeout(() => {
          element.style.backgroundColor = 'var(--color-surface-hover, #f3f4f6)'
        }, 1000)
      }
    }, 100)
  }

  const chartData = useMemo(() => {
    if (!scan) return []
    return [...scan.findings]
      .filter(f => f.compositeScore !== undefined && f.compositeScore > 0)
      .sort((a, b) => b.compositeScore - a.compositeScore)
      .slice(0, 10)
      .map(f => ({
        id: f.id,
        score: f.compositeScore,
        cvss: f.cvssBase,
        severity: f.severityBand
      }))
  }, [scan])

  const stats = useMemo(() => {
    if (!scan || scan.findings.length === 0) {
      return { max: 0, avg: 0, criticalCount: 0 }
    }
    const scoredFindings = scan.findings.filter(f => f.compositeScore !== undefined && f.compositeScore > 0)
    const max = scan.overallScore // Single source of truth from ScanData
    const avg = scoredFindings.length > 0 
      ? scoredFindings.reduce((sum, f) => sum + f.compositeScore, 0) / scoredFindings.length
      : 0
    const criticalCount = scoredFindings.filter(f => f.compositeScore >= 8.0).length
    return { max, avg, criticalCount }
  }, [scan])

  if (!scan) return null

  // Graceful fallback if risk scores are not available for this run
  if (!scan.hasRiskScores) {
    return (
      <div style={{
        padding: '40px',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-surface)'
      }}>
        <div style={{
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: '12px',
          padding: '40px',
          maxWidth: '500px',
          textAlign: 'center',
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '16px'
        }}>
          <div style={{ fontSize: '48px' }}>📊</div>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
            Risk scoring data not available for this scan
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
            Upload risk-scores.md to see CVSS-based prioritization.
          </p>
        </div>
      </div>
    )
  }

  // Get color for finding bar based on severity
  const getSeverityColor = (sev: Severity) => {
    switch (sev) {
      case 'Critical': return 'var(--severity-critical, #dc2626)'
      case 'High': return 'var(--severity-high, #ea580c)'
      case 'Medium': return 'var(--severity-medium, #d97706)'
      case 'Low': return 'var(--severity-low, #2563eb)'
      case 'Note': return 'var(--severity-note, #6b7280)'
      default: return 'var(--severity-note, #6b7280)'
    }
  }

  return (
    <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px', overflowY: 'auto', height: '100%' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 600 }}>Quantitative Risk Scores</h2>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            Threat severity calculations mapped across CVSS v3.1 dimensions (Exploitability, Scalability, and Reachability).
          </p>
        </div>
        {scan.methodologyHtml && (
          <button
            onClick={() => setShowMethodology(true)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-accent)',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              transition: 'background var(--transition-fast)'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-surface-hover)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
          >
            ℹ️ How scores are calculated
          </button>
        )}
      </div>

      {/* Methodology Modal */}
      {showMethodology && scan.methodologyHtml && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0,
          width: '100vw', height: '100vh',
          background: 'rgba(17, 24, 39, 0.25)',
          backdropFilter: 'blur(8px)',
          zIndex: 500,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
        onClick={() => setShowMethodology(false)}
        >
          <div style={{
            background: 'var(--color-bg)',
            borderRadius: '12px',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-xl)',
            width: '640px',
            maxHeight: '80vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
          onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ fontSize: '16px', fontWeight: 600 }}>Scoring Methodology</h3>
              <button 
                onClick={() => setShowMethodology(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', fontSize: '16px' }}
              >
                ✕
              </button>
            </div>
            {/* Modal Body */}
            <div style={{ padding: '24px', overflowY: 'auto', flexGrow: 1 }} className="md-content">
              <div dangerouslySetInnerHTML={{ __html: scan.methodologyHtml }} />
            </div>
            {/* Modal Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              background: 'var(--color-surface)'
            }}>
              <button 
                onClick={() => setShowMethodology(false)}
                style={{
                  background: 'var(--color-bg)',
                  border: '1px solid var(--color-border-strong)',
                  borderRadius: '6px',
                  padding: '6px 16px',
                  fontSize: '13px',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-surface-hover)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'var(--color-bg)'}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stats Widgets */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', flexShrink: 0 }}>
        <div style={{ border: '1px solid var(--color-border)', borderRadius: '10px', padding: '20px', background: 'var(--color-bg)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Peak Risk Score</span>
          <span style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--severity-critical)' }}>
            {stats.max.toFixed(1)}
          </span>
        </div>
        
        <div style={{ border: '1px solid var(--color-border)', borderRadius: '10px', padding: '20px', background: 'var(--color-bg)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Average Composite Risk</span>
          <span style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--severity-high)' }}>
            {stats.avg.toFixed(1)}
          </span>
        </div>

        <div style={{ border: '1px solid var(--color-border)', borderRadius: '10px', padding: '20px', background: 'var(--color-bg)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Critical Threat Vectors</span>
          <span style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: stats.criticalCount > 0 ? 'var(--severity-critical)' : 'var(--color-text-muted)' }}>
            {stats.criticalCount}
          </span>
        </div>
      </div>

      {/* Chart Section */}
      <section style={{ border: '1px solid var(--color-border)', borderRadius: '12px', padding: '24px', background: 'var(--color-bg)', flexShrink: 0 }}>
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 600 }}>Top Threat Index Breakdown</h3>
          <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            Top 10 findings by composite score
          </p>
        </div>
        <div style={{ width: '100%', height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="id" tickLine={false} stroke="var(--color-text-muted)" style={{ fontSize: '11px', fontFamily: 'var(--font-mono)' }} />
              <YAxis domain={[0, 10]} tickLine={false} stroke="var(--color-text-muted)" style={{ fontSize: '11px', fontFamily: 'var(--font-mono)' }} />
              <Tooltip 
                cursor={{ fill: 'var(--color-surface-hover)' }}
                contentStyle={{ background: 'var(--color-bg)', border: '1px solid var(--color-border-strong)', borderRadius: '6px', fontSize: '12px' }}
              />
              <Bar dataKey="score" name="Composite Score" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell 
                    key={`cell-${index}`} 
                    fill={getSeverityColor(entry.severity)} 
                    style={{ cursor: 'pointer' }}
                    onClick={() => handleBarClick(entry.id)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Quantitative Table Grid */}
      <section style={{ border: '1px solid var(--color-border)', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Threat ID</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Severity</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Component</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>CVSS Base</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Exploitability</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Scalability</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Reachability</th>
              <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Composite Score</th>
              <th style={{ width: '40px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'right' }}>Details</th>
            </tr>
          </thead>
          <tbody>
            {scan.findings.map((f) => {
              const isScored = f.compositeScore !== undefined && f.compositeScore > 0
              const isExpanded = expandedIds.has(f.id)
              return (
                <React.Fragment key={f.id}>
                  <tr 
                    id={`row-${f.id}`}
                    onClick={() => toggleExpanded(f.id)}
                    style={{ 
                      borderBottom: '1px solid var(--color-border)', 
                      fontSize: '13px',
                      cursor: 'pointer',
                      background: isExpanded ? 'var(--color-surface-hover, #f3f4f6)' : 'transparent',
                      opacity: isScored ? 1 : 0.65,
                      transition: 'background var(--transition-fast)'
                    }}
                    onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.backgroundColor = 'var(--color-surface)' }}
                    onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.backgroundColor = 'transparent' }}
                  >
                    <td style={{ padding: '12px 16px', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{f.id}</td>
                    <td style={{ padding: '12px 16px' }}>
                      {isScored ? (
                        <SeverityBadge severity={f.severityBand} size="sm" />
                      ) : (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontSize: '10px',
                          fontWeight: 600,
                          color: 'var(--color-text-muted, #6b7280)',
                          background: 'var(--color-surface, #f9fafb)',
                          border: '1px solid var(--color-border, #e5e7eb)',
                          whiteSpace: 'nowrap'
                        }}>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'currentColor' }} />
                          NOT SCORED
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>{f.component}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)' }}>{isScored ? f.cvssBase.toFixed(1) : '—'}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)' }}>{isScored ? f.exploitability.toFixed(1) : '—'}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)' }}>{isScored ? f.scalability.toFixed(1) : '—'}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)' }}>{isScored ? f.reachability.toFixed(1) : '—'}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: isScored ? getSeverityColor(f.severityBand) : 'var(--color-text-muted)' }}>
                      {isScored ? f.compositeScore.toFixed(1) : '—'}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--color-text-muted)', textAlign: 'right' }}>
                      {isExpanded ? '▲' : '▼'}
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr style={{ background: 'var(--color-surface, #f9fafb)', borderBottom: '1px solid var(--color-border)' }}>
                      <td colSpan={9} style={{ padding: '20px 24px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          <div>
                            <h4 style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                              Threat Summary
                            </h4>
                            <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', lineHeight: 1.5 }}>
                              {f.description || 'No description available.'}
                            </p>
                          </div>
                          
                          {f.mitigation && (
                            <div>
                              <h4 style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                                Mitigation Strategy
                              </h4>
                              <div style={{ 
                                fontSize: '13px', 
                                color: 'var(--color-text-secondary)', 
                                lineHeight: 1.5,
                                background: 'var(--color-bg, #ffffff)',
                                padding: '12px',
                                borderRadius: '6px',
                                border: '1px solid var(--color-border)'
                              }}>
                                {f.mitigation}
                              </div>
                            </div>
                          )}

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginTop: '4px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Governance Fields</span>
                              <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <div>Remediation SLA: <strong>{f.sla || '—'}</strong></div>
                                <div>Risk Disposition: <strong>{f.disposition || '—'}</strong></div>
                                <div>Risk Owner: <strong>{f.additionalFields?.['Risk Owner'] || f.additionalFields?.['owner'] || 'Unassigned'}</strong></div>
                                <div>Review Date: <strong>{f.reviewDate || '—'}</strong></div>
                              </div>
                            </div>
                            
                            {isScored && f.cvssVector && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>CVSS Vector</span>
                                <div className="monospace" style={{ fontSize: '11px', color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                                  {f.cvssVector}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
      </section>

    </div>
  )
}
export default RiskScores
