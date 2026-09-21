import React, { useState, useMemo, useCallback } from 'react'
import { useScan } from '@/context/ScanContext'
import { Button } from '../components/ui/Button'

type TabId = 'combined' | 'narrative' | 'sarif'

export function Reports() {
  const { state: scanState } = useScan()
  const scan = scanState.scan
  const [activeTab, setActiveTab] = useState<TabId>('combined')

  if (!scan) return null

  const isCustom = scan.id.startsWith('custom:')

  const fileMap = useMemo((): Record<string, string> => {
    if (isCustom) {
      try {
        return JSON.parse(decodeURIComponent(scan.id.substring(7)))
      } catch {
        return {}
      }
    }
    return {
      'architecture.md': `${scan.outputDir}/architecture.md`,
      'threats.md': `${scan.outputDir}/threats.md`,
      'threat-report.md': `${scan.outputDir}/threat-report.md`,
      'risk-scores.sarif': `${scan.outputDir}/risk-scores.sarif`,
      'threats.sarif': `${scan.outputDir}/threats.sarif`,
      'risk-scores.md': `${scan.outputDir}/risk-scores.md`,
      'combined-report.md': `${scan.outputDir}/combined-report.md`,
    }
  }, [scan, isCustom])

  const handleOpenFolder = () => {
    const targetDir = isCustom && fileMap['architecture.md']
      ? fileMap['architecture.md'].substring(0, fileMap['architecture.md'].lastIndexOf('/'))
      : scan.outputDir
    window.electronAPI.openInFinder(targetDir)
  }

  const handleOpenExactFile = async (logicalName: string) => {
    const path = fileMap[logicalName]
    if (path) {
      window.electronAPI.openInFinder(path)
    }
  }

  // Export combined-report as PDF via Electron printToPDF
  const [pdfExporting, setPdfExporting] = useState(false)

  const handleExportPdf = useCallback(async () => {
    if (!scan.combinedReportHtml || pdfExporting) return
    setPdfExporting(true)

    // Inject a temporary full-page print-ready HTML document into the window
    // so Electron's printToPDF captures it cleanly.
    const printWindow = window.open('', '_blank', 'width=900,height=1200')
    if (!printWindow) {
      // Fallback: direct printToPDF of current page with print CSS
      await window.electronAPI.exportPdf({ defaultFileName: 'combined-report.pdf' })
      setPdfExporting(false)
      return
    }

    const scanDate = scan.meta?.date ?? new Date().toISOString().split('T')[0]
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Threat Modeling Report — ${scanDate}</title>
<style>
  /* ── Reset ── */
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; font-family: 'Georgia', 'Times New Roman', serif; font-size: 11pt; color: #1a1a1a; background: #fff; }

  /* ── Page layout ── */
  body { padding: 20mm 20mm 24mm 20mm; line-height: 1.6; }
  @page { size: A4; margin: 18mm 18mm 22mm 18mm; }

  /* ── Typography ── */
  h1 { font-size: 26pt; font-weight: 700; color: #111; margin: 0 0 8px 0; page-break-after: avoid; }
  h2 { font-size: 16pt; font-weight: 700; color: #1a1a2e; margin: 32px 0 10px 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px; page-break-after: avoid; }
  h3 { font-size: 13pt; font-weight: 600; color: #1e293b; margin: 24px 0 8px 0; page-break-after: avoid; }
  h4 { font-size: 11pt; font-weight: 600; color: #334155; margin: 16px 0 6px 0; }
  p { margin: 0 0 10px 0; }
  ul, ol { margin: 0 0 10px 0; padding-left: 24px; }
  li { margin-bottom: 3px; }
  code { font-family: 'Courier New', monospace; font-size: 9pt; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
  pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; overflow: hidden; margin: 12px 0; }
  pre code { background: none; padding: 0; font-size: 8.5pt; }
  blockquote { border-left: 4px solid #3b82f6; margin: 12px 0; padding: 8px 14px; background: #eff6ff; color: #1e40af; border-radius: 0 4px 4px 0; }
  a { color: #2563eb; text-decoration: none; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 24px 0; }
  em { color: #64748b; }
  strong { font-weight: 700; }

  /* ── Tables ── */
  table { width: 100%; border-collapse: collapse; margin: 12px 0 20px 0; font-size: 9.5pt; page-break-inside: avoid; }
  th { background: #1e293b; color: #fff; font-weight: 600; padding: 7px 10px; text-align: left; }
  td { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fafc; }
  tr:hover td { background: #f1f5f9; }

  /* ── Severity badges (emoji-based, keep them readable) ── */
  .critical-row td { border-left: 3px solid #ef4444; }
  .high-row td    { border-left: 3px solid #f97316; }

  /* ── Cover block ── */
  .cover-block { border: 2px solid #1e293b; border-radius: 8px; padding: 24px; margin-bottom: 32px; }
  .cover-block h1 { border-bottom: none; }

  /* ── Page breaks ── */
  h2 { page-break-before: auto; }
  section { page-break-inside: avoid; }
</style>
</head>
<body>
${scan.combinedReportHtml}
</body>
</html>`

    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()

    // Give the browser a moment to render then trigger IPC PDF export
    setTimeout(async () => {
      try {
        const result = await window.electronAPI.exportPdf({ defaultFileName: 'combined-report.pdf' })
        if (!result.ok && !result.canceled) {
          console.error('[Reports] PDF export failed:', result.error)
        }
      } finally {
        printWindow.close()
        setPdfExporting(false)
      }
    }, 600)
  }, [scan.combinedReportHtml, scan.meta, pdfExporting])

  const tabs: { id: TabId; label: string }[] = [
    { id: 'combined', label: '📊 Combined Report' },
    { id: 'narrative', label: '📄 Threat Narrative Report' },
    { id: 'sarif', label: '💾 SARIF & Code Exports' },
  ]

  return (
    <div style={{ padding: '32px', height: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* ─── Header ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--color-border)', paddingBottom: '16px', flexShrink: 0 }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 600 }}>Scan Outputs & Artifacts</h2>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            Review generated threat narratives and retrieve machine-readable SARIF results.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {activeTab === 'combined' && scan.combinedReportHtml && (
            <Button
              variant="secondary"
              onClick={handleExportPdf}
              icon={<span>{pdfExporting ? '⏳' : '📄'}</span>}
              disabled={pdfExporting}
            >
              {pdfExporting ? 'Exporting…' : 'Export PDF'}
            </Button>
          )}
          <Button variant="secondary" onClick={handleOpenFolder} icon={<span>📂</span>}>
            {isCustom ? 'Open Source Folder' : 'Open Output Folder'}
          </Button>
        </div>
      </div>

      {/* ─── Tabs ─── */}
      <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--color-border)', paddingBottom: '1px', flexShrink: 0 }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              background: 'none',
              border: 'none',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              color: activeTab === tab.id ? 'var(--color-accent)' : 'var(--color-text-muted)',
              borderBottom: activeTab === tab.id ? '2px solid var(--color-accent)' : '2px solid transparent',
              marginBottom: '-1px',
              transition: 'color 0.15s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── Tab Content ─── */}
      <div style={{ flexGrow: 1, overflowY: 'auto', background: 'var(--color-bg)' }}>

        {/* ══ Combined Report ══ */}
        {activeTab === 'combined' && (
          scan.combinedReportHtml ? (
            <div
              className="md-content fade-in"
              style={{ paddingBottom: '40px' }}
              dangerouslySetInnerHTML={{ __html: scan.combinedReportHtml }}
            />
          ) : (
            <div className="fade-in" style={{ padding: '60px 0', textAlign: 'center' }}>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
              <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>No Combined Report Available</h3>
              <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', maxWidth: '420px', margin: '0 auto' }}>
                The combined report is generated automatically after each scan. Re-run the scan or ensure
                <code style={{ margin: '0 4px', padding: '1px 4px', background: 'var(--color-surface)', borderRadius: '3px' }}>
                  threats.md
                </code>
                and
                <code style={{ margin: '0 4px', padding: '1px 4px', background: 'var(--color-surface)', borderRadius: '3px' }}>
                  risk-scores.md
                </code>
                are loaded.
              </p>
            </div>
          )
        )}

        {/* ══ Threat Narrative Report ══ */}
        {activeTab === 'narrative' && (
          scan.reportHtml ? (
            <div
              className="md-content fade-in"
              style={{ paddingBottom: '40px' }}
              dangerouslySetInnerHTML={{ __html: scan.reportHtml }}
            />
          ) : (
            <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--color-text-muted)' }}>
              No threat-report.md narrative report file loaded.
            </div>
          )
        )}

        {/* ══ SARIF & Code Exports ══ */}
        {activeTab === 'sarif' && (
          <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '700px' }}>

            {/* combined-report.md */}
            {fileMap['combined-report.md'] && (
              <ArtifactCard
                name="combined-report.md"
                description="Combined client-deliverable report consolidating all findings from threats.md, risk-scores.md, attack trees, and executive summary"
                path={fileMap['combined-report.md']}
                onLocate={() => handleOpenExactFile('combined-report.md')}
                badge={{ label: 'New', color: '#10b981' }}
              />
            )}

            {/* threats.sarif */}
            {fileMap['threats.sarif'] && (
              <ArtifactCard
                name="threats.sarif"
                description="Machine-readable SARIF v2.1 export of all STRIDE and AI threat findings"
                path={fileMap['threats.sarif']}
                onLocate={() => handleOpenExactFile('threats.sarif')}
              />
            )}

            {/* risk-scores.sarif */}
            {fileMap['risk-scores.sarif'] && (
              <ArtifactCard
                name="risk-scores.sarif"
                description="Machine-readable SARIF v2.1 export with quantitative risk scores and CVSS vectors"
                path={fileMap['risk-scores.sarif']}
                onLocate={() => handleOpenExactFile('risk-scores.sarif')}
              />
            )}

            {/* threats.md */}
            {fileMap['threats.md'] && (
              <ArtifactCard
                name="threats.md"
                description="Raw STRIDE/AI threat finding tables with promoted findings inventory"
                path={fileMap['threats.md']}
                onLocate={() => handleOpenExactFile('threats.md')}
              />
            )}

            {/* risk-scores.md */}
            {fileMap['risk-scores.md'] && (
              <ArtifactCard
                name="risk-scores.md"
                description="Quantitative risk scoring report with CVSS, exploitability, scalability and governance SLA fields"
                path={fileMap['risk-scores.md']}
                onLocate={() => handleOpenExactFile('risk-scores.md')}
              />
            )}

            {/* architecture.md */}
            {fileMap['architecture.md'] && (
              <ArtifactCard
                name="architecture.md"
                description="Architecture Reference Document (ARD) — discovered or supplied system architecture used as scan input"
                path={fileMap['architecture.md']}
                onLocate={() => handleOpenExactFile('architecture.md')}
              />
            )}

          </div>
        )}

      </div>
    </div>
  )
}

// ─── Sub-component: Artifact Card ─────────────────────────────────────────────

interface ArtifactCardProps {
  name: string
  description: string
  path: string
  onLocate: () => void
  badge?: { label: string; color: string }
}

function ArtifactCard({ name, description, path, onLocate, badge }: ArtifactCardProps) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '16px',
      borderRadius: '8px',
      border: '1px solid var(--color-border)',
      background: 'var(--color-surface)',
    }}>
      <div style={{ flex: 1, minWidth: 0, paddingRight: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <h4 style={{ fontWeight: 600, fontSize: '13px' }}>{name}</h4>
          {badge && (
            <span style={{
              fontSize: '10px',
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: '9999px',
              background: badge.color + '22',
              color: badge.color,
              border: `1px solid ${badge.color}44`,
              letterSpacing: '0.04em',
            }}>
              {badge.label}
            </span>
          )}
        </div>
        <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginBottom: '4px' }}>
          {description}
        </p>
        <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', wordBreak: 'break-all', opacity: 0.7 }}>
          {path}
        </p>
      </div>
      <Button size="sm" variant="secondary" onClick={onLocate}>
        Locate File
      </Button>
    </div>
  )
}

export default Reports
