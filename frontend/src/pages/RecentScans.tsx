import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRecentScans } from '@/context/RecentScansContext'
import { useScan } from '@/context/ScanContext'
import { validateOutputDir, mapFilesByRole, validateFileMap } from '../services/artifactLoader'
import { filenameToFindingId } from '../parsers/parseAttackTrees'
import { Button } from '../components/ui/Button'
import { SeverityBadge } from '../components/ui/Badge'

interface ImportSession {
  architecture: string | null
  threats: string | null
  riskScores: string | null
  threatReport: string | null
  attackTrees: string[]
}

function formatScanDate(dateStr: string | undefined | null): string {
  if (!dateStr) return 'Date unknown'
  const cleaned = dateStr.trim()
  if (cleaned.toLowerCase() === 'invalid date' || cleaned === '') {
    return 'Date unknown'
  }
  const parsed = new Date(cleaned)
  if (isNaN(parsed.getTime())) {
    return 'Date unknown'
  }
  return parsed.toLocaleDateString()
}

export function RecentScans() {
  const navigate = useNavigate()
  const { history, removeEntry } = useRecentScans()
  const { clearScan } = useScan()
  
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  
  // Custom Import wizard session state
  const [showImportModal, setShowImportModal] = useState(false)
  const [importSession, setImportSession] = useState<ImportSession>({
    architecture: null,
    threats: null,
    riskScores: null,
    threatReport: null,
    attackTrees: []
  })

  const handleOpenFolderScan = async () => {
    setLoadError(null)
    const dir = await window.electronAPI.openDirectory()
    if (!dir) return

    // Validate directory contents
    const check = await validateOutputDir(dir)
    if (!check.valid) {
      setLoadError(`Invalid directory. Missing required files: ${check.missing.join(', ')}`)
      return
    }

    const encodedDir = encodeURIComponent(dir)
    navigate(`/scan/${encodedDir}/dashboard`)
  }

  const handleLoadRecent = (dir: string) => {
    const encodedDir = encodeURIComponent(dir)
    navigate(`/scan/${encodedDir}/dashboard`)
  }

  // ─── Import Wizard logic ───

  const handleUploadSlot = async (slot: 'architecture' | 'threats' | 'riskScores' | 'threatReport' | 'attackTrees') => {
    setLoadError(null)
    const filterMap: Record<string, string[]> = {
      architecture: ['md'],
      threats: ['md'],
      riskScores: ['sarif', 'md'],
      threatReport: ['md'],
      attackTrees: ['md']
    }
    if (slot === 'attackTrees') {
      const files = await window.electronAPI.openMultipleFiles([
        { name: 'Attack Tree Diagrams', extensions: filterMap[slot] }
      ])
      if (!files || files.length === 0) return
      files.forEach(file => assignFileToSlot(file, slot))
    } else {
      const file = await window.electronAPI.openFile([
        { name: 'Threat Model File', extensions: filterMap[slot] }
      ])
      if (!file) return
      assignFileToSlot(file, slot)
    }
  }

  const assignFileToSlot = (file: string, hintSlot?: string) => {
    const filename = file.split(/[/\\]/).pop() || ''
    const lower = filename.toLowerCase()

    if (lower === 'architecture.md' || lower === 'architecture_discovered.md') {
      setImportSession(prev => ({ ...prev, architecture: file }))
    } else if (lower === 'threats.md') {
      setImportSession(prev => ({ ...prev, threats: file }))
    } else if (lower === 'threat-report.md') {
      setImportSession(prev => ({ ...prev, threatReport: file }))
    } else if (lower === 'risk-scores.sarif' || lower === 'risk-scores.md' || lower === 'threats.sarif') {
      setImportSession(prev => ({ ...prev, riskScores: file }))
    } else {
      const match = /^([a-zA-Z0-9]+-\d+)(?:-attack-tree)?\.md$/i.exec(filename)
      if (match) {
        setImportSession(prev => {
          if (prev.attackTrees.includes(file)) return prev
          return { ...prev, attackTrees: [...prev.attackTrees, file] }
        })
      } else if (hintSlot === 'attackTrees') {
        setImportSession(prev => {
          if (prev.attackTrees.includes(file)) return prev
          return { ...prev, attackTrees: [...prev.attackTrees, file] }
        })
      } else if (hintSlot) {
        setImportSession(prev => ({ ...prev, [hintSlot]: file }))
      }
    }
  }

  const handleRemoveSlot = (slot: keyof ImportSession) => {
    setImportSession(prev => {
      if (slot === 'attackTrees') {
        return { ...prev, attackTrees: [] }
      }
      return { ...prev, [slot]: null }
    })
  }

  const handleRemoveAttackTree = (index: number) => {
    setImportSession(prev => ({
      ...prev,
      attackTrees: prev.attackTrees.filter((_, idx) => idx !== index)
    }))
  }

  const isImportValid = () => {
    return !!importSession.architecture && !!importSession.threats
  }

  const handleLaunchImportedScan = () => {
    if (!isImportValid()) return

    // Transform importSession to fileMap format
    const fileMap: Record<string, string> = {
      'architecture.md': importSession.architecture!,
      'threats.md': importSession.threats!
    }

    const riskFile = importSession.riskScores
    if (riskFile) {
      if (riskFile.endsWith('.sarif')) {
        fileMap['risk-scores.sarif'] = riskFile
      } else {
        fileMap['risk-scores.md'] = riskFile
      }
    }

    if (importSession.threatReport) {
      fileMap['threat-report.md'] = importSession.threatReport
    }

    importSession.attackTrees.forEach((treePath) => {
      const filename = treePath.split(/[/\\]/).pop() || ''
      const findingId = filenameToFindingId(filename)
      fileMap[`attack-tree-${findingId}`] = treePath
    })

    const customId = `custom:${encodeURIComponent(JSON.stringify(fileMap))}`
    setShowImportModal(false)
    navigate(`/scan/${encodeURIComponent(customId)}/dashboard`)
  }

  // ─── Drag and Drop Handlers ───

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    setLoadError(null)

    const files = e.dataTransfer.files
    if (files.length === 0) return

    // Open wizard and assign files automatically
    setShowImportModal(true)
    for (let i = 0; i < files.length; i++) {
      const path = (files[i] as any).path
      if (path) {
        assignFileToSlot(path)
      }
    }
  }

  const getFileName = (path: string | null) => {
    if (!path) return ''
    return path.split(/[/\\]/).pop() || ''
  }

  return (
    <div 
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ 
        padding: '32px', 
        display: 'flex', 
        flexDirection: 'column', 
        gap: '32px',
        height: '100%',
        position: 'relative'
      }}
    >
      {/* Drag & Drop Visual Overlay */}
      {isDragging && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(37, 99, 235, 0.08)',
          border: '3px dashed var(--color-accent)',
          borderRadius: '12px',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none'
        }}>
          <div style={{
            background: 'var(--color-bg)',
            padding: '24px 48px',
            borderRadius: '8px',
            boxShadow: 'var(--shadow-lg)',
            textAlign: 'center'
          }}>
            <h3 style={{ fontSize: '18px', color: 'var(--color-accent)', marginBottom: '8px' }}>
              Drop Threat Model Files Here
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>
              Release to populate import session slots.
            </p>
          </div>
        </div>
      )}

      {/* ─── Import Scan Wizard Modal Overlay ─── */}
      {showImportModal && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0,
          width: '100vw', height: '100vh',
          background: 'rgba(17, 24, 39, 0.25)',
          backdropFilter: 'blur(3px)',
          zIndex: 'var(--z-modal)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <div style={{
            background: 'var(--color-bg)',
            borderRadius: '12px',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-xl)',
            width: '560px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '20px var(--space-6)',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ fontSize: '16px', fontWeight: 600 }}>Import Existing Scan package</h3>
              <button 
                onClick={() => setShowImportModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', lineHeight: '1.5' }}>
                Upload files one at a time. Required files must be selected to load the dashboard. Drag-and-drop any file into the workspace to auto-assign it.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                
                {/* 1. Architecture */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: importSession.architecture ? 'var(--color-bg)' : 'var(--color-surface)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>
                      Architecture Reference <span style={{ color: '#ef4444', fontSize: '11px', fontWeight: 500 }}>(Required)</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                      {importSession.architecture ? `✓ ${getFileName(importSession.architecture)}` : '⏳ Expected: architecture.md'}
                    </div>
                  </div>
                  {importSession.architecture ? (
                    <button onClick={() => handleRemoveSlot('architecture')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}>Remove</button>
                  ) : (
                    <Button size="sm" onClick={() => handleUploadSlot('architecture')}>Upload</Button>
                  )}
                </div>

                {/* 2. Threats */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: importSession.threats ? 'var(--color-bg)' : 'var(--color-surface)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>
                      Threats Taxonomy <span style={{ color: '#ef4444', fontSize: '11px', fontWeight: 500 }}>(Required)</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                      {importSession.threats ? `✓ ${getFileName(importSession.threats)}` : '⏳ Expected: threats.md'}
                    </div>
                  </div>
                  {importSession.threats ? (
                    <button onClick={() => handleRemoveSlot('threats')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}>Remove</button>
                  ) : (
                    <Button size="sm" onClick={() => handleUploadSlot('threats')}>Upload</Button>
                  )}
                </div>

                {/* 3. Risk Scores */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: importSession.riskScores ? 'var(--color-bg)' : 'var(--color-surface)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>
                      Risk Scores <span style={{ color: 'var(--color-text-muted)', fontSize: '11px', fontWeight: 400 }}>(Optional)</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                      {importSession.riskScores ? `✓ ${getFileName(importSession.riskScores)}` : 'Not Uploaded — Expected: risk-scores.sarif or risk-scores.md'}
                    </div>
                  </div>
                  {importSession.riskScores ? (
                    <button onClick={() => handleRemoveSlot('riskScores')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}>Remove</button>
                  ) : (
                    <Button size="sm" onClick={() => handleUploadSlot('riskScores')}>Upload</Button>
                  )}
                </div>

                {/* 4. Threat Report */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: importSession.threatReport ? 'var(--color-bg)' : 'var(--color-surface)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>
                      Threat Narrative Report <span style={{ color: 'var(--color-text-muted)', fontSize: '11px', fontWeight: 400 }}>(Optional)</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                      {importSession.threatReport ? `✓ ${getFileName(importSession.threatReport)}` : 'Not Uploaded — Expected: threat-report.md'}
                    </div>
                  </div>
                  {importSession.threatReport ? (
                    <button onClick={() => handleRemoveSlot('threatReport')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}>Remove</button>
                  ) : (
                    <Button size="sm" onClick={() => handleUploadSlot('threatReport')}>Upload</Button>
                  )}
                </div>

                {/* 5. Attack Trees */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: importSession.attackTrees.length > 0 ? 'var(--color-bg)' : 'var(--color-surface)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600 }}>
                        Attack Trees <span style={{ color: 'var(--color-text-muted)', fontSize: '11px', fontWeight: 400 }}>(Optional)</span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                        {importSession.attackTrees.length > 0 ? `✓ ${importSession.attackTrees.length} Diagrams Uploaded` : 'Not Uploaded — Expected: *-attack-tree.md'}
                      </div>
                    </div>
                    <Button size="sm" onClick={() => handleUploadSlot('attackTrees')}>Add File</Button>
                  </div>
                  
                  {importSession.attackTrees.length > 0 && (
                    <div style={{
                      marginTop: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      background: 'var(--color-surface)',
                      padding: '8px',
                      borderRadius: '6px',
                      maxHeight: '120px',
                      overflowY: 'auto'
                    }}>
                      {importSession.attackTrees.map((tree, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                          <span className="monospace truncate" style={{ maxWidth: '300px' }}>{getFileName(tree)}</span>
                          <button 
                            onClick={() => handleRemoveAttackTree(idx)}
                            style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: '10px' }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '12px',
              background: 'var(--color-surface)'
            }}>
              <Button onClick={() => setShowImportModal(false)}>Cancel</Button>
              <Button 
                variant="primary" 
                disabled={!isImportValid()}
                onClick={handleLaunchImportedScan}
              >
                Load Scan
              </Button>
            </div>

          </div>
        </div>
      )}

      {/* Welcome header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 600 }}>Security Analysis Hub</h2>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            Open existing threat assessments, import local artifacts, or launch new architecture model scans.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <Button variant="primary" onClick={() => navigate('/new-scan')} icon={<span>➕</span>}>
            New Scan
          </Button>
          <Button variant="secondary" onClick={() => setShowImportModal(true)} icon={<span>📥</span>}>
            Import Scan Files
          </Button>
          <Button variant="secondary" onClick={handleOpenFolderScan} icon={<span>📂</span>}>
            Open Scan Folder
          </Button>
        </div>
      </div>

      {loadError && (
        <div style={{
          border: '1px solid var(--severity-critical-border)',
          background: 'var(--severity-critical-bg)',
          color: 'var(--severity-critical)',
          padding: '16px',
          borderRadius: '8px',
          fontSize: '13px',
          lineHeight: '1.5'
        }}>
          <strong>Load Error:</strong> {loadError}
        </div>
      )}

      {/* Scans table history list */}
      <section style={{
        border: '1px solid var(--color-border)',
        borderRadius: '12px',
        background: 'var(--color-bg)',
        boxShadow: 'var(--shadow-sm)',
        overflow: 'hidden'
      }}>
        <div style={{ padding: '20px', borderBottom: '1px solid var(--color-border)' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 600 }}>Recent Threat Models</h3>
        </div>

        {history.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
            <span style={{ fontSize: '32px' }}>📂</span>
            <span style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>
              No threat models in history. Open a folder, drag files here, or start a new scan.
            </span>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ padding: '12px 20px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Project Repository</th>
                <th style={{ padding: '12px 20px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Scan Date</th>
                <th style={{ padding: '12px 20px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Findings</th>
                <th style={{ padding: '12px 20px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Max Score</th>
                <th style={{ padding: '12px 20px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Output Folder Path</th>
                <th style={{ padding: '12px 20px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => {
                const isCustom = entry.outputDir.startsWith('custom:')
                const pathDisplay = isCustom ? 'Imported Files Map' : entry.outputDir
                return (
                  <tr 
                    key={entry.id}
                    style={{ borderBottom: '1px solid var(--color-border)', cursor: 'pointer', transition: 'background var(--transition-fast)' }}
                    onClick={() => handleLoadRecent(entry.outputDir)}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-surface)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={{ padding: '14px 20px', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      {entry.repoName}
                    </td>
                    <td style={{ padding: '14px 20px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                      {formatScanDate(entry.scanDate)}
                    </td>
                    <td style={{ padding: '14px 20px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                      {entry.findingCount ?? 0} items
                    </td>
                    <td style={{ padding: '14px 20px', fontSize: '13px' }}>
                      <span className="monospace" style={{ fontWeight: 600 }}>
                        {entry.overallScore !== undefined ? entry.overallScore.toFixed(1) : 'N/A'}
                      </span>
                    </td>
                    <td className="truncate" style={{ padding: '14px 20px', fontSize: '12px', color: 'var(--color-text-muted)', maxWidth: '300px' }} title={entry.outputDir}>
                      {pathDisplay}
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <button 
                        onClick={() => removeEntry(entry.id)}
                        style={{
                          background: 'none', border: 'none', color: '#dc2626', fontSize: '11px', cursor: 'pointer', fontWeight: 500
                        }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>


    </div>
  )
}
export default RecentScans
