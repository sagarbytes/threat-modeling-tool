import React from 'react'
import type { Finding } from '../../types/finding'
import { Drawer } from '../ui/Drawer'
import { SeverityBadge, CategoryBadge } from '../ui/Badge'
import { ScoreBar } from '../ui/ScoreBar'
import { Button } from '../ui/Button'
import { useNavigate, useParams } from 'react-router-dom'

interface FindingDrawerProps {
  finding: Finding | null
  onClose: () => void
}

export function FindingDrawer({ finding, onClose }: FindingDrawerProps) {
  const navigate = useNavigate()
  const { scanId } = useParams<{ scanId: string }>()

  if (!finding) return null

  const handleViewAttackTree = () => {
    onClose()
    navigate(`/scan/${encodeURIComponent(scanId || '')}/attack-trees?finding=${finding.id}`)
  }

  const handleViewArchitecture = () => {
    onClose()
    navigate(`/scan/${encodeURIComponent(scanId || '')}/architecture?component=${encodeURIComponent(finding.component)}`)
  }

  return (
    <Drawer 
      open={!!finding} 
      onClose={onClose} 
      title={`Finding Detail — ${finding.id}`}
      width={500}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Header Metadata */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SeverityBadge severity={finding.severityBand} />
            <CategoryBadge label={finding.category} />
          </div>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
            {finding.description}
          </h3>
        </div>

        {/* Severity Metrics Breakdown */}
        {finding.compositeScore > 0 ? (
          <div style={{
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            background: 'var(--color-surface)'
          }}>
            <h4 style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>
              Risk Score Breakdown
            </h4>
            <ScoreBar label="Composite Score" score={finding.compositeScore} />
            <div style={{ height: '1px', background: 'var(--color-border)' }} />
            <ScoreBar label="CVSS Base" score={finding.cvssBase} />
            <ScoreBar label="Exploitability" score={finding.exploitability} />
            <ScoreBar label="Scalability" score={finding.scalability} />
            <ScoreBar label="Reachability" score={finding.reachability} />
            
            {finding.cvssVector && (
              <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                <strong>Vector:</strong> <code style={{ fontSize: '10px' }}>{finding.cvssVector}</code>
              </div>
            )}
          </div>
        ) : (
          <div style={{
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            padding: '12px 16px',
            background: 'var(--color-surface)',
            color: 'var(--color-text-secondary)',
            fontSize: '12px'
          }}>
            💡 Risk scoring data is not available for this scan.
          </div>
        )}

        {/* Details & Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Remediation Guidance</span>
          <div 
            style={{ 
              fontSize: '13px', 
              lineHeight: '1.6', 
              color: 'var(--color-text-secondary)',
              background: 'var(--color-accent-light)',
              border: '1px solid var(--color-accent-border)',
              padding: '12px',
              borderRadius: '6px'
            }}
          >
            {finding.mitigation}
          </div>
        </div>

        {/* Metadata Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '13px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Component:</span>
            <span>
              <a href="#" onClick={(e) => { e.preventDefault(); handleViewArchitecture() }} style={{ fontWeight: 500 }}>
                {finding.component}
              </a>
            </span>

            <span style={{ color: 'var(--color-text-muted)' }}>Trust boundary:</span>
            <span>{finding.trustZone || 'None'}</span>

            <span style={{ color: 'var(--color-text-muted)' }}>MAESTRO Layer:</span>
            <span className="monospace" style={{ fontSize: '12px' }}>{finding.maestroLayer || 'N/A'}</span>

            <span style={{ color: 'var(--color-text-muted)' }}>Remediation SLA:</span>
            <span>{finding.sla || 'N/A'}</span>

            <span style={{ color: 'var(--color-text-muted)' }}>Disposition status:</span>
            <span style={{ textTransform: 'capitalize', fontWeight: 500 }}>{finding.disposition || 'N/A'}</span>

            <span style={{ color: 'var(--color-text-muted)' }}>Next review date:</span>
            <span>{finding.reviewDate || 'N/A'}</span>
          </div>

          {finding.affectedAssets && finding.affectedAssets.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Affected Assets:</span>
              <ul style={{ paddingLeft: '16px', color: 'var(--color-text-secondary)' }}>
                {finding.affectedAssets.map((asset, idx) => (
                  <li key={idx} className="monospace" style={{ fontSize: '11px' }}>{asset}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '12px', marginTop: '12px', borderTop: '1px solid var(--color-border)', paddingTop: '24px' }}>
          {finding.hasAttackTree && (
            <Button 
              variant="primary" 
              onClick={handleViewAttackTree}
              icon={<span>🌲</span>}
            >
              View Attack Tree
            </Button>
          )}
          <Button 
            variant="secondary" 
            onClick={handleViewArchitecture}
            icon={<span>🏛️</span>}
          >
            Locate Component
          </Button>
        </div>
      </div>
    </Drawer>
  )
}
export default FindingDrawer
