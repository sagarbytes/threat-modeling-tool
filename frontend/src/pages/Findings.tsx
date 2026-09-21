import React, { useState, useMemo, useEffect } from 'react'
import { useScan } from '@/context/ScanContext'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { SeverityBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import type { Finding, Severity } from '../types/finding'

export function Findings() {
  const { state: scanState } = useScan()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const scan = scanState.scan

  // Filters read directly from URL query parameters (single source of truth)
  const [search, setSearch] = useState('')
  const severityFilter = searchParams.get('severity') || 'ALL'
  const categoryFilter = searchParams.get('category') || 'ALL'
  const componentFilter = searchParams.get('component') || 'ALL'

  // Expanded row IDs state
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  // Load URL query parameter 'id' on mount or changes to auto-expand rows
  useEffect(() => {
    const id = searchParams.get('id')
    if (id && scan) {
      setExpandedIds(new Set([id]))
    }
  }, [searchParams, scan])

  // Get filter lists
  const categories = useMemo(() => {
    if (!scan) return []
    return Array.from(new Set(scan.findings.map(f => f.category)))
  }, [scan])

  const components = useMemo(() => {
    if (!scan) return []
    return Array.from(new Set(scan.findings.map(f => f.component)))
  }, [scan])

  // Filtered findings list
  const filteredFindings = useMemo(() => {
    if (!scan) return []

    return scan.findings.filter((f) => {
      const matchSearch =
        f.id.toLowerCase().includes(search.toLowerCase()) ||
        f.description.toLowerCase().includes(search.toLowerCase()) ||
        f.component.toLowerCase().includes(search.toLowerCase()) ||
        f.category.toLowerCase().includes(search.toLowerCase())

      const matchSeverity = severityFilter === 'ALL' || f.severityBand === severityFilter
      const matchCategory = categoryFilter === 'ALL' || f.category === categoryFilter
      const matchComponent = componentFilter === 'ALL' || f.component === componentFilter

      return matchSearch && matchSeverity && matchCategory && matchComponent
    })
  }, [scan, search, severityFilter, categoryFilter, componentFilter])

  // Real-time dynamic counts calculated on currently loaded scan findings
  const severityCounts = useMemo(() => {
    const counts = { ALL: 0, Critical: 0, High: 0, Medium: 0, Low: 0, Note: 0 }
    if (!scan) return counts

    scan.findings.forEach(f => {
      const matchSearch =
        f.id.toLowerCase().includes(search.toLowerCase()) ||
        f.description.toLowerCase().includes(search.toLowerCase()) ||
        f.component.toLowerCase().includes(search.toLowerCase()) ||
        f.category.toLowerCase().includes(search.toLowerCase())
      const matchCategory = categoryFilter === 'ALL' || f.category === categoryFilter
      const matchComponent = componentFilter === 'ALL' || f.component === componentFilter

      if (matchSearch && matchCategory && matchComponent) {
        counts[f.severityBand]++
        counts.ALL++
      }
    })
    return counts
  }, [scan, search, categoryFilter, componentFilter])

  if (!scan) return null

  const toggleExpanded = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete('id')
        setSearchParams(nextParams)
      } else {
        next.add(id)
        const nextParams = new URLSearchParams(searchParams)
        nextParams.set('id', id)
        setSearchParams(nextParams)
      }
      return next
    })
  }

  const handleSetSeverityFilter = (level: string) => {
    const nextParams = new URLSearchParams(searchParams)
    if (level === 'ALL') nextParams.delete('severity')
    else nextParams.set('severity', level)
    setSearchParams(nextParams)
  }

  const handleSetCategoryFilter = (cat: string) => {
    const nextParams = new URLSearchParams(searchParams)
    if (cat === 'ALL') nextParams.delete('category')
    else nextParams.set('category', cat)
    setSearchParams(nextParams)
  }

  const handleSetComponentFilter = (comp: string) => {
    const nextParams = new URLSearchParams(searchParams)
    if (comp === 'ALL') nextParams.delete('component')
    else nextParams.set('component', comp)
    setSearchParams(nextParams)
  }

  const handleClearFilters = () => {
    setSearch('')
    setSearchParams(new URLSearchParams())
  }

  const severityLevels: (Severity | 'ALL')[] = ['ALL', 'Critical', 'High', 'Medium', 'Low', 'Note']
  const chipColors: Record<Severity | 'ALL', { bg: string; text: string; border: string }> = {
    ALL: { bg: 'var(--color-surface)', text: 'var(--color-text-primary)', border: 'var(--color-border-strong)' },
    Critical: { bg: '#fee2e2', text: '#ef4444', border: '#fecaca' },
    High: { bg: '#fff7ed', text: '#f97316', border: '#fed7aa' },
    Medium: { bg: '#fef9c3', text: '#eab308', border: '#fef08a' },
    Low: { bg: '#eff6ff', text: '#3b82f6', border: '#bfdbfe' },
    Note: { bg: '#f3f4f6', text: '#6b7280', border: '#e5e7eb' }
  }

  return (
    <div style={{ padding: '24px', height: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* ─── Search & Filters Bar ─── */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        background: 'var(--color-bg)',
        borderBottom: '1px solid var(--color-border)',
        paddingBottom: '16px'
      }}>
        {/* Search Input and Selectors */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Search findings, components, categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              flexGrow: 1,
              minWidth: '200px',
              fontSize: '13px',
              fontFamily: 'var(--font-ui)',
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--color-border-strong)',
              outline: 'none'
            }}
          />

          {/* Category filter */}
          <select
            value={categoryFilter}
            onChange={(e) => handleSetCategoryFilter(e.target.value)}
            style={{
              fontSize: '13px',
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--color-border-strong)',
              background: 'var(--color-bg)',
              outline: 'none',
              maxWidth: '180px'
            }}
          >
            <option value="ALL">All Categories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          {/* Component filter */}
          <select
            value={componentFilter}
            onChange={(e) => handleSetComponentFilter(e.target.value)}
            style={{
              fontSize: '13px',
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--color-border-strong)',
              background: 'var(--color-bg)',
              outline: 'none',
              maxWidth: '180px'
            }}
          >
            <option value="ALL">All Components</option>
            {components.map(comp => (
              <option key={comp} value={comp}>{comp}</option>
            ))}
          </select>

          {(search || severityFilter !== 'ALL' || categoryFilter !== 'ALL' || componentFilter !== 'ALL') && (
            <button
              onClick={handleClearFilters}
              className="btn btn--secondary btn--sm"
            >
              Clear Filters
            </button>
          )}
        </div>

        {/* Severity Chips */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-muted)', marginRight: '4px' }}>Severity:</span>
          {severityLevels.map(level => {
            const isSelected = severityFilter === level
            const colors = chipColors[level]
            const count = severityCounts[level]
            return (
              <button
                key={level}
                type="button"
                onClick={() => handleSetSeverityFilter(level)}
                style={{
                  fontSize: '12px',
                  fontWeight: isSelected ? 700 : 500,
                  padding: '4px 12px',
                  borderRadius: '16px',
                  cursor: 'pointer',
                  border: isSelected ? `2px solid ${colors.text}` : `1px solid ${colors.border}`,
                  background: isSelected ? colors.bg : 'var(--color-bg)',
                  color: isSelected ? colors.text : 'var(--color-text-secondary)',
                  outline: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <span style={{
                  display: 'inline-block',
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: colors.text === 'var(--color-text-primary)' ? 'var(--color-text-muted)' : colors.text
                }} />
                {level === 'Note' ? 'Info' : level} ({count})
              </button>
            )
          })}
        </div>
      </div>

      {/* ─── Findings Table List ─── */}
      <div style={{ flexGrow: 1, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: '8px' }}>
        {filteredFindings.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '200px', color: 'var(--color-text-muted)', gap: '8px' }}>
            <span>No findings match the current filters.</span>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 10 }}>
                <th style={{ width: '70px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>ID</th>
                <th style={{ width: '100px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Severity</th>
                <th style={{ width: '150px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Component</th>
                <th style={{ width: '180px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Category</th>
                {scan.hasRiskScores && (
                  <th style={{ width: '60px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Score</th>
                )}
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Description</th>
                <th style={{ width: '40px', padding: '12px 16px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'right' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {filteredFindings.map((finding) => {
                const isExpanded = expandedIds.has(finding.id)
                return (
                  <React.Fragment key={finding.id}>
                    <tr
                      onClick={() => toggleExpanded(finding.id)}
                      style={{
                        borderBottom: '1px solid var(--color-border)',
                        cursor: 'pointer',
                        background: isExpanded ? 'var(--color-surface-hover)' : 'transparent',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.backgroundColor = 'var(--color-surface)' }}
                      onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.backgroundColor = 'transparent' }}
                    >
                      <td style={{ padding: '12px 16px', fontSize: '13px', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                        {finding.id}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <SeverityBadge severity={finding.severityBand} size="sm" />
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
                        {finding.component}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                        {finding.category}
                      </td>
                      {scan.hasRiskScores && (
                        <td style={{ padding: '12px 16px', fontSize: '13px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                          {finding.compositeScore.toFixed(1)}
                        </td>
                      )}
                      <td style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--color-text-secondary)' }} className="truncate">
                        {finding.description}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--color-text-muted)', textAlign: 'right' }}>
                        {isExpanded ? '▲' : '▼'}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
                        <td colSpan={scan.hasRiskScores ? 7 : 6} style={{ padding: '20px 24px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                            {/* Summary */}
                            <div>
                              <h4 style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                                Threat Summary
                              </h4>
                              <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', lineHeight: 1.5 }}>
                                {finding.description}
                              </p>
                            </div>

                            {/* Mitigation */}
                            {finding.mitigation && (
                              <div>
                                <h4 style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                                  Mitigation Strategy
                                </h4>
                                <div style={{
                                  fontSize: '13px',
                                  color: 'var(--color-text-secondary)',
                                  lineHeight: 1.5,
                                  background: 'var(--color-bg)',
                                  padding: '12px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--color-border-strong)'
                                }}>
                                  {finding.mitigation}
                                </div>
                              </div>
                            )}

                            {/* Metadata & Scores Grid */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginTop: '4px' }}>

                              {/* CVSS Metrics */}
                              {scan.hasRiskScores && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>CVSS Metrics</span>
                                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <div>Base Score: <strong>{finding.cvssBase.toFixed(1)}</strong></div>
                                    {finding.cvssVector && <div className="monospace" style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Vector: {finding.cvssVector}</div>}
                                    <div>Exploitability: {finding.exploitability.toFixed(1)}</div>
                                    <div>Scalability: {finding.scalability.toFixed(1)}</div>
                                    <div>Reachability: {finding.reachability.toFixed(1)}</div>
                                  </div>
                                </div>
                              )}

                              {/* Governance Fields */}
                              {(finding.sla || finding.disposition || finding.reviewDate) && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Governance</span>
                                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    {finding.sla && <div>Remediation SLA: <strong>{finding.sla}</strong></div>}
                                    {finding.disposition && <div>Risk Disposition: <strong>{finding.disposition}</strong></div>}
                                    {finding.reviewDate && <div>Review Date: <strong>{finding.reviewDate}</strong></div>}
                                  </div>
                                </div>
                              )}

                              {/* Additional Fields */}
                              {finding.additionalFields && Object.keys(finding.additionalFields).length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Additional Information</span>
                                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    {Object.entries(finding.additionalFields).map(([k, v]) => (
                                      <div key={k}>{k}: <strong>{v}</strong></div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Evidence/Attack Tree Actions */}
                              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
                                {finding.hasAttackTree && (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      navigate(`/scan/${scan.id}/attack-trees?finding=${finding.id}`)
                                    }}
                                  >
                                    🌲 View Attack Tree Diagram
                                  </Button>
                                )}
                              </div>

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
        )}
      </div>

    </div>
  )
}
export default Findings
