import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import type { ScanHistoryEntry } from '../types/scan'

interface RecentScansContextValue {
  history: ScanHistoryEntry[]
  addOrUpdateEntry: (entry: ScanHistoryEntry) => void
  removeEntry: (id: string) => void
  getLastOutputDir: () => string | null
}

const RecentScansContext = createContext<RecentScansContextValue | null>(null)

export function RecentScansProvider({ children }: { children: React.ReactNode }) {
  const [history, setHistory] = useState<ScanHistoryEntry[]>([])

  // Load history on mount
  useEffect(() => {
    window.electronAPI.readHistory().then(result => {
      if (result.ok && Array.isArray(result.history)) {
        setHistory(result.history as ScanHistoryEntry[])
      }
    })
  }, [])

  const persist = useCallback((entries: ScanHistoryEntry[]) => {
    setHistory(entries)
    window.electronAPI.writeHistory(entries)
  }, [])

  const addOrUpdateEntry = useCallback((entry: ScanHistoryEntry) => {
    setHistory(prev => {
      const existing = prev.findIndex(e => e.outputDir === entry.outputDir)
      let next: ScanHistoryEntry[]
      if (existing >= 0) {
        next = [...prev]
        next[existing] = { ...next[existing], ...entry, lastOpenedAt: new Date().toISOString() }
      } else {
        next = [{ ...entry, lastOpenedAt: new Date().toISOString() }, ...prev]
      }
      // Keep max 50 entries
      next = next.slice(0, 50)
      window.electronAPI.writeHistory(next)
      return next
    })
  }, [])

  const removeEntry = useCallback((id: string) => {
    setHistory(prev => {
      const next = prev.filter(e => e.id !== id)
      window.electronAPI.writeHistory(next)
      return next
    })
  }, [])

  const getLastOutputDir = useCallback((): string | null => {
    if (history.length === 0) return null
    const sorted = [...history].sort(
      (a, b) => new Date(b.lastOpenedAt).getTime() - new Date(a.lastOpenedAt).getTime()
    )
    return sorted[0]?.outputDir ?? null
  }, [history])

  return (
    <RecentScansContext.Provider value={{ history, addOrUpdateEntry, removeEntry, getLastOutputDir }}>
      {children}
    </RecentScansContext.Provider>
  )
}

export function useRecentScans(): RecentScansContextValue {
  const ctx = useContext(RecentScansContext)
  if (!ctx) throw new Error('useRecentScans must be used inside RecentScansProvider')
  return ctx
}
