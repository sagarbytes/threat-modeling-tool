import React, { useState, useEffect, useMemo } from 'react'
import { useScan } from '@/context/ScanContext'
import { MermaidDiagram } from '../components/ui/MermaidDiagram'
import { useSearchParams } from 'react-router-dom'
import { SeverityBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'

export function AttackTrees() {
  const { state: scanState } = useScan()
  const [searchParams, setSearchParams] = useSearchParams()
  const scan = scanState.scan

  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null)

  // Sync selection from query
  useEffect(() => {
    const findingParam = searchParams.get('finding')
    if (findingParam) {
      setSelectedFindingId(findingParam)
    } else if (scan && Object.keys(scan.attackTrees).length > 0) {
      // Default to first attack tree if none is selected
      setSelectedFindingId(Object.keys(scan.attackTrees)[0])
    }
  }, [searchParams, scan])

  const attackTreeList = useMemo(() => {
    if (!scan) return []
    // Match keys in attackTrees to their finding descriptions
    return Object.keys(scan.attackTrees).map((id) => {
      const finding = scan.findings.find(f => f.id === id)
      return {
        id,
        finding,
        description: finding ? finding.description : 'Unknown threat diagram',
        severity: finding ? finding.severityBand : 'Medium' as const
      }
    })
  }, [scan])

  const selectedChart = useMemo(() => {
    if (!scan || !selectedFindingId) return null
    return scan.attackTrees[selectedFindingId] || null
  }, [scan, selectedFindingId])

  if (!scan) return null

  const handleSelectDiagram = (id: string) => {
    setSelectedFindingId(id)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('finding', id)
    setSearchParams(nextParams)
  }

  const selectedEntry = attackTreeList.find(e => e.id === selectedFindingId)

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden' }}>
      
      {/* Left Pane — Attack Tree Selection Menu */}
      <div style={{ 
        width: '320px', 
        height: '100%', 
        borderRight: '1px solid var(--color-border)', 
        overflowY: 'auto',
        background: 'var(--color-surface)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0
      }}>
        <div style={{ padding: '20px', borderBottom: '1px solid var(--color-border)' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 600 }}>Threat Attack Trees</h3>
          <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            Exploit pathways leading to Critical and High risks.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', padding: '12px' }}>
          {attackTreeList.length === 0 ? (
            <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', padding: '16px', textAlign: 'center' }}>
              No attack tree diagrams generated for this architecture.
            </p>
          ) : (
            attackTreeList.map((entry) => (
              <div
                key={entry.id}
                onClick={() => handleSelectDiagram(entry.id)}
                style={{
                  padding: '12px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  border: '1px solid transparent',
                  background: selectedFindingId === entry.id ? 'var(--color-bg)' : 'transparent',
                  borderColor: selectedFindingId === entry.id ? 'var(--color-border-strong)' : 'transparent',
                  boxShadow: selectedFindingId === entry.id ? 'var(--shadow-sm)' : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  transition: 'background var(--transition-fast)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '12px', color: 'var(--color-text-primary)' }}>
                    {entry.id}
                  </span>
                  <SeverityBadge severity={entry.severity} size="sm" />
                </div>
                <div className="truncate" style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                  {entry.description}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right Pane — Mermaid Diagram Viewer */}
      <div style={{ flexGrow: 1, height: '100%', overflowY: 'auto', background: 'var(--color-bg)' }}>
        {selectedChart && selectedFindingId ? (
          <div style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Header info */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <span className="monospace" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                  Attack tree for:
                </span>
                {selectedEntry?.finding && (
                  <SeverityBadge severity={selectedEntry.finding.severityBand} size="sm" />
                )}
              </div>
              <h2 style={{ fontSize: '20px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                {selectedFindingId}: {selectedEntry?.description}
              </h2>
              {selectedEntry?.finding && (
                <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', marginTop: '8px' }}>
                  <strong>Mitigation:</strong> {selectedEntry.finding.mitigation}
                </div>
              )}
            </div>

            {/* Mermaid container */}
            <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
              <MermaidDiagram chart={selectedChart} id={selectedFindingId} severity={selectedEntry?.severity} />
            </div>

            {/* Raw mermaid source (expandable toggle) */}
            <details style={{
              border: '1px solid var(--color-border)',
              borderRadius: '6px',
              padding: '12px',
              background: 'var(--color-surface)',
              cursor: 'pointer'
            }}>
              <summary style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                Show Diagram Source Code
              </summary>
              <pre style={{
                marginTop: '12px',
                padding: '12px',
                background: 'var(--color-bg)',
                border: '1px solid var(--color-border-strong)',
                borderRadius: '4px',
                fontSize: '11px',
                color: 'var(--color-text-secondary)',
                overflowX: 'auto',
                cursor: 'text'
              }}>
                <code>{selectedChart}</code>
              </pre>
            </details>

          </div>
        ) : (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: 'var(--color-text-muted)',
            padding: '24px',
            textAlign: 'center',
            gap: '12px'
          }}>
            <div style={{ fontSize: '32px' }}>🌲</div>
            <span>Select a threat ID from the menu list to inspect its security attack tree.</span>
          </div>
        )}
      </div>

    </div>
  )
}
export default AttackTrees
