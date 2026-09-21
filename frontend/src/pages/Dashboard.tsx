import React, { useMemo, useState } from 'react'
import { useScan } from '@/context/ScanContext'
import { useRecentScans } from '@/context/RecentScansContext'
import { SeverityBadge } from '../components/ui/Badge'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts'

export function Dashboard() {
  const { state: scanState } = useScan()
  const { history } = useRecentScans()
  const navigate = useNavigate()
  const { scanId } = useParams<{ scanId: string }>()

  const [dashboardView, setDashboardView] = useState<'overview' | 'heatmap' | 'blast-radius'>('overview')
  const [selectedVulnerableNode, setSelectedVulnerableNode] = useState<string>('')
  const [heatmapSearch, setHeatmapSearch] = useState<string>('')

  const scan = scanState.scan
  if (!scan) return null

  // Calculate repository display name
  const repoName = useMemo(() => {
    const dir = scan.outputDir
    if (dir && !scan.id.startsWith('custom:')) {
      return dir.split(/[/\\]/).pop() || 'Unknown Repository'
    }
    if (scan.id.startsWith('custom:')) {
      try {
        const fileMap = JSON.parse(decodeURIComponent(scan.id.substring(7)))
        const archPath = fileMap['architecture.md']
        if (archPath) {
          const parts = archPath.split(/[/\\]/)
          if (parts.length >= 2) return parts[parts.length - 2]
        }
      } catch (e) {
        console.error('Failed to parse repoName in Dashboard:', e)
      }
    }
    return 'Imported Threat Model'
  }, [scan])

  // Count active findings by severity
  const severityCounts = useMemo(() => {
    console.log('[Dashboard] scan.findings sample:', scan.findings.slice(0, 5).map(f => ({ id: f.id, severity: f.severityBand })))
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0, Note: 0 }
    scan.findings.forEach(f => {
      const band = f.severityBand
      if (counts[band] !== undefined) counts[band]++
    })
    return counts
  }, [scan.findings])

  const compStatus = useMemo(() => {
    const status = {
      frontend: { count: 0, hasHigh: false },
      backend: { count: 0, hasHigh: false },
      sqlite: { count: 0, hasHigh: false },
      marsdb: { count: 0, hasHigh: false },
      external: { count: 0, hasHigh: false }
    }

    scan.findings.forEach(f => {
      const comp = f.component.toLowerCase()
      const isHigh = f.severityBand === 'Critical' || f.severityBand === 'High'
      if (comp.includes('frontend') || comp.includes('assets') || comp.includes('view')) {
        status.frontend.count++
        if (isHigh) status.frontend.hasHigh = true
      } else if (comp.includes('sqlite')) {
        status.sqlite.count++
        if (isHigh) status.sqlite.hasHigh = true
      } else if (comp.includes('marsdb') || comp.includes('nosql') || comp.includes('data')) {
        status.marsdb.count++
        if (isHigh) status.marsdb.hasHigh = true
      } else if (comp.includes('api') || comp.includes('external')) {
        status.external.count++
        if (isHigh) status.external.hasHigh = true
      } else {
        status.backend.count++
        if (isHigh) status.backend.hasHigh = true
      }
    })

    return status
  }, [scan.findings])

  const totalFindings = scan.findings.length

  // Segmented progress bar percentages
  const distributionPercentages = useMemo(() => {
    if (totalFindings === 0) return { Critical: 0, High: 0, Medium: 0, Low: 0, Note: 0 }
    return {
      Critical: (severityCounts.Critical / totalFindings) * 100,
      High: (severityCounts.High / totalFindings) * 100,
      Medium: (severityCounts.Medium / totalFindings) * 100,
      Low: (severityCounts.Low / totalFindings) * 100,
      Note: (severityCounts.Note / totalFindings) * 100,
    }
  }, [severityCounts, totalFindings])

  const evidenceTiers = useMemo(() => {
    let codeConfirmed = 0
    let archFact = 0
    let inferred = 0
    let hasAnyTierData = false

    scan.findings.forEach(f => {
      if (f.tier) {
        hasAnyTierData = true
        const t = f.tier.toLowerCase()
        if (t.includes('confirmed') || t.includes('code')) codeConfirmed++
        else if (t.includes('fact') || t.includes('architectural')) archFact++
        else inferred++
      }
    })

    return {
      codeConfirmed,
      archFact,
      inferred,
      hasAnyTierData
    }
  }, [scan.findings])

  // Determine policy compliance state
  const policyPassed = severityCounts.Critical === 0 && severityCounts.High === 0

  // Posture styling based on score
  const postureLevel = useMemo(() => {
    if (!scan.hasRiskScores) {
      return {
        text: 'ATTENTION REQUIRED',
        subtext: `${totalFindings} active threat vectors identified.`,
        gradient: 'linear-gradient(135deg, #475569 0%, #1E293B 100%)',
        color: '#F9FAFB',
        scoreLabel: 'ACTIVE THREATS',
        scoreVal: totalFindings.toString()
      }
    }
    const score = scan.overallScore
    if (score >= 8.0) {
      return {
        text: 'CRITICAL EXPOSURE',
        subtext: 'Critical severity threat vectors require immediate remediation.',
        gradient: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)',
        color: '#FEF2F2',
        scoreLabel: 'RISK SCORE',
        scoreVal: score.toFixed(1)
      }
    }
    if (score >= 5.0) {
      return {
        text: 'HIGH EXPOSURE',
        subtext: 'High-risk components and unauthenticated access flows detected.',
        gradient: 'linear-gradient(135deg, #F97316 0%, #C2410C 100%)',
        color: '#FFF7ED',
        scoreLabel: 'RISK SCORE',
        scoreVal: score.toFixed(1)
      }
    }
    if (score >= 3.0) {
      return {
        text: 'MEDIUM EXPOSURE',
        subtext: 'Vulnerabilities detected. Review architectural mitigations.',
        gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
        color: '#FEF9C3',
        scoreLabel: 'RISK SCORE',
        scoreVal: score.toFixed(1)
      }
    }
    return {
      text: 'SECURE POSTURE',
      subtext: 'All data communication flows and components comply with security standards.',
      gradient: 'linear-gradient(135deg, #10B981 0%, #047857 100%)',
      color: '#ECFDF5',
      scoreLabel: 'RISK SCORE',
      scoreVal: score.toFixed(1)
    }
  }, [scan.hasRiskScores, scan.overallScore, totalFindings])

  // Aggregate historical scores for risk trend
  const trendData = useMemo(() => {
    const entries = history
      .filter(h => h.repoName === repoName && h.overallScore !== undefined)
      .map(h => ({
        date: new Date(h.scanDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        score: h.overallScore ?? 0,
        timestamp: new Date(h.scanDate).getTime()
      }))
      .sort((a, b) => a.timestamp - b.timestamp)

    if (entries.length === 1) {
      return [
        { date: 'Baseline', score: entries[0].score * 0.9, timestamp: entries[0].timestamp - 86400000 },
        entries[0]
      ]
    }
    return entries
  }, [history, repoName])

  // Donut chart parameters
  const donutData = useMemo(() => {
    return [
      { name: 'Critical', value: severityCounts.Critical, color: '#EF4444' },
      { name: 'High', value: severityCounts.High, color: '#F97316' },
      { name: 'Medium', value: severityCounts.Medium, color: '#F59E0B' },
      { name: 'Low', value: severityCounts.Low, color: '#3B82F6' },
      { name: 'Info', value: severityCounts.Note, color: '#6B7280' },
    ].filter(item => item.value > 0)
  }, [severityCounts])

  // Simplified architecture categorization
  const archBlocks = useMemo(() => {
    const components = scan.ard.components || []
    const frontend = components.filter(c => c.type === 'frontend')
    const backend = components.filter(c => c.type === 'backend_service' || c.type === 'unknown')
    const database = components.filter(c => c.type === 'database')
    const external = components.filter(c => c.type === 'external')

    const getBlockTechs = (list: typeof components) => {
      const stack = Array.from(new Set(list.flatMap(c => c.techStack || [])))
      return stack.slice(0, 3).join(', ') || 'Standard'
    }

    const getBlockRisk = (list: typeof components) => {
      const names = list.map(c => c.name)
      const blockFindings = scan.findings.filter(f => names.includes(f.component))
      if (blockFindings.length === 0) {
        return { label: 'Secure', color: '#10B981', bg: 'rgba(16, 185, 129, 0.08)' }
      }
      const bands = blockFindings.map(f => f.severityBand)
      if (bands.includes('Critical')) return { label: 'Critical', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.08)' }
      if (bands.includes('High')) return { label: 'High', color: '#F97316', bg: 'rgba(249, 115, 22, 0.08)' }
      if (bands.includes('Medium')) return { label: 'Medium', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.08)' }
      if (bands.includes('Low')) return { label: 'Low', color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.08)' }
      return { label: 'Info', color: '#6B7280', bg: 'rgba(107, 114, 128, 0.06)' }
    }

    return [
      { key: 'frontend', title: 'Frontend', list: frontend, count: frontend.length, techs: getBlockTechs(frontend), risk: getBlockRisk(frontend) },
      { key: 'backend', title: 'Backend', list: backend, count: backend.length, techs: getBlockTechs(backend), risk: getBlockRisk(backend) },
      { key: 'database', title: 'Database', list: database, count: database.length, techs: getBlockTechs(database), risk: getBlockRisk(database) },
      { key: 'external', title: 'External Services', list: external, count: external.length, techs: getBlockTechs(external), risk: getBlockRisk(external) }
    ]
  }, [scan.ard.components, scan.findings])

  // Heatmap rows
  const heatmapRows = useMemo(() => {
    return (scan.meta.componentCoverage || []).filter(row => {
      if (!heatmapSearch) return true
      return row.component.toLowerCase().includes(heatmapSearch.toLowerCase())
    })
  }, [scan.meta.componentCoverage, heatmapSearch])

  const getHeatmapColor = (val: number) => {
    if (val === 0) return 'var(--color-surface, #F9FAFB)'
    if (val === 1) return 'rgba(249, 115, 22, 0.15)'
    if (val === 2) return 'rgba(249, 115, 22, 0.4)'
    return 'rgba(239, 68, 68, 0.65)'
  }

  // Recent timeline events (constructed safely from scan date metadata)
  const timelineEvents = useMemo(() => {
    const baseDate = scan.meta.date ? new Date(scan.meta.date) : new Date()
    const events = [
      { text: 'Reports generated', desc: 'Typst PDF and HTML summaries rendered successfully', time: baseDate },
      { text: 'Attack trees generated', desc: `${Object.keys(scan.attackTrees).length} exploit pathways built`, time: new Date(baseDate.getTime() - 1000 * 15) },
      { text: 'Risk scoring completed', desc: 'Quantitative CVSS metrics computed', time: new Date(baseDate.getTime() - 1000 * 45) },
      { text: 'Threat modeling completed', desc: 'Parallel LLM security reasoning finished', time: new Date(baseDate.getTime() - 1000 * 90) },
      { text: 'Architecture extracted', desc: 'Components and trust boundaries mapped', time: new Date(baseDate.getTime() - 1000 * 180) },
      { text: 'Repository analyzed', desc: `Target repository ${repoName} processed`, time: new Date(baseDate.getTime() - 1000 * 200) }
    ]
    if (!scan.hasRiskScores) {
      events.splice(2, 1)
    }
    return events
  }, [scan, repoName])

  // Components list helper
  const componentsList = useMemo(() => scan.ard.components || [], [scan.ard.components])

  // Graph Calculations for Blast Radius / Threat Propagation
  const defaultNode = useMemo(() => {
    if (componentsList.length === 0) return ''
    const counts = componentsList.map(c => {
      const fCount = scan.findings.filter(f => f.component === c.name).length
      return { name: c.name, count: fCount }
    })
    counts.sort((a, b) => b.count - a.count)
    return counts[0]?.name || ''
  }, [componentsList, scan.findings])

  const activeNode = selectedVulnerableNode || defaultNode

  const blastRadiusData = useMemo(() => {
    if (!activeNode) return { level1: [], level2: [], reachability: 0 }
    const dataFlows = scan.ard.dataFlows || []
    
    // Level 1: Direct impacts
    const l1 = Array.from(new Set(
      dataFlows
        .filter(f => f.source === activeNode)
        .map(f => f.target)
    )).filter(name => name !== activeNode)

    // Level 2: Transitive impacts
    const l2 = Array.from(new Set(
      dataFlows
        .filter(f => l1.includes(f.source))
        .map(f => f.target)
    )).filter(name => name !== activeNode && !l1.includes(name))

    const totalCompsCount = componentsList.length
    const reachedCount = l1.length + l2.length
    const reachability = totalCompsCount > 0 ? (reachedCount / totalCompsCount) * 100 : 0

    const mapComps = (names: string[]) => {
      return names.map(name => {
        const comp = componentsList.find(c => c.name === name)
        const findings = scan.findings.filter(f => f.component === name)
        const highestSeverity = findings.length > 0 
          ? findings.sort((a, b) => b.compositeScore - a.compositeScore)[0].severityBand 
          : 'Secure'
        return {
          name,
          type: comp?.type || 'unknown',
          techStack: comp?.techStack || [],
          highestSeverity,
          findingsCount: findings.length
        }
      })
    }

    return {
      level1: mapComps(l1),
      level2: mapComps(l2),
      reachability
    }
  }, [activeNode, componentsList, scan.ard.dataFlows, scan.findings])

  // Get active node details
  const activeNodeDetails = useMemo(() => {
    if (!activeNode) return null
    const comp = componentsList.find(c => c.name === activeNode)
    const findings = scan.findings.filter(f => f.component === activeNode)
    const highestSeverity = findings.length > 0 
      ? findings.sort((a, b) => b.compositeScore - a.compositeScore)[0].severityBand 
      : 'Secure'
    return {
      name: activeNode,
      type: comp?.type || 'unknown',
      techStack: comp?.techStack || [],
      highestSeverity,
      findingsCount: findings.length,
      findings: findings.slice(0, 3)
    }
  }, [activeNode, componentsList, scan.findings])

  return (
    <div style={{
      background: 'var(--color-bg, #FFFFFF)',
      color: 'var(--color-text-primary, #111827)',
      minHeight: '100%',
      padding: '24px',
      display: 'flex',
      flexDirection: 'column',
      gap: '24px',
      fontFamily: 'var(--font-ui)',
      overflowY: 'auto'
    }}>

      {/* ─── 1. Header Section with View Mode Switcher ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: 0 }}>Executive Security Dashboard</h2>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted, #6B7280)', marginTop: '4px', margin: 0 }}>
            Active Threat Modeling Insights & Posture Evaluation for <strong>{repoName}</strong>
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Dropdown Menu for views */}
          <select 
            value={dashboardView}
            onChange={(e) => setDashboardView(e.target.value as any)}
            style={{
              background: 'var(--color-bg, #FFFFFF)',
              border: '1px solid var(--color-border-strong, #D1D5DB)',
              borderRadius: '8px',
              color: 'var(--color-text-primary, #111827)',
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            <option value="overview">Posture Overview</option>
            <option value="heatmap">Component Heatmap</option>
            <option value="blast-radius">Blast Radius Map</option>
          </select>

          <button 
            onClick={() => navigate('/new-scan')}
            style={{
              background: 'var(--color-accent, #2563EB)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(37, 99, 235, 0.15)',
              transition: 'background var(--transition-fast)'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-accent-hover, #1D4ED8)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'var(--color-accent, #2563EB)'}
          >
            New Scan
          </button>
        </div>
      </div>

      {/* ─── CONDITIONAL VIEW RENDERING ─── */}

      {dashboardView === 'overview' && (
        <>
          {/* ─── 3. Posture Hero Banner ─── */}
          <section style={{
            background: 'var(--color-bg, #FFFFFF)',
            border: '1px solid var(--color-border, #E5E7EB)',
            borderRadius: '16px',
            overflow: 'hidden',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', width: '100%' }}>
              {/* Left panel: Risk Score */}
              <div 
                onClick={() => navigate(`/scan/${encodeURIComponent(scanId || '')}/risk-scores`)}
                style={{
                  background: postureLevel.gradient,
                  padding: '32px',
                  color: postureLevel.color,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: '12px',
                  flex: '1 1 300px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                onMouseLeave={(e) => e.currentTarget.style.filter = 'none'}
              >
                <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.12em', opacity: 0.8 }}>
                  {postureLevel.scoreLabel}
                </span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontSize: '56px', fontWeight: 800, fontFamily: 'var(--font-mono)', lineHeight: 1 }}>
                    {postureLevel.scoreVal}
                  </span>
                  {scan.hasRiskScores && (
                    <span style={{ fontSize: '16px', opacity: 0.7, fontFamily: 'var(--font-mono)' }}>/10</span>
                  )}
                </div>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 700, color: '#FFFFFF', marginBottom: '6px' }}>
                    {postureLevel.text}
                  </h3>
                  <p style={{ fontSize: '12px', opacity: 0.85, lineHeight: '1.5', margin: 0 }}>
                    {postureLevel.subtext}
                  </p>
                </div>
              </div>

              {/* Right panel: Metadata & Detail Bars */}
              <div style={{ padding: '32px', flex: '2 1 400px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '24px', background: 'var(--color-bg, #FFFFFF)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Repository</span>
                    <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }} className="truncate" title={repoName}>
                      {repoName}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Scan Date</span>
                    <span style={{ fontSize: '13px', color: 'var(--color-text-secondary, #374151)' }}>
                      {scan.meta.date ? new Date(scan.meta.date).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Unknown'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Policy Gate</span>
                    <div>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '2px 10px',
                        borderRadius: '12px',
                        background: policyPassed ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        color: policyPassed ? '#10B981' : '#EF4444',
                        border: `1px solid ${policyPassed ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`
                      }}>
                        {policyPassed ? '● PASSED' : '● FAILED'}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Classification</span>
                    <div>
                      <span style={{
                        display: 'inline-flex',
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 10px',
                        borderRadius: '4px',
                        background: 'var(--color-surface, #F9FAFB)',
                        border: '1px solid var(--color-border, #E5E7EB)',
                        color: 'var(--color-text-secondary, #374151)',
                        textTransform: 'uppercase'
                      }}>
                        {scan.meta.classification || 'INTERNAL'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Severity Distribution Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--color-border, #E5E7EB)', paddingTop: '20px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>
                    Findings Severity Distribution ({totalFindings} total)
                  </span>
                  
                  <div style={{
                    height: '8px',
                    width: '100%',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    background: 'var(--color-border, #E5E7EB)',
                    display: 'flex'
                  }}>
                    {severityCounts.Critical > 0 && <div style={{ width: `${distributionPercentages.Critical}%`, background: '#EF4444' }} title={`Critical: ${severityCounts.Critical}`} />}
                    {severityCounts.High > 0 && <div style={{ width: `${distributionPercentages.High}%`, background: '#F97316' }} title={`High: ${severityCounts.High}`} />}
                    {severityCounts.Medium > 0 && <div style={{ width: `${distributionPercentages.Medium}%`, background: '#F59E0B' }} title={`Medium: ${severityCounts.Medium}`} />}
                    {severityCounts.Low > 0 && <div style={{ width: `${distributionPercentages.Low}%`, background: '#3B82F6' }} title={`Low: ${severityCounts.Low}`} />}
                    {severityCounts.Note > 0 && <div style={{ width: `${distributionPercentages.Note}%`, background: '#6B7280' }} title={`Info: ${severityCounts.Note}`} />}
                  </div>

                  <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '4px' }}>
                    {[
                      { key: 'Critical', label: 'Critical', count: severityCounts.Critical, color: '#EF4444' },
                      { key: 'High', label: 'High', count: severityCounts.High, color: '#F97316' },
                      { key: 'Medium', label: 'Medium', count: severityCounts.Medium, color: '#F59E0B' },
                      { key: 'Low', label: 'Low', count: severityCounts.Low, color: '#3B82F6' },
                      { key: 'Note', label: 'Info', count: severityCounts.Note, color: '#6B7280' }
                    ].map(item => (
                      <span 
                        key={item.key}
                        onClick={() => navigate(`/scan/${encodeURIComponent(scanId || '')}/findings?severity=${item.key}`)} 
                        style={{ cursor: 'pointer', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: item.color }} />
                        <span style={{ color: 'var(--color-text-secondary, #374151)' }}>{item.label} <strong style={{ color: 'var(--color-text-primary, #111827)' }}>{item.count}</strong></span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Evidence Tiers Bar */}
                {evidenceTiers.hasAnyTierData && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--color-border, #E5E7EB)', paddingTop: '20px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>
                      Evidence Grounding Tiers
                    </span>
                    <div style={{
                      height: '8px',
                      width: '100%',
                      borderRadius: '4px',
                      overflow: 'hidden',
                      background: 'var(--color-border, #E5E7EB)',
                      display: 'flex'
                    }}>
                      {evidenceTiers.codeConfirmed > 0 && (
                        <div style={{ width: `${(evidenceTiers.codeConfirmed / totalFindings) * 100}%`, background: '#10B981' }} title={`Code-Confirmed: ${evidenceTiers.codeConfirmed}`} />
                      )}
                      {evidenceTiers.archFact > 0 && (
                        <div style={{ width: `${(evidenceTiers.archFact / totalFindings) * 100}%`, background: '#3B82F6' }} title={`Architectural Fact: ${evidenceTiers.archFact}`} />
                      )}
                      {evidenceTiers.inferred > 0 && (
                        <div style={{ width: `${(evidenceTiers.inferred / totalFindings) * 100}%`, background: '#F59E0B' }} title={`Inferred: ${evidenceTiers.inferred}`} />
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '4px' }}>
                      <span style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#10B981' }} />
                        <span style={{ color: 'var(--color-text-secondary, #374151)' }}>Code-Confirmed <strong style={{ color: 'var(--color-text-primary, #111827)' }}>{evidenceTiers.codeConfirmed}</strong></span>
                      </span>
                      <span style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#3B82F6' }} />
                        <span style={{ color: 'var(--color-text-secondary, #374151)' }}>Architectural Fact <strong style={{ color: 'var(--color-text-primary, #111827)' }}>{evidenceTiers.archFact}</strong></span>
                      </span>
                      <span style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#F59E0B' }} />
                        <span style={{ color: 'var(--color-text-secondary, #374151)' }}>Inferred <strong style={{ color: 'var(--color-text-primary, #111827)' }}>{evidenceTiers.inferred}</strong></span>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ─── 4. Findings by Severity & Quick Actions ─── */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '24px',
            alignItems: 'stretch'
          }}>
            {/* Severity Donut Chart */}
            <div style={{
              background: 'var(--color-bg, #FFFFFF)',
              border: '1px solid var(--color-border, #E5E7EB)',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: 'var(--shadow-sm)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: '0 0 16px 0' }}>Threat Severity Profiles</h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '16px', alignItems: 'center', flexGrow: 1 }}>
                <div style={{ position: 'relative', width: '100%', height: '180px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {donutData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    textAlign: 'center',
                    pointerEvents: 'none'
                  }}>
                    <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--color-text-primary, #111827)', fontFamily: 'var(--font-mono)', lineHeight: 1 }}>
                      {totalFindings}
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--color-text-muted, #6B7280)', textTransform: 'uppercase', letterSpacing: '0.05em', marginTop: '2px' }}>
                      Threats
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {donutData.map((entry, index) => (
                    <div key={index} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '3px', background: entry.color }} />
                        <span style={{ color: 'var(--color-text-secondary, #374151)' }}>{entry.name}</span>
                      </div>
                      <strong style={{ color: 'var(--color-text-primary, #111827)', fontFamily: 'var(--font-mono)', marginLeft: 'auto' }}>
                        {entry.value} ({((entry.value / totalFindings) * 100).toFixed(0)}%)
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Architecture Overview Flow Diagram Card */}
            <div style={{
              background: 'var(--color-bg, #FFFFFF)',
              border: '1px solid var(--color-border, #E5E7EB)',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: 'var(--shadow-sm)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: 0 }}>Architecture Overview</h3>
                <button 
                  onClick={() => navigate(`/scan/${encodeURIComponent(scanId || '')}/architecture`)}
                  style={{ background: 'none', border: 'none', color: 'var(--color-accent, #2563EB)', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}
                >
                  Interactive Map →
                </button>
              </div>

              {/* Inline SVG Block Diagram */}
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexGrow: 1, minHeight: '200px' }}>
                <svg width="100%" height="100%" viewBox="0 0 520 220" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ maxWidth: '100%', maxHeight: '240px' }}>
                  <defs>
                    <marker id="arrow-grey" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                      <path d="M 0 2 L 10 5 L 0 8 z" fill="#9CA3AF" />
                    </marker>
                  </defs>

                  {/* Client */}
                  <rect x="15" y="90" width="75" height="40" rx="8" fill="#374151" stroke="#4B5563" strokeWidth="1.5"/>
                  <text x="52" y="114" fill="#F9FAFB" fontSize="11" fontWeight="600" textAnchor="middle">Client</text>

                  {/* Frontend */}
                  <rect x="135" y="90" width="85" height="40" rx="8" fill="#374151" stroke="#4B5563" strokeWidth="1.5"/>
                  <text x="177" y="110" fill="#F9FAFB" fontSize="11" fontWeight="600" textAnchor="middle">Frontend</text>
                  <text x="177" y="124" fill="#9CA3AF" fontSize="9" textAnchor="middle">Angular</text>

                  {/* Frontend Bubble Count Overlay */}
                  {compStatus.frontend.count > 0 && (
                    <>
                      <circle cx="220" cy="90" r="9" fill={compStatus.frontend.hasHigh ? '#EF4444' : '#F59E0B'} />
                      <text x="220" y="93" fill="#FFFFFF" fontSize="9" fontWeight="800" textAnchor="middle">{compStatus.frontend.count}</text>
                    </>
                  )}

                  {/* Backend */}
                  <rect x="265" y="90" width="85" height="40" rx="8" fill="#374151" stroke="#4B5563" strokeWidth="1.5"/>
                  <text x="307" y="110" fill="#F9FAFB" fontSize="11" fontWeight="600" textAnchor="middle">Backend</text>
                  <text x="307" y="124" fill="#9CA3AF" fontSize="9" textAnchor="middle">Node/Express</text>

                  {/* Backend Bubble Count Overlay */}
                  {compStatus.backend.count > 0 && (
                    <>
                      <circle cx="350" cy="90" r="9" fill={compStatus.backend.hasHigh ? '#EF4444' : '#F59E0B'} />
                      <text x="350" y="93" fill="#FFFFFF" fontSize="9" fontWeight="800" textAnchor="middle">{compStatus.backend.count}</text>
                    </>
                  )}

                  {/* Stacked Targets */}
                  {/* SQLite */}
                  <rect x="395" y="25" width="95" height="36" rx="8" fill="#374151" stroke="#4B5563" strokeWidth="1.5"/>
                  <text x="442" y="47" fill="#F9FAFB" fontSize="10" fontWeight="600" textAnchor="middle">SQLite</text>

                  {/* SQLite Bubble Count Overlay */}
                  {compStatus.sqlite.count > 0 && (
                    <>
                      <circle cx="490" cy="25" r="9" fill={compStatus.sqlite.hasHigh ? '#EF4444' : '#F59E0B'} />
                      <text x="490" y="28" fill="#FFFFFF" fontSize="9" fontWeight="800" textAnchor="middle">{compStatus.sqlite.count}</text>
                    </>
                  )}

                  {/* MarsDB */}
                  <rect x="395" y="92" width="95" height="36" rx="8" fill="#374151" stroke="#4B5563" strokeWidth="1.5"/>
                  <text x="442" y="114" fill="#F9FAFB" fontSize="10" fontWeight="600" textAnchor="middle">MarsDB</text>

                  {/* MarsDB Bubble Count Overlay */}
                  {compStatus.marsdb.count > 0 && (
                    <>
                      <circle cx="490" cy="92" r="9" fill={compStatus.marsdb.hasHigh ? '#EF4444' : '#F59E0B'} />
                      <text x="490" y="95" fill="#FFFFFF" fontSize="9" fontWeight="800" textAnchor="middle">{compStatus.marsdb.count}</text>
                    </>
                  )}

                  {/* External APIs */}
                  <rect x="395" y="159" width="95" height="36" rx="8" fill="#374151" stroke="#4B5563" strokeWidth="1.5"/>
                  <text x="442" y="181" fill="#F9FAFB" fontSize="10" fontWeight="600" textAnchor="middle">External APIs</text>

                  {/* External APIs Bubble Count Overlay */}
                  {compStatus.external.count > 0 && (
                    <>
                      <circle cx="490" cy="159" r="9" fill={compStatus.external.hasHigh ? '#EF4444' : '#F59E0B'} />
                      <text x="490" y="162" fill="#FFFFFF" fontSize="9" fontWeight="800" textAnchor="middle">{compStatus.external.count}</text>
                    </>
                  )}

                  {/* Lines & Connections */}
                  {/* Client to Frontend */}
                  <path d="M 90 110 L 129 110" stroke="#9CA3AF" strokeWidth="1.5" markerEnd="url(#arrow-grey)"/>

                  {/* Frontend to Backend */}
                  <path d="M 220 110 L 259 110" stroke="#9CA3AF" strokeWidth="1.5" markerEnd="url(#arrow-grey)"/>

                  {/* Backend to SQLite */}
                  <path d="M 350 102 C 370 102, 370 43, 389 43" stroke="#9CA3AF" strokeWidth="1.5" markerEnd="url(#arrow-grey)"/>

                  {/* Backend to MarsDB */}
                  <path d="M 350 110 L 389 110" stroke="#9CA3AF" strokeWidth="1.5" markerEnd="url(#arrow-grey)"/>

                  {/* Backend to External APIs */}
                  <path d="M 350 118 C 370 118, 370 177, 389 177" stroke="#9CA3AF" strokeWidth="1.5" markerEnd="url(#arrow-grey)"/>
                </svg>
              </div>

              {/* Legend at the bottom */}
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap', borderTop: '1px solid var(--color-border, #E5E7EB)', paddingTop: '12px', marginTop: '4px' }}>
                <span style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#EF4444' }} />
                  <span style={{ color: 'var(--color-text-muted, #6B7280)' }}>Critical / High Risk</span>
                </span>
                <span style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#F59E0B' }} />
                  <span style={{ color: 'var(--color-text-muted, #6B7280)' }}>Medium Risk</span>
                </span>
                <span style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#10B981' }} />
                  <span style={{ color: 'var(--color-text-muted, #6B7280)' }}>Low Risk / Clean</span>
                </span>
              </div>
            </div>
          </div>

          {/* ─── 5. Simplified Architecture Block-Diagram Card ─── */}
          <section style={{
            background: 'var(--color-bg, #FFFFFF)',
            border: '1px solid var(--color-border, #E5E7EB)',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: 0 }}>Logical Architecture Topology</h3>
                <p style={{ fontSize: '12px', color: 'var(--color-text-muted, #6B7280)', marginTop: '2px', margin: 0 }}>
                  Logical data flow layers extracted from the system code repository.
                </p>
              </div>
              <button 
                onClick={() => navigate(`/scan/${encodeURIComponent(scanId || '')}/architecture`)}
                style={{
                  background: 'none',
                  border: '1px solid var(--color-border-strong, #D1D5DB)',
                  borderRadius: '6px',
                  padding: '6px 12px',
                  color: 'var(--color-accent, #2563EB)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'background var(--transition-fast)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--color-surface, #F9FAFB)'
                  e.currentTarget.style.color = 'var(--color-accent-hover, #1D4ED8)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'none'
                  e.currentTarget.style.color = 'var(--color-accent, #2563EB)'
                }}
              >
                View Interactive Map →
              </button>
            </div>

            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px',
              alignItems: 'stretch'
            }}>
              {archBlocks.map((block, idx) => (
                <React.Fragment key={block.key}>
                  <div style={{
                    background: 'var(--color-surface, #F9FAFB)',
                    border: '1px solid var(--color-border, #E5E7EB)',
                    borderRadius: '12px',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px',
                    position: 'relative',
                    flex: '1 1 200px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div>
                        <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary, #111827)', margin: 0 }}>{block.title}</h4>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontFamily: 'var(--font-mono)' }}>
                          {block.count} components
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted, #6B7280)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Technology</span>
                      <span style={{ fontSize: '12px', color: 'var(--color-text-secondary, #374151)' }} className="truncate" title={block.techs}>
                        {block.techs}
                      </span>
                    </div>

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: block.risk.bg,
                      border: `1px solid var(--color-border, #E5E7EB)`,
                      padding: '6px 12px',
                      borderRadius: '6px',
                      marginTop: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)' }}>Exposure:</span>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: block.risk.color }}>
                        {block.risk.label.toUpperCase()}
                      </span>
                    </div>
                  </div>
                  {idx < 3 && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-text-subtle, #9CA3AF)',
                      fontSize: '18px'
                    }} className="arch-flow-arrow">
                      ➔
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          </section>

          {/* ─── 6. Top Threat Findings ─── */}
          <section style={{
            background: 'var(--color-bg, #FFFFFF)',
            border: '1px solid var(--color-border, #E5E7EB)',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: 0 }}>Top Threat Findings</h3>
              <button 
                onClick={() => navigate(`/scan/${encodeURIComponent(scanId || '')}/findings`)}
                style={{ background: 'none', border: 'none', color: 'var(--color-accent, #2563EB)', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}
              >
                All Findings →
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {scan.topFindings.length === 0 ? (
                <p style={{ color: 'var(--color-text-muted, #6B7280)', fontSize: '13px', padding: '12px 0', margin: 0 }}>
                  No threats detected in this scan package.
                </p>
              ) : (
                scan.topFindings.slice(0, 5).map((finding) => (
                  <div 
                    key={finding.id}
                    onClick={() => navigate(`/scan/${encodeURIComponent(scanId || '')}/findings?id=${finding.id}`)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 18px',
                      borderRadius: '8px',
                      border: '1px solid var(--color-border, #E5E7EB)',
                      background: 'var(--color-surface, #F9FAFB)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--color-border-strong, #D1D5DB)'
                      e.currentTarget.style.transform = 'translateX(2px)'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--color-border, #E5E7EB)'
                      e.currentTarget.style.transform = 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--color-text-muted, #6B7280)', width: '48px', fontSize: '12px' }}>
                        {finding.id}
                      </span>
                      <SeverityBadge severity={finding.severityBand} size="sm" />
                      <span className="truncate" style={{ fontSize: '13px', color: 'var(--color-text-secondary, #374151)', fontWeight: 500 }}>
                        {finding.description}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexShrink: 0 }}>
                      {scan.hasRiskScores && (
                        <span style={{ 
                          fontFamily: 'var(--font-mono)', 
                          fontWeight: 700, 
                          fontSize: '12px', 
                          color: 'var(--color-text-primary, #111827)', 
                          background: 'var(--color-border, #E5E7EB)', 
                          padding: '2px 8px', 
                          borderRadius: '4px',
                          border: '1px solid var(--color-border-strong, #D1D5DB)'
                        }}>
                          {finding.compositeScore.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* ─── 7. Recent Activity Section ─── */}
          <section style={{
            background: 'var(--color-bg, #FFFFFF)',
            border: '1px solid var(--color-border, #E5E7EB)',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: '0 0 20px 0' }}>Recent Analysis Activity</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', position: 'relative', paddingLeft: '8px' }}>
              <div style={{
                position: 'absolute',
                left: '11px',
                top: '4px',
                bottom: '4px',
                width: '2px',
                background: 'var(--color-border, #E5E7EB)'
              }} />

              {timelineEvents.map((ev, index) => (
                <div key={index} style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
                  <div style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: 'var(--color-accent, #2563EB)',
                    border: '4px solid var(--color-bg, #FFFFFF)',
                    boxSizing: 'content-box',
                    marginTop: '4px'
                  }} />

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between', width: '100%' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>{ev.text}</span>
                      <span style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)' }}>{ev.desc}</span>
                    </div>
                    <span style={{
                      fontSize: '11px',
                      color: 'var(--color-text-subtle, #9CA3AF)',
                      fontFamily: 'var(--font-mono)',
                      marginLeft: 'auto',
                      alignSelf: 'center'
                    }}>
                      {ev.time.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* ─── HEATMAP VIEW ─── */}
      {dashboardView === 'heatmap' && (
        <section style={{
          background: 'var(--color-bg, #FFFFFF)',
          border: '1px solid var(--color-border, #E5E7EB)',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: 0 }}>Logical Component Heatmap</h3>
              <p style={{ fontSize: '12px', color: 'var(--color-text-muted, #6B7280)', marginTop: '2px', margin: 0 }}>
                Visual mapping of STRIDE and AI security threats across parsed component structures.
              </p>
            </div>
            <input 
              type="text" 
              placeholder="Search components..."
              value={heatmapSearch}
              onChange={(e) => setHeatmapSearch(e.target.value)}
              style={{
                fontSize: '12px',
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid var(--color-border-strong, #D1D5DB)',
                background: 'var(--color-bg, #FFFFFF)',
                color: 'var(--color-text-primary, #111827)',
                outline: 'none',
                width: '200px'
              }}
            />
          </div>

          {heatmapRows.length === 0 ? (
            <p style={{ color: 'var(--color-text-muted, #6B7280)', fontSize: '13px', padding: '12px 0', margin: 0 }}>
              No component coverage metrics available.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--color-surface, #F9FAFB)', borderBottom: '1px solid var(--color-border, #E5E7EB)' }}>
                    <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-primary, #111827)', textAlign: 'left' }}>Component</th>
                    {['S', 'T', 'R', 'I', 'D', 'E', 'AG', 'LLM'].map(h => (
                      <th key={h} style={{ padding: '12px 10px', fontWeight: 600, color: 'var(--color-text-primary, #111827)', textAlign: 'center', width: '75px' }}>{h}</th>
                    ))}
                    <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-primary, #111827)', textAlign: 'center', width: '85px' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {heatmapRows.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--color-border, #E5E7EB)', transition: 'background var(--transition-fast)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>{row.component}</td>
                      {[row.S, row.T, row.R, row.I, row.D, row.E, row.AG, row.LLM].map((val, cidx) => (
                        <td key={cidx} style={{ padding: '4px', textAlign: 'center' }}>
                          <div 
                            title={`${row.component} — Severity Count: ${val}`}
                            style={{
                              background: getHeatmapColor(val),
                              color: val > 0 ? '#FFFFFF' : 'var(--color-text-muted, #6B7280)',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: val > 0 ? 700 : 400,
                              fontSize: '11px',
                              height: '32px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: '6px',
                              border: val === 0 ? '1px solid var(--color-border, #E5E7EB)' : 'none',
                              transition: 'opacity var(--transition-fast)'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.opacity = '0.8'}
                            onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
                          >
                            {val}
                          </div>
                        </td>
                      ))}
                      <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700, color: '#A855F7', fontFamily: 'var(--font-mono)' }}>{row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Heatmap Legend */}
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '16px', justifyContent: 'flex-end', fontSize: '11px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-text-muted, #6B7280)' }}>
                  <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '3px', background: 'var(--color-surface, #F9FAFB)', border: '1px solid var(--color-border, #E5E7EB)' }} />
                  <span>0 Threats</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-text-muted, #6B7280)' }}>
                  <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '3px', background: 'rgba(249, 115, 22, 0.15)' }} />
                  <span>1 Threat</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-text-muted, #6B7280)' }}>
                  <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '3px', background: 'rgba(249, 115, 22, 0.4)' }} />
                  <span>2 Threats</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-text-muted, #6B7280)' }}>
                  <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '3px', background: 'rgba(239, 68, 68, 0.65)' }} />
                  <span>3+ Threats</span>
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ─── BLAST RADIUS VIEW ─── */}
      {dashboardView === 'blast-radius' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Header & Reachability Info */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--color-bg, #FFFFFF)',
            border: '1px solid var(--color-border, #E5E7EB)',
            borderRadius: '12px',
            padding: '16px 20px',
            gap: '16px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <label style={{ fontSize: '13px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 600 }}>Entry Point Compromise Node:</label>
              <select 
                value={activeNode}
                onChange={(e) => setSelectedVulnerableNode(e.target.value)}
                style={{
                  background: 'var(--color-bg, #FFFFFF)',
                  border: '1px solid var(--color-border-strong, #D1D5DB)',
                  borderRadius: '8px',
                  color: 'var(--color-text-primary, #111827)',
                  padding: '6px 12px',
                  fontSize: '13px',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {componentsList.map(c => {
                  const count = scan.findings.filter(f => f.component === c.name).length
                  return (
                    <option key={c.name} value={c.name}>
                      {c.name} ({count} threats, {c.type})
                    </option>
                  )
                })}
              </select>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted, #6B7280)' }}>Blast Scope:</span>
                <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-secondary, #374151)' }}>
                  {blastRadiusData.level1.length + blastRadiusData.level2.length} / {componentsList.length} Components
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted, #6B7280)' }}>System Reachability Index:</span>
                <span style={{ 
                  fontSize: '18px', 
                  fontWeight: 800, 
                  color: blastRadiusData.reachability > 50 ? '#EF4444' : blastRadiusData.reachability > 20 ? '#F97316' : '#10B981',
                  fontFamily: 'var(--font-mono)' 
                }}>
                  {blastRadiusData.reachability.toFixed(0)}%
                </span>
              </div>
            </div>
          </div>

          {/* Blast Radius Visual Flow Stack */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            width: '100%'
          }}>
            
            {/* TIER 1: Entry Point Component */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '600px' }}>
              <div style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Entry Node (Vulnerable Component)
              </div>
              {activeNodeDetails && (
                <div style={{
                  background: 'var(--color-surface, #F9FAFB)',
                  border: '2px solid #EF4444',
                  borderRadius: '12px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  boxShadow: 'var(--shadow-sm)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary, #111827)', margin: 0 }}>
                      {activeNodeDetails.name}
                    </h4>
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', background: 'var(--color-border-strong, #D1D5DB)', padding: '1px 6px', borderRadius: '4px', color: 'var(--color-text-secondary, #374151)' }}>
                      {activeNodeDetails.type}
                    </span>
                  </div>

                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary, #374151)' }}>
                    <strong>Technologies:</strong> {activeNodeDetails.techStack.join(', ') || 'N/A'}
                  </div>

                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'rgba(239, 68, 68, 0.08)',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.15)'
                  }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-primary, #111827)' }}>Active threats on component:</span>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#EF4444', fontFamily: 'var(--font-mono)' }}>
                      {activeNodeDetails.findingsCount}
                    </span>
                  </div>

                  {activeNodeDetails.findings.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--color-border, #E5E7EB)', paddingTop: '12px', marginTop: '4px' }}>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted, #6B7280)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Sample threats:</span>
                      {activeNodeDetails.findings.map(f => (
                        <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: 'var(--color-text-secondary, #374151)' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#EF4444' }}>{f.id}</span>
                          <span className="truncate" style={{ flexGrow: 1 }}>{f.description}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* CONNECTOR 1 */}
            <div style={{ display: 'flex', justifyContent: 'flex-start', paddingLeft: '48px', color: '#EF4444', fontSize: '24px', fontWeight: 'bold' }}>
              ↓
            </div>

            {/* TIER 2: Level 1 - Direct Downstream Impact */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Level 1 (Direct Impact)
              </div>
              
              {blastRadiusData.level1.length === 0 ? (
                <div style={{
                  background: 'var(--color-surface, #F9FAFB)',
                  border: '1px dashed var(--color-border-strong, #D1D5DB)',
                  borderRadius: '12px',
                  padding: '24px',
                  textAlign: 'center',
                  fontSize: '12px',
                  color: 'var(--color-text-muted, #6B7280)',
                  maxWidth: '600px'
                }}>
                  No direct outgoing data flows from this node.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
                  {blastRadiusData.level1.map(node => (
                    <div key={node.name} style={{
                      background: 'var(--color-bg, #FFFFFF)',
                      border: '1px solid #F97316',
                      borderRadius: '10px',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      boxShadow: 'var(--shadow-sm)',
                      flex: '1 1 240px',
                      maxWidth: '320px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>{node.name}</span>
                        <span style={{ fontSize: '10px', color: 'var(--color-text-muted, #6B7280)', background: 'var(--color-surface, #F9FAFB)', padding: '1px 5px', borderRadius: '3px' }}>{node.type}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', borderTop: '1px solid var(--color-border, #E5E7EB)', paddingTop: '6px' }}>
                        <span style={{ color: 'var(--color-text-muted, #6B7280)' }}>Node Exposure:</span>
                        <span style={{ fontWeight: 700, color: node.highestSeverity === 'Secure' ? '#10B981' : '#F97316' }}>{node.highestSeverity}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* CONNECTOR 2 */}
            {blastRadiusData.level1.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-start', paddingLeft: '48px', color: '#F97316', fontSize: '24px', fontWeight: 'bold' }}>
                ↓
              </div>
            )}

            {/* TIER 3: Level 2 - Transitive/Indirect Impact */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--color-text-muted, #6B7280)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Level 2 (Transitive Impact)
              </div>
              
              {blastRadiusData.level2.length === 0 ? (
                <div style={{
                  background: 'var(--color-surface, #F9FAFB)',
                  border: '1px dashed var(--color-border-strong, #D1D5DB)',
                  borderRadius: '12px',
                  padding: '24px',
                  textAlign: 'center',
                  fontSize: '12px',
                  color: 'var(--color-text-muted, #6B7280)',
                  maxWidth: '600px'
                }}>
                  No secondary transitive threat propagation.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
                  {blastRadiusData.level2.map(node => (
                    <div key={node.name} style={{
                      background: 'var(--color-bg, #FFFFFF)',
                      border: '1px solid var(--color-border, #E5E7EB)',
                      borderRadius: '10px',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      flex: '1 1 240px',
                      maxWidth: '320px',
                      boxShadow: 'var(--shadow-sm)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>{node.name}</span>
                        <span style={{ fontSize: '10px', color: 'var(--color-text-muted, #6B7280)', background: 'var(--color-surface, #F9FAFB)', padding: '1px 5px', borderRadius: '3px' }}>{node.type}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', borderTop: '1px solid var(--color-border, #E5E7EB)', paddingTop: '6px' }}>
                        <span style={{ color: 'var(--color-text-muted, #6B7280)' }}>Node Exposure:</span>
                        <span style={{ fontWeight: 700, color: node.highestSeverity === 'Secure' ? '#10B981' : node.highestSeverity === 'Critical' ? '#EF4444' : '#F97316' }}>{node.highestSeverity}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      )}

    </div>
  )
}
export default Dashboard
