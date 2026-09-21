import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { ScanProvider } from '@/context/ScanContext'
import { RecentScansProvider } from '@/context/RecentScansContext'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ScanProvider>
      <RecentScansProvider>
        <App />
      </RecentScansProvider>
    </ScanProvider>
  </React.StrictMode>
)
