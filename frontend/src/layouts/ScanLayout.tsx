import React, { useEffect } from 'react'
import { useParams, Outlet, useNavigate } from 'react-router-dom'
import { useScan } from '@/context/ScanContext'
import { useRecentScans } from '@/context/RecentScansContext'

export function ScanLayout() {
  const { scanId } = useParams<{ scanId: string }>()
  const { state: scanState, loadScanFromDir } = useScan()
  const { addOrUpdateEntry } = useRecentScans()
  const navigate = useNavigate()

  useEffect(() => {
    console.log('[ScanLayout] useEffect triggered. scanId:', scanId, 'status:', scanState.status)
    if (!scanId) return

    const decodedDir = decodeURIComponent(scanId)
    console.log('[ScanLayout] decodedDir:', decodedDir)
    
    // Only load if it's not already loaded
    if (scanState.scan?.id !== decodedDir) {
      console.log('[ScanLayout] Triggering loadScanFromDir for:', decodedDir)
      loadScanFromDir(decodedDir).then((data) => {
        console.log('[ScanLayout] loadScanFromDir complete. Result:', data ? 'SUCCESS' : 'FAILURE')
        if (!data) {
          // Failed to load — redirect back to scans
          console.warn('[ScanLayout] Scan load failed. Navigating back to /scans')
          navigate('/scans')
        } else {
          // Successfully loaded — track in history
          let repoName = 'Imported Scan'
          if (!decodedDir.startsWith('custom:')) {
            repoName = decodedDir.split(/[/\\]/).pop() || 'Unknown Repository'
          } else {
            try {
              const fileMap = JSON.parse(decodeURIComponent(decodedDir.substring(7)))
              const archPath = fileMap['architecture.md']
              if (archPath) {
                const parts = archPath.split(/[/\\]/)
                if (parts.length >= 2) {
                  repoName = parts[parts.length - 2]
                }
              }
            } catch (e) {
              console.error('Failed to parse repoName from custom files map:', e)
            }
          }
          console.log('[ScanLayout] Tracking scan in history. repoName:', repoName)
          addOrUpdateEntry({
            id: data.id,
            repoName,
            outputDir: decodedDir,
            scanDate: data.meta.date || new Date().toISOString().split('T')[0],
            lastOpenedAt: new Date().toISOString(),
            provider: data.findings[0]?.cvssVector ? 'anthropic' : undefined, // inferred
            overallScore: data.overallScore,
            findingCount: data.findings.length,
            riskSummary: data.riskSummary
          })
        }
      })
    }
  }, [scanId, loadScanFromDir, addOrUpdateEntry, navigate, scanState.scan])

  if (scanState.status === 'loading') {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        gap: '12px',
        color: 'var(--color-text-secondary)'
      }}>
        <div className="spinner" style={{ width: '24px', height: '24px' }} />
        <span>Loading Threat Model Artifacts...</span>
      </div>
    )
  }

  if (scanState.status === 'error') {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        padding: '24px',
        textAlign: 'center',
        gap: '16px'
      }}>
        <div style={{ fontSize: '32px' }}>⚠️</div>
        <h3>Failed to Load Scan</h3>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: '400px' }}>
          {scanState.error || 'The requested scan output directory could not be read or parsed.'}
        </p>
        <button 
          onClick={() => navigate('/scans')}
          className="btn btn--secondary btn--md"
        >
          Back to Scans
        </button>
      </div>
    )
  }

  return scanState.scan ? <Outlet /> : null
}
export default ScanLayout
