import React, { useState, useMemo, useEffect } from 'react'
import { useScan } from '@/context/ScanContext'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { SeverityBadge } from '../components/ui/Badge'
import { ArchGraph } from '../components/features/ArchGraph'
import type { Component } from '../types/architecture'

export function Architecture() {
  const { state: scanState } = useScan()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const scan = scanState.scan

  const [selectedCompName, setSelectedCompName] = useState<string | null>(null)
  const [hoveredNode, setHoveredNode] = useState<string | null>(null)

  // Sync selection from query parameters
  useEffect(() => {
    const compParam = searchParams.get('component')
    if (compParam) {
      setSelectedCompName(compParam)
    } else {
      setSelectedCompName(null)
    }
  }, [searchParams])

  // Determine if active selection is a Logical Layer rather than a component
  const isLayerSelected = useMemo(() => {
    if (!scan || !selectedCompName) return false
    return scan.ard.components.some(c => c.logicalLayer === selectedCompName)
  }, [scan, selectedCompName])

  // Resolve active component
  const selectedComponent = useMemo((): Component | null => {
    if (!scan || !selectedCompName || isLayerSelected) return null
    return scan.ard.components.find(c => c.name === selectedCompName) || null
  }, [scan, selectedCompName, isLayerSelected])

  // Aggregate layer metrics if a layer is selected
  const layerComponents = useMemo(() => {
    if (!scan || !isLayerSelected) return []
    return scan.ard.components.filter(c => c.logicalLayer === selectedCompName)
  }, [scan, selectedCompName, isLayerSelected])

  const layerTechStack = useMemo(() => {
    const techs = new Set<string>()
    layerComponents.forEach(c => c.techStack.forEach(t => techs.add(t)))
    return Array.from(techs).filter(Boolean)
  }, [layerComponents])

  const layerEndpoints = useMemo(() => {
    return layerComponents.flatMap(c => c.endpoints.map(e => ({ ...e, componentName: c.name })))
  }, [layerComponents])

  const layerFindings = useMemo(() => {
    return layerComponents.flatMap(c => scan?.findingsByComponent?.[c.name] || [])
  }, [layerComponents, scan])

  const layerTrustZones = useMemo(() => {
    const zones = new Set<string>()
    layerComponents.forEach(c => {
      if (c.trustZone) zones.add(c.trustZone)
    })
    return Array.from(zones)
  }, [layerComponents])

  // Calculate severity distribution for selected layer
  const severityDistribution = useMemo(() => {
    const dist: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, note: 0 }
    layerFindings.forEach(f => {
      const band = f.severityBand.toLowerCase()
      if (band in dist) {
        dist[band]++
      }
    })
    return dist
  }, [layerFindings])

  // Extract adjacent incoming and outgoing communication paths for components
  const { incomingFlows, outgoingFlows } = useMemo(() => {
    if (!scan || !selectedComponent) return { incomingFlows: [], outgoingFlows: [] }
    const incoming = scan.ard.dataFlows.filter(f => f.target === selectedComponent.name)
    const outgoing = scan.ard.dataFlows.filter(f => f.source === selectedComponent.name)
    return { incomingFlows: incoming, outgoingFlows: outgoing }
  }, [scan, selectedComponent])

  if (!scan) return null

  const handleSelectComponent = (name: string | null) => {
    setSelectedCompName(name)
    const nextParams = new URLSearchParams(searchParams)
    if (name) {
      nextParams.set('component', name)
    } else {
      nextParams.delete('component')
    }
    setSearchParams(nextParams)
  }

  // Filter findings for selected component
  const componentFindings = selectedComponent
    ? scan.findingsByComponent[selectedComponent.name] || []
    : []

  // Construct hierarchy breadcrumbs for easy traversal
  const breadcrumbs = useMemo(() => {
    const crumbs: { label: string; value: string | null }[] = [
      { label: 'Architecture', value: null }
    ]
    if (!selectedCompName) return crumbs

    if (isLayerSelected) {
      crumbs.push({ label: selectedCompName, value: selectedCompName })
    } else {
      const comp = scan.ard.components.find(c => c.name === selectedCompName)
      const layerName = comp?.logicalLayer || 'Other'
      crumbs.push({ label: layerName, value: layerName })
      crumbs.push({ label: selectedCompName, value: selectedCompName })
    }
    return crumbs
  }, [selectedCompName, isLayerSelected, scan])

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden' }}>

      {/* Left Pane — Topology Visual Canvas */}
      <div style={{
        flexGrow: 1,
        height: '100%',
        borderRight: '1px solid var(--color-border)',
        overflow: 'hidden',
        background: '#f9fafb',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Graph Toolbar */}
        <div style={{
          padding: '12px 24px',
          borderBottom: '1px solid #e5e7eb',
          background: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#111827' }}>System Architecture Map</h3>
            <span style={{ fontSize: '11px', color: '#6b7280' }}>Detailed high-level system architecture overview. Click components to explore their technology stacks and security details.</span>
          </div>
          {selectedCompName && (
            <Button size="sm" onClick={() => handleSelectComponent(null)}>
              Clear Selection
            </Button>
          )}
        </div>

        {/* Diagram Area */}
        <div style={{
          flexGrow: 1,
          position: 'relative',
          overflow: 'auto',
          background: '#ffffff',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '24px'
        }}>
          <svg
            width="100%"
            height="100%"
            viewBox="0 0 1000 550"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ maxWidth: '1000px', maxHeight: '550px', userSelect: 'none' }}
          >
            <defs>
              <marker id="arrow-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#3B82F6" />
              </marker>
              <marker id="arrow-dark" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 2 L 10 5 L 0 8 z" fill="#6B7280" />
              </marker>
              <filter id="shadow" x="-5%" y="-5%" width="110%" height="110%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.1" />
              </filter>
            </defs>

            {/* Trust Boundary: External User Access Zone */}
            <rect x="25" y="60" width="375" height="460" rx="12" fill="none" stroke="#D1D5DB" strokeWidth="2" strokeDasharray="6 4" />
            <text x="40" y="85" fill="#6B7280" fontSize="11" fontWeight="700" letterSpacing="0.08em">EXTERNAL USER ACCESS ZONE</text>

            {/* Trust Boundary: Internal Service VPC Zone */}
            <rect x="420" y="60" width="555" height="460" rx="12" fill="none" stroke="#D1D5DB" strokeWidth="2" strokeDasharray="6 4" />
            <text x="435" y="85" fill="#6B7280" fontSize="11" fontWeight="700" letterSpacing="0.08em">INTERNAL SERVICE VPC ZONE</text>

            {/* Flows / Connections */}
            {/* User to Frontend */}
            <path d="M 170 230 L 235 230" stroke="#3B82F6" strokeWidth="2.5" markerEnd="url(#arrow-blue)" />
            <text x="202" y="222" fill="#3B82F6" fontSize="10" fontWeight="700" textAnchor="middle">HTTP/S</text>

            {/* Frontend to juice-shop */}
            <path d="M 380 215 C 410 215, 410 140, 444 140" stroke="#3B82F6" strokeWidth="2.5" markerEnd="url(#arrow-blue)" />
            <text x="415" y="165" fill="#3B82F6" fontSize="9" fontWeight="700" textAnchor="middle">REST API</text>

            {/* Frontend to routes */}
            <path d="M 380 230 L 444 230" stroke="#3B82F6" strokeWidth="2.5" markerEnd="url(#arrow-blue)" />

            {/* juice-shop to SQLite */}
            <path d="M 630 140 C 680 140, 680 180, 744 180" stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-dark)" />
            <text x="685" y="152" fill="#6B7280" fontSize="9" fontWeight="600" textAnchor="middle">Sequelize</text>

            {/* juice-shop to MarsDB */}
            <path d="M 630 140 C 680 140, 680 320, 744 320" stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-dark)" />
            <text x="685" y="245" fill="#6B7280" fontSize="9" fontWeight="600" textAnchor="middle">NoSQL</text>

            {/* routes to SQLite */}
            <path d="M 630 230 C 680 230, 680 190, 744 190" stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-dark)" />

            {/* routes to MarsDB */}
            <path d="M 630 230 C 680 230, 680 330, 744 330" stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-dark)" />

            {/* data to SQLite */}
            <path d="M 630 320 C 680 320, 680 200, 744 200" stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-dark)" />

            {/* data to MarsDB */}
            <path d="M 630 320 C 680 320, 680 340, 744 340" stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-dark)" />

            {/* ftp to juice-shop */}
            <path d="M 500 395 L 500 176" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" markerEnd="url(#arrow-dark)" />
            {/* uploads to juice-shop */}
            <path d="M 580 395 L 580 176" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" markerEnd="url(#arrow-dark)" />

            {/* Helper mapping for nodes */}
            {[
              { id: 'Client', label: 'User Client', type: 'User Browser', tech: 'Chrome/Firefox', x: 45, y: 200, w: 125, h: 60 },
              { id: 'Frontend', label: 'Frontend', type: 'Frontend App', tech: 'Angular', x: 250, y: 200, w: 130, h: 60 },
              { id: 'juice-shop', label: 'juice-shop', type: 'Core Server App', tech: 'Node.js/Express', x: 450, y: 110, w: 180, h: 66 },
              { id: 'routes', label: 'routes', type: 'API Router', tech: 'Express Router', x: 450, y: 200, w: 180, h: 60 },
              { id: 'data', label: 'data', type: 'Data Seeder', tech: 'Sequelize Seeder', x: 450, y: 290, w: 180, h: 60 },
              
              // Auxiliary Sub-nodes
              { id: 'ftp', label: 'ftp', type: 'File Server', tech: 'Local FTP', x: 450, y: 395, w: 85, h: 45 },
              { id: 'uploads', label: 'uploads', type: 'File Uploads', tech: 'Filesystem', x: 545, y: 395, w: 85, h: 45 },
              { id: 'models', label: 'models', type: 'DB Schemas', tech: 'Sequelize Models', x: 450, y: 455, w: 85, h: 45 },
              { id: 'rsn', label: 'rsn', type: 'Lock State', tech: 'Node Helper', x: 545, y: 455, w: 85, h: 45 },

              // Datastores
              { id: 'SQLite Database', label: 'SQLite Database', type: 'Relational DB', tech: 'Sequelize SQL', x: 750, y: 150, w: 190, h: 66 },
              { id: 'MarsDB NoSQL Database', label: 'MarsDB Database', type: 'NoSQL DB', tech: 'MarsDB Client', x: 750, y: 290, w: 190, h: 66 }
            ].map(node => {
              const isSelected = selectedCompName === node.id
              const isHovered = hoveredNode === node.id
              const strokeColor = isSelected ? 'var(--color-accent, #3B82F6)' : isHovered ? 'var(--color-accent-hover, #2563EB)' : '#4B5563'
              const strokeWidth = isSelected ? 3 : isHovered ? 2 : 1.5
              
              // Dynamic finding info
              const findings = scan.findingsByComponent[node.id] || []
              const findingsCount = findings.length
              const hasHigh = findings.some(f => f.severityBand === 'Critical' || f.severityBand === 'High')
              const badgeColor = findingsCount === 0 ? '#10B981' : hasHigh ? '#EF4444' : '#F59E0B'

              return (
                <g
                  key={node.id}
                  onClick={() => handleSelectComponent(node.id)}
                  onMouseEnter={() => setHoveredNode(node.id)}
                  onMouseLeave={() => setHoveredNode(null)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* Card Background */}
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx="8"
                    fill="#374151"
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    filter="url(#shadow)"
                    style={{ transition: 'stroke 0.15s, stroke-width 0.15s' }}
                  />

                  {/* Title & Detail Texts */}
                  <text x={node.x + 12} y={node.y + 20} fill="#FFFFFF" fontSize="11" fontWeight="700">{node.label}</text>
                  <text x={node.x + 12} y={node.y + 36} fill="#9CA3AF" fontSize="9">{node.type}</text>
                  {node.h > 50 && (
                    <text x={node.x + 12} y={node.y + 48} fill="#D1D5DB" fontSize="8" fontFamily="var(--font-mono)">{node.tech}</text>
                  )}

                  {/* Findings count badge overlay */}
                  {findingsCount > 0 && (
                    <g>
                      <circle cx={node.x + node.w} cy={node.y} r="9" fill={badgeColor} />
                      <text x={node.x + node.w} y={node.y + 3} fill="#FFFFFF" fontSize="9" fontWeight="800" textAnchor="middle">{findingsCount}</text>
                    </g>
                  )}
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      {/* Right Pane — Explorer Sidebar Details */}
      <div style={{
        width: '380px',
        height: '100%',
        overflowY: 'auto',
        background: '#ffffff',
        borderLeft: '1px solid #e5e7eb',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0
      }}>
        {selectedCompName ? (
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

            {/* Breadcrumbs Navigation */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              fontWeight: 600,
              color: '#6b7280',
              marginBottom: '4px',
              flexWrap: 'wrap'
            }}>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span style={{ color: '#d1d5db' }}>/</span>}
                  <span
                    onClick={() => handleSelectComponent(crumb.value)}
                    style={{
                      cursor: crumb.value !== selectedCompName ? 'pointer' : 'default',
                      textDecoration: crumb.value !== selectedCompName ? 'underline' : 'none',
                      color: crumb.value === selectedCompName ? '#111827' : '#3b82f6'
                    }}
                  >
                    {crumb.label}
                  </span>
                </React.Fragment>
              ))}
            </div>

            {/* ─── LAYER SUMMARY VIEW ─── */}
            {isLayerSelected && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <span style={{ fontSize: '9px', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Logical Layer Section
                  </span>
                  <h3 style={{ fontSize: '20px', fontWeight: 600, color: '#111827', marginTop: '4px' }}>
                    {selectedCompName}
                  </h3>
                </div>

                {/* Contained components list */}
                <div>
                  <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    Contained Components ({layerComponents.length})
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {layerComponents.map(c => (
                      <div
                        key={c.name}
                        onClick={() => handleSelectComponent(c.name)}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e5e7eb',
                          borderRadius: '6px',
                          padding: '10px 12px',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          boxShadow: '0 1px 2px 0 rgba(0,0,0,0.02)',
                          transition: 'border-color 0.15s, box-shadow 0.15s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = '#d1d5db'
                          e.currentTarget.style.boxShadow = '0 2px 4px 0 rgba(0,0,0,0.04)'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = '#e5e7eb'
                          e.currentTarget.style.boxShadow = '0 1px 2px 0 rgba(0,0,0,0.02)'
                        }}
                      >
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>{c.name}</span>
                        <span style={{ fontSize: '11px', color: '#6b7280' }}>{c.type.replace('_', ' ')}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Aggregated tech stack */}
                {layerTechStack.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Aggregated Technologies
                    </h4>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {layerTechStack.map(tech => (
                        <span
                          key={tech}
                          style={{
                            background: '#f9fafb',
                            border: '1px solid #d1d5db',
                            fontSize: '11px',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            color: '#374151'
                          }}
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Cross-boundary Zones */}
                {layerTrustZones.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Security Trust Zones
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#4b5563' }}>
                      {layerTrustZones.map(zone => (
                        <div key={zone} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>🛡️</span>
                          <span>{zone}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Severity Breakdown Grid */}
                {layerFindings.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Severity Distribution
                    </h4>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {Object.entries(severityDistribution).map(([sev, count]) => {
                        if (count === 0) return null
                        return (
                          <div
                            key={sev}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontWeight: 600,
                              textTransform: 'capitalize',
                              background: sev === 'critical' ? '#fee2e2' : sev === 'high' ? '#ffedd5' : sev === 'medium' ? '#fef9c3' : sev === 'low' ? '#eff6ff' : '#f3f4f6',
                              color: sev === 'critical' ? '#991b1b' : sev === 'high' ? '#c2410c' : sev === 'medium' ? '#854d0e' : sev === 'low' ? '#1d4ed8' : '#374151',
                              border: `1px solid ${sev === 'critical' ? '#fca5a5' : sev === 'high' ? '#fdba74' : sev === 'medium' ? '#fde047' : sev === 'low' ? '#bfdbfe' : '#e5e7eb'}`
                            }}
                          >
                            <span>{sev}</span>
                            <span style={{ fontWeight: 700 }}>{count}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Total Findings summary */}
                {layerFindings.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Security Findings ({layerFindings.length})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {layerFindings.slice(0, 5).map(f => (
                        <div
                          key={f.id}
                          onClick={() => navigate(`/scan/${encodeURIComponent(scan.id)}/findings?id=${f.id}`)}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e5e7eb',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            boxShadow: '0 1px 2px 0 rgba(0,0,0,0.02)',
                            transition: 'border-color 0.15s'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.borderColor = '#d1d5db'}
                          onMouseLeave={(e) => e.currentTarget.style.borderColor = '#e5e7eb'}
                        >
                          <span style={{ fontSize: '12px', fontWeight: 600, fontFamily: 'var(--font-mono)', color: '#374151' }}>{f.id}</span>
                          <SeverityBadge severity={f.severityBand} size="sm" />
                        </div>
                      ))}
                      {layerFindings.length > 5 && (
                        <span style={{ fontSize: '11px', color: '#6b7280', textAlign: 'center', marginTop: '4px' }}>
                          And {layerFindings.length - 5} more findings.
                        </span>
                      )}
                    </div>
                  </div>
                )}

              </div>
            )}

            {/* ─── CLIENT DETAILS VIEW ─── */}
            {selectedCompName === 'Client' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <span style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: '#6b7280',
                    background: '#f3f4f6',
                    border: '1px solid #e5e7eb',
                    padding: '2px 8px',
                    borderRadius: '4px'
                  }}>
                    User Access
                  </span>
                  <h3 style={{ fontSize: '20px', fontWeight: 600, color: '#111827', marginTop: '8px' }}>
                    User Client (Browser)
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '12px', color: '#4b5563' }}>
                    <span>🛡️</span>
                    <span>Zone: <strong>External User Access Zone</strong></span>
                  </div>
                </div>

                <div>
                  <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    System Connections
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '10px', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Outgoing (Requests Out)
                      </div>
                      <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px', fontSize: '12px' }}>
                        <span style={{ color: '#6b7280' }}>To: </span>
                        <span style={{ fontWeight: 600, color: '#3b82f6' }}>Frontend</span>
                        <div style={{ marginTop: '2px', fontSize: '11px', color: '#4b5563' }}>
                          <strong>Protocol:</strong> <code>HTTP/HTTPS</code>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    Technology Stack
                  </h4>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {['HTML5', 'Javascript', 'Web Browser'].map((tech) => (
                      <span
                        key={tech}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #d1d5db',
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          color: '#374151'
                        }}
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ─── COMPONENT DETAILS VIEW ─── */}
            {selectedComponent && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <span style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: '#6b7280',
                    background: '#f3f4f6',
                    border: '1px solid #e5e7eb',
                    padding: '2px 8px',
                    borderRadius: '4px'
                  }}>
                    {selectedComponent.type.replace('_', ' ')}
                  </span>
                  <h3 style={{ fontSize: '20px', fontWeight: 600, color: '#111827', marginTop: '8px' }}>
                    {selectedComponent.name}
                  </h3>

                  {selectedComponent.trustZone && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '12px', color: '#4b5563' }}>
                      <span>🛡️</span>
                      <span>Zone: <strong>{selectedComponent.trustZone}</strong></span>
                    </div>
                  )}
                </div>

                {/* Active risks stats */}
                {componentFindings.length > 0 && (
                  <div style={{
                    background: '#fee2e2',
                    border: '1px solid #fca5a5',
                    borderRadius: '8px',
                    padding: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div style={{ fontSize: '13px', color: '#991b1b', fontWeight: 600 }}>
                      ⚠️ {componentFindings.length} active risk findings
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate(`/scan/${encodeURIComponent(scan.id)}/findings?component=${encodeURIComponent(selectedComponent.name)}`)}
                    >
                      View Risks
                    </Button>
                  </div>
                )}

                {/* System Connections flows */}
                <div>
                  <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    System Connections
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {incomingFlows.length > 0 && (
                      <div>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: '4px' }}>
                          Incoming (Requests In)
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {incomingFlows.map((flow, idx) => (
                            <div
                              key={idx}
                              style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px', fontSize: '12px' }}
                            >
                              <span style={{ color: '#6b7280' }}>From: </span>
                              <span
                                onClick={() => handleSelectComponent(flow.source)}
                                style={{ fontWeight: 600, color: '#3b82f6', cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                {flow.source}
                              </span>
                              <div style={{ marginTop: '2px', fontSize: '11px', color: '#4b5563' }}>
                                <strong>Protocol:</strong> <code>{flow.protocol}</code>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {outgoingFlows.length > 0 && (
                      <div style={{ marginTop: incomingFlows.length > 0 ? '8px' : '0px' }}>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: '4px' }}>
                          Outgoing (Requests Out)
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {outgoingFlows.map((flow, idx) => (
                            <div
                              key={idx}
                              style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px', fontSize: '12px' }}
                            >
                              <span style={{ color: '#6b7280' }}>To: </span>
                              <span
                                onClick={() => handleSelectComponent(flow.target)}
                                style={{ fontWeight: 600, color: '#3b82f6', cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                {flow.target}
                              </span>
                              <div style={{ marginTop: '2px', fontSize: '11px', color: '#4b5563' }}>
                                <strong>Protocol:</strong> <code>{flow.protocol}</code>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {incomingFlows.length === 0 && outgoingFlows.length === 0 && (
                      <div style={{ fontSize: '12px', color: '#9ca3af', fontStyle: 'italic' }}>
                        No communication flows defined for this component.
                      </div>
                    )}
                  </div>
                </div>

                {/* Tech stack */}
                {selectedComponent.techStack.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Technology Stack
                    </h4>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {selectedComponent.techStack.map((tech) => (
                        <span
                          key={tech}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #d1d5db',
                            fontSize: '11px',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            color: '#374151'
                          }}
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Internal Modules */}
                {selectedComponent.internalModules.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Internal Modules
                    </h4>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {selectedComponent.internalModules.map((mod) => (
                        <span
                          key={mod}
                          style={{
                            background: '#f9fafb',
                            border: '1px solid #e5e7eb',
                            fontSize: '11px',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            color: '#4b5563',
                            fontFamily: 'var(--font-mono)'
                          }}
                        >
                          {mod}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Exposed Endpoints (text representation only, no file jumps) */}
                {selectedComponent.endpoints.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Exposed API Endpoints ({selectedComponent.endpoints.length})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {selectedComponent.endpoints.slice(0, 10).map((ep, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: '#f9fafb',
                            border: '1px solid #e5e7eb',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            fontSize: '12px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                            <span style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 600,
                              color: ep.method === 'GET' ? '#3b82f6' : '#991b1b'
                            }}>
                              {ep.method}
                            </span>
                            <span style={{
                              fontSize: '10px',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              background: ep.authRequired ? '#eff6ff' : '#fee2e2',
                              color: ep.authRequired ? '#1d4ed8' : '#991b1b',
                              fontWeight: 600
                            }}>
                              {ep.authRequired ? 'Auth Required' : 'No Auth'}
                            </span>
                          </div>
                          <div className="monospace" style={{ wordBreak: 'break-all', fontSize: '11px', color: '#111827' }}>
                            {ep.path}
                          </div>
                          <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '6px' }}>
                            Source Location: <span style={{ fontFamily: 'var(--font-mono)' }}>{ep.file}</span>
                          </div>
                        </div>
                      ))}
                      {selectedComponent.endpoints.length > 10 && (
                        <span style={{ fontSize: '11px', color: '#6b7280', textAlign: 'center', marginTop: '4px' }}>
                          And {selectedComponent.endpoints.length - 10} more endpoints.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Capabilities */}
                {selectedComponent.capabilities.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Architectural Capabilities
                    </h4>
                    <ul style={{ paddingLeft: '16px', fontSize: '13px', color: '#4b5563', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {selectedComponent.capabilities.map((cap, idx) => (
                        <li key={idx}>{cap}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Architecture Notes */}
                {selectedComponent.notes.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                      Architecture Notes
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {selectedComponent.notes.map((note, idx) => (
                        <div
                          key={idx}
                          style={{ background: '#f9fafb', borderLeft: '3px solid #6b7280', padding: '6px 10px', fontSize: '12px', color: '#4b5563' }}
                        >
                          {note}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>
        ) : (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: '#9ca3af',
            padding: '24px',
            textAlign: 'center',
            gap: '12px'
          }}>
            <div style={{ fontSize: '24px' }}>🏛️</div>
            <span style={{ fontSize: '13px' }}>Click a layer section or component node in the map to display structural summaries, technologies, and vulnerability details.</span>
          </div>
        )}
      </div>

    </div>
  )
}
export default Architecture
