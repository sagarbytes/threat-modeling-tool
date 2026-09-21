import React, { useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { useRecentScans } from '@/context/RecentScansContext'
import { AppShell } from './layouts/AppShell'
import { ScanLayout } from './layouts/ScanLayout'

// Pages
import { Dashboard } from './pages/Dashboard'
import { Findings } from './pages/Findings'
import { Architecture } from './pages/Architecture'
import { AttackTrees } from './pages/AttackTrees'
import { Reports } from './pages/Reports'
import { NewScan } from './pages/NewScan'
import { RecentScans } from './pages/RecentScans'
import { Settings } from './pages/Settings'
import { RiskScores } from './pages/RiskScores'
import { Coverage } from './pages/Coverage'

// Styles
import './styles/global.css'

function InitialRedirect() {
  const { history, getLastOutputDir } = useRecentScans()
  const navigate = useNavigate()

  useEffect(() => {
    const lastDir = getLastOutputDir()
    if (lastDir) {
      navigate(`/scan/${encodeURIComponent(lastDir)}/dashboard`)
    } else {
      navigate('/scans')
    }
  }, [getLastOutputDir, navigate])

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw' }}>
      <div className="spinner" style={{ width: '24px', height: '24px' }} />
    </div>
  )
}

export function App() {
  return (
    <HashRouter>
      <AppShell>
        <Routes>
          {/* Home redirect */}
          <Route path="/" element={<InitialRedirect />} />
          
          {/* Global Operations */}
          <Route path="/scans" element={<RecentScans />} />
          <Route path="/new-scan" element={<NewScan />} />
          <Route path="/settings" element={<Settings />} />

          {/* Scan Context Routes */}
          <Route path="/scan/:scanId" element={<ScanLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="findings" element={<Findings />} />
            <Route path="risk-scores" element={<RiskScores />} />
            <Route path="architecture" element={<Architecture />} />
            <Route path="attack-trees" element={<AttackTrees />} />
            <Route path="coverage" element={<Coverage />} />
            <Route path="reports" element={<Reports />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/scans" replace />} />
        </Routes>
      </AppShell>
    </HashRouter>
  )
}
export default App
