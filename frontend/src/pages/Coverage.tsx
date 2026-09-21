import React, { useMemo, useState } from 'react'
import { useScan } from '@/context/ScanContext'

export function Coverage() {
  const { state: scanState } = useScan()
  const scan = scanState.scan

  const [inventorySearch, setInventorySearch] = useState('')

  const matrix = useMemo(() => {
    if (!scan) return []
    return scan.meta.componentCoverage || []
  }, [scan])

  const inventory = useMemo(() => {
    if (!scan) return []
    return scan.promotedInventory || []
  }, [scan])

  const filteredInventory = useMemo(() => {
    if (!inventory) return []
    return inventory.filter(item => {
      const q = inventorySearch.toLowerCase()
      return (
        item.component.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.strideCategory.toLowerCase().includes(q) ||
        item.line.toLowerCase().includes(q)
      )
    })
  }, [inventory, inventorySearch])

  if (!scan) return null

  // Compute total sums across all categories for the matrix footer
  const totals = useMemo(() => {
    const accum = { S: 0, T: 0, R: 0, I: 0, D: 0, E: 0, AG: 0, LLM: 0, grand: 0 }
    matrix.forEach(row => {
      accum.S += row.S
      accum.T += row.T
      accum.R += row.R
      accum.I += row.I
      accum.D += row.D
      accum.E += row.E
      accum.AG += row.AG
      accum.LLM += row.LLM
      accum.grand += row.total
    })
    return accum
  }, [matrix])

  return (
    <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px', overflowY: 'auto', height: '100%' }}>
      
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>Coverage & Verification</h2>
        <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
          Visual mapping of identified threat dimensions mapped to component boundaries and static analysis code evidence.
        </p>
      </div>

      {/* ─── Coverage Matrix Table ─── */}
      <section style={{ border: '1px solid var(--color-border)', borderRadius: '12px', overflow: 'hidden', background: 'var(--color-bg)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 600 }}>Component Coverage Matrix</h3>
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Threat categories identified per system logical component.</span>
        </div>
        
        {matrix.length === 0 ? (
          <p style={{ padding: '20px', color: 'var(--color-text-muted)', fontSize: '13px' }}>
            Coverage matrix data is not available for this threat model run.
          </p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Component</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>S</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>T</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>R</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>I</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>D</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>E</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>AG</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>LLM</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((row, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 600 }}>{row.component}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.S > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.S}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.T > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.T}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.R > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.R}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.I > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.I}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.D > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.D}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.E > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.E}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.AG > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.AG}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: row.LLM > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{row.LLM}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700 }}>{row.total}</td>
                </tr>
              ))}
              {/* Footer totals */}
              <tr style={{ background: 'var(--color-surface)', fontWeight: 700 }}>
                <td style={{ padding: '12px 16px' }}>Total Sums</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.S}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.T}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.R}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.I}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.D}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.E}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.AG}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>{totals.LLM}</td>
                <td style={{ padding: '12px 16px', textAlign: 'center', color: 'var(--color-accent)' }}>{totals.grand}</td>
              </tr>
            </tbody>
          </table>
        )}
      </section>

      {/* ─── Promoted Findings Inventory Section ─── */}
      <section style={{ border: '1px solid var(--color-border)', borderRadius: '12px', overflow: 'hidden', background: 'var(--color-bg)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '15px', fontWeight: 600 }}>Promoted Findings Inventory</h3>
            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Security analysis details parsed from codebase source-code findings.</span>
          </div>
          <input 
            type="text" 
            placeholder="Filter inventory..."
            value={inventorySearch}
            onChange={(e) => setInventorySearch(e.target.value)}
            style={{
              fontSize: '12px',
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--color-border-strong)',
              outline: 'none',
              width: '100%',
              maxWidth: '240px'
            }}
          />
        </div>

        {inventory.length === 0 ? (
          <p style={{ padding: '20px', color: 'var(--color-text-muted)', fontSize: '13px' }}>
            No Promoted Findings Inventory entries were parsed for this model.
          </p>
        ) : (
          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 10 }}>
                  <th style={{ width: '80px', padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Index</th>
                  <th style={{ width: '160px', padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Code Citation</th>
                  <th style={{ width: '150px', padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Category Mapping</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'left' }}>Static Threat Description</th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}>
                      [{item.findingNumber}/{item.totalFindings}]
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                      <span className="monospace" style={{ fontSize: '12px', background: 'var(--color-surface)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--color-border)' }}>
                        {item.component}:{item.line}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--color-accent)' }}>
                      {item.strideCategory}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--color-text-secondary)', lineHeight: 1.4 }}>
                      {item.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

    </div>
  )
}
export default Coverage
