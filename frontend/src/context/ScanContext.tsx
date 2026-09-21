import React, { createContext, useContext, useReducer, useCallback } from 'react'
import type { ScanData } from '../types/scan'
import { loadScan } from '../services/artifactLoader'

// ─── State ───────────────────────────────────────────────────────────────────

interface ScanState {
  status: 'idle' | 'loading' | 'loaded' | 'error'
  scan: ScanData | null
  error: string | null
}

type ScanAction =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_SUCCESS'; payload: ScanData }
  | { type: 'LOAD_ERROR'; payload: string }
  | { type: 'CLEAR' }

function scanReducer(state: ScanState, action: ScanAction): ScanState {
  switch (action.type) {
    case 'LOAD_START': return { status: 'loading', scan: null, error: null }
    case 'LOAD_SUCCESS': return { status: 'loaded', scan: action.payload, error: null }
    case 'LOAD_ERROR': return { status: 'error', scan: null, error: action.payload }
    case 'CLEAR': return { status: 'idle', scan: null, error: null }
    default: return state
  }
}

// ─── Context ─────────────────────────────────────────────────────────────────

interface ScanContextValue {
  state: ScanState
  loadScanFromDir: (outputDir: string) => Promise<ScanData | null>
  clearScan: () => void
}

const ScanContext = createContext<ScanContextValue | null>(null)

export function ScanProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(scanReducer, {
    status: 'idle',
    scan: null,
    error: null,
  })

  const loadScanFromDir = useCallback(async (outputDir: string): Promise<ScanData | null> => {
    console.log('[ScanContext] loadScanFromDir called with:', outputDir)
    dispatch({ type: 'LOAD_START' })
    try {
      const data = await loadScan(outputDir)
      console.log('[ScanContext] loadScan succeeded. Dispatching LOAD_SUCCESS. findings count:', data.findings.length)
      dispatch({ type: 'LOAD_SUCCESS', payload: data })
      return data
    } catch (e: any) {
      console.error('[ScanContext] loadScan error caught:', e)
      dispatch({ type: 'LOAD_ERROR', payload: e.message ?? 'Failed to load scan' })
      return null
    }
  }, [])

  const clearScan = useCallback(() => {
    console.log('[ScanContext] clearScan dispatched')
    dispatch({ type: 'CLEAR' })
  }, [])

  return (
    <ScanContext.Provider value={{ state, loadScanFromDir, clearScan }}>
      {children}
    </ScanContext.Provider>
  )
}

export function useScan(): ScanContextValue {
  const ctx = useContext(ScanContext)
  if (!ctx) throw new Error('useScan must be used inside ScanProvider')
  return ctx
}
