import React, { useEffect, useRef } from 'react'
import './Drawer.css'

interface DrawerProps {
  open: boolean
  onClose: () => void
  title?: string
  width?: number
  children: React.ReactNode
}

export function Drawer({ open, onClose, title, width = 480, children }: DrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null)

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  // Trap focus
  useEffect(() => {
    if (open) drawerRef.current?.focus()
  }, [open])

  return (
    <>
      {/* Overlay */}
      <div
        className={`drawer-overlay ${open ? 'drawer-overlay--visible' : ''}`}
        onClick={onClose}
        aria-hidden
      />

      {/* Drawer panel */}
      <div
        ref={drawerRef}
        className={`drawer ${open ? 'drawer--open' : ''}`}
        style={{ width }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        {title && (
          <div className="drawer__header">
            <span className="drawer__title">{title}</span>
            <button className="drawer__close" onClick={onClose} aria-label="Close">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M12 4L4 12M4 4l8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
        )}
        <div className="drawer__body">
          {children}
        </div>
      </div>
    </>
  )
}
