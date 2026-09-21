import React, { useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useScan } from '@/context/ScanContext'
import { useRecentScans } from '@/context/RecentScansContext'
import './AppShell.css'

interface AppShellProps {
  children: React.ReactNode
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

export function AppShell({ children }: AppShellProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { state: scanState, clearScan } = useScan()
  const { history, getLastOutputDir } = useRecentScans()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  const activeScan = scanState.scan
  // encodedScanId is used for URL routes, while activeScan.id is the raw decoded value
  const encodedScanId = activeScan ? encodeURIComponent(activeScan.id) : null

  // Determine page title
  const getPageTitle = () => {
    if (location.pathname.startsWith('/new-scan')) return 'New Security Scan'
    if (location.pathname.startsWith('/scans') || location.pathname === '/') return 'Security Analysis Hub'
    if (location.pathname.startsWith('/settings')) return 'Application Settings'
    if (activeScan) return activeScan.meta.classification ? `Classification: ${activeScan.meta.classification.toUpperCase()}` : 'Threat Modeling Tool'
    return 'Threat Modeling Tool'
  }

  const handleScanChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextPath = e.target.value
    if (nextPath === '__none') {
      clearScan()
      navigate('/scans')
    } else {
      navigate(`/scan/${encodeURIComponent(nextPath)}/dashboard`)
    }
  }

  const handleScanLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, targetView: string) => {
    if (!encodedScanId) {
      e.preventDefault()
      const lastDir = getLastOutputDir()
      if (lastDir) {
        navigate(`/scan/${encodeURIComponent(lastDir)}/${targetView}`)
      } else {
        navigate('/scans')
      }
    }
  }

  const getActiveScanSelectValue = () => {
    if (!activeScan) return '__none'
    // If it's a custom import, activeScan.id matches h.outputDir exactly in history (both are decoded custom: JSON strings)
    if (activeScan.id.startsWith('custom:')) {
      return activeScan.id
    }
    return activeScan.outputDir
  }

  return (
    <div className={`app-container ${sidebarCollapsed ? 'app-container--sidebar-collapsed' : ''}`}>
      {/* ─── Sidebar ─── */}
      <aside className="sidebar">
        <div className="sidebar__brand">
          <span className="sidebar__logo-text">Threat Modeling</span>
        </div>

        {/* Scan Specific Menu - Always rendered to ensure navigation is fully functional */}
        <nav className="sidebar__nav">
          <span className="sidebar__section-title">Current Scan</span>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/dashboard` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'dashboard')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Dashboard</span>
          </NavLink>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/findings` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'findings')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Findings</span>
            {activeScan && (
              <span className="sidebar__badge">{activeScan.findings.length}</span>
            )}
          </NavLink>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/risk-scores` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'risk-scores')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Risk Scores</span>
          </NavLink>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/architecture` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'architecture')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Architecture</span>
          </NavLink>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/attack-trees` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'attack-trees')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Attack Trees</span>
            {activeScan && Object.keys(activeScan.attackTrees).length > 0 && (
              <span className="sidebar__badge">{Object.keys(activeScan.attackTrees).length}</span>
            )}
          </NavLink>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/coverage` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'coverage')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Coverage Matrix</span>
          </NavLink>
          <NavLink 
            to={encodedScanId ? `/scan/${encodedScanId}/reports` : '#'} 
            onClick={(e) => handleScanLinkClick(e, 'reports')}
            className={({ isActive }) => `sidebar__link ${!encodedScanId ? 'sidebar__link--disabled' : ''} ${isActive && encodedScanId ? 'sidebar__link--active' : ''}`}
          >
            <span className="sidebar__link-text">Reports</span>
          </NavLink>
        </nav>

        {/* Global Menu */}
        <nav className="sidebar__nav sidebar__nav--global">
          <span className="sidebar__section-title">Operations</span>
          <NavLink to="/scans" className={({ isActive }) => `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`}>
            <span className="sidebar__link-text">Recent Scans</span>
          </NavLink>
          <NavLink to="/new-scan" className={({ isActive }) => `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`}>
            <span className="sidebar__link-text">New Scan</span>
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`}>
            <span className="sidebar__link-text">Settings</span>
          </NavLink>
        </nav>

        <div className="sidebar__footer">
          <button 
            className="sidebar__collapse-btn" 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {sidebarCollapsed ? "→" : "← Collapse"}
          </button>
        </div>
      </aside>

      {/* ─── Main View ─── */}
      <div className="app-main">
        {/* Topbar */}
        <header className="topbar">
          <div className="topbar__left">
            <h1 className="topbar__title">{getPageTitle()}</h1>
          </div>

          <div className="topbar__right">
            {history.length > 0 && (
              <div className="topbar__switcher">
                <span className="topbar__switcher-label">Active Scan:</span>
                <select 
                  className="topbar__select"
                  value={getActiveScanSelectValue()}
                  onChange={handleScanChange}
                >
                  <option value="__none">— Select Scan —</option>
                  {history.map((h) => (
                    <option key={h.id} value={h.outputDir}>
                      {h.repoName} ({formatScanDate(h.scanDate)})
                    </option>
                  ))}
                </select>
              </div>
            )}
            
            {activeScan && (
              <div className="topbar__meta">
                <span className="topbar__meta-item">
                  <strong>Score:</strong> <span className={`topbar__score-badge ${activeScan.overallScore >= 7.0 ? 'topbar__score-badge--high' : 'topbar__score-badge--medium'}`}>{activeScan.overallScore.toFixed(1)}</span>
                </span>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="app-content">
          {children}
        </main>
      </div>
    </div>
  )
}
export default AppShell
