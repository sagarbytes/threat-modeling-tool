import { contextBridge, ipcRenderer } from 'electron'

// Expose a typed, safe API to the renderer process via window.electronAPI
contextBridge.exposeInMainWorld('electronAPI', {
  // File System
  readFile: (filePath: string) => ipcRenderer.invoke('fs:readFile', filePath),
  readFileIfExists: (filePath: string) => ipcRenderer.invoke('fs:readFileIfExists', filePath),
  listDir: (dirPath: string) => ipcRenderer.invoke('fs:listDir', dirPath),
  fileExists: (filePath: string) => ipcRenderer.invoke('fs:exists', filePath),
  writeFile: (filePath: string, content: string) => ipcRenderer.invoke('fs:writeFile', filePath, content),
  openInFinder: (filePath: string) => ipcRenderer.invoke('fs:openInFinder', filePath),

  // Dialogs
  openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
  openFile: (filters: { name: string; extensions: string[] }[]) =>
    ipcRenderer.invoke('dialog:openFile', filters),
  openMultipleFiles: (filters: { name: string; extensions: string[] }[]) =>
    ipcRenderer.invoke('dialog:openMultipleFiles', filters),
  saveDirectory: (defaultPath: string) => ipcRenderer.invoke('dialog:saveDirectory', defaultPath),

  // History
  readHistory: () => ipcRenderer.invoke('history:read'),
  writeHistory: (history: unknown[]) => ipcRenderer.invoke('history:write', history),

  // Settings
  readSettings: () => ipcRenderer.invoke('settings:read'),
  writeSettings: (updates: Record<string, string>) => ipcRenderer.invoke('settings:write', updates),
  getTachiDir: () => ipcRenderer.invoke('settings:getTachiDir'),

  // Scan Runner
  startScan: (opts: {
    inputType: 'directory' | 'ard' | 'url'
    inputPath: string
    outputDir: string
    provider: string
    model: string
    apiKey?: string
  }) => ipcRenderer.invoke('scan:start', opts),
  cancelScan: () => ipcRenderer.invoke('scan:cancel'),
  onScanLog: (cb: (line: string) => void) => {
    const handler = (_: unknown, line: string) => cb(line)
    ipcRenderer.on('scan:log', handler)
    return () => ipcRenderer.removeListener('scan:log', handler)
  },
  onScanComplete: (cb: (result: { ok: boolean; error?: string }) => void) => {
    const handler = (_: unknown, result: { ok: boolean; error?: string }) => cb(result)
    ipcRenderer.once('scan:complete', handler)
    return () => ipcRenderer.removeListener('scan:complete', handler)
  },

  // App
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getDefaultOutputBase: () => ipcRenderer.invoke('app:getDefaultOutputBase'),

  // PDF Export
  exportPdf: (opts: { defaultFileName?: string }) =>
    ipcRenderer.invoke('pdf:export', opts),
})
