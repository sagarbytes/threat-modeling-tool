import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import { spawn, ChildProcess } from 'child_process'
import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'

// ─── Dev / Prod URL ──────────────────────────────────────────────────────────
const DEV_URL = 'http://localhost:5173'
const PROD_HTML = path.join(__dirname, '../dist/index.html')
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

// ─── History file path ───────────────────────────────────────────────────────
const HISTORY_PATH = path.join(app.getPath('userData'), 'sentrix-history.json')

// ─── Settings file path (mirrors tachi/.env) ─────────────────────────────────
// We detect tachi dir relative to the app location
function getTachiDir(): string {
  // When packaged: app is in /path/to/ThreatModeling.app/Contents/MacOS
  // tachi lives at ../../Resources/tachi (or similar)
  // When in development: frontend/ is sibling of tachi/
  if (isDev) {
    return path.resolve(__dirname, '../../tachi')
  }
  return path.join(process.resourcesPath, 'tachi')
}

function getEnvPath(): string {
  return path.join(getTachiDir(), '.env')
}

function getTachiRunPath(): string {
  return path.join(getTachiDir(), 'scripts', 'tachi_run.py')
}

// ─── Window ──────────────────────────────────────────────────────────────────
let mainWindow: BrowserWindow | null = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    },
    show: false,
    icon: path.join(__dirname, '../public/icon.png')
  })

  if (isDev) {
    mainWindow.loadURL(DEV_URL)
    // mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(PROD_HTML)
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => { mainWindow = null })
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// ─── IPC: File System ─────────────────────────────────────────────────────────

ipcMain.handle('fs:readFile', async (_, filePath: string) => {
  try {
    return { ok: true, content: fs.readFileSync(filePath, 'utf-8') }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('fs:readFileIfExists', async (_, filePath: string) => {
  try {
    if (!fs.existsSync(filePath)) return { ok: true, content: null }
    return { ok: true, content: fs.readFileSync(filePath, 'utf-8') }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('fs:listDir', async (_, dirPath: string) => {
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    return {
      ok: true,
      entries: entries.map(e => ({
        name: e.name,
        isDir: e.isDirectory(),
        path: path.join(dirPath, e.name)
      }))
    }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('fs:exists', async (_, filePath: string) => {
  return fs.existsSync(filePath)
})

ipcMain.handle('fs:writeFile', async (_, filePath: string, content: string) => {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, content, 'utf-8')
    return { ok: true }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('fs:openInFinder', async (_, filePath: string) => {
  shell.showItemInFolder(filePath)
})

// ─── IPC: Dialogs ────────────────────────────────────────────────────────────

ipcMain.handle('dialog:openDirectory', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory', 'createDirectory']
  })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('dialog:openFile', async (_, filters: Electron.FileFilter[]) => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile'],
    filters
  })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('dialog:openMultipleFiles', async (_, filters: Electron.FileFilter[]) => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile', 'multiSelections'],
    filters
  })
  return result.canceled ? null : result.filePaths
})

ipcMain.handle('dialog:saveDirectory', async (_, defaultPath: string) => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory', 'createDirectory'],
    defaultPath
  })
  return result.canceled ? null : result.filePaths[0]
})

// ─── IPC: History ────────────────────────────────────────────────────────────

ipcMain.handle('history:read', async () => {
  try {
    if (!fs.existsSync(HISTORY_PATH)) return { ok: true, history: [] }
    const raw = fs.readFileSync(HISTORY_PATH, 'utf-8')
    return { ok: true, history: JSON.parse(raw) }
  } catch {
    return { ok: true, history: [] }
  }
})

ipcMain.handle('history:write', async (_, history: unknown[]) => {
  try {
    fs.mkdirSync(path.dirname(HISTORY_PATH), { recursive: true })
    fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf-8')
    return { ok: true }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})

// ─── IPC: Settings (.env read/write) ─────────────────────────────────────────

ipcMain.handle('settings:read', async () => {
  const envPath = getEnvPath()
  const settings: Record<string, string> = {}
  try {
    if (!fs.existsSync(envPath)) return { ok: true, settings }
    const lines = fs.readFileSync(envPath, 'utf-8').split('\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const idx = trimmed.indexOf('=')
      if (idx === -1) continue
      const key = trimmed.substring(0, idx).trim()
      const val = trimmed.substring(idx + 1).trim().replace(/^['"]|['"]$/g, '')
      settings[key] = val
    }
    return { ok: true, settings }
  } catch (e: any) {
    return { ok: false, error: e.message, settings }
  }
})

ipcMain.handle('settings:write', async (_, updates: Record<string, string>) => {
  const envPath = getEnvPath()
  try {
    let existing: string[] = []
    if (fs.existsSync(envPath)) {
      existing = fs.readFileSync(envPath, 'utf-8').split('\n')
    }

    // For each key in updates, replace or append
    const updatedKeys = new Set<string>()
    const newLines = existing.map(line => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) return line
      const idx = trimmed.indexOf('=')
      if (idx === -1) return line
      const key = trimmed.substring(0, idx).trim()
      if (key in updates) {
        updatedKeys.add(key)
        return `${key}=${updates[key]}`
      }
      return line
    })

    // Append any new keys that weren't already in the file
    for (const [key, val] of Object.entries(updates)) {
      if (!updatedKeys.has(key)) {
        newLines.push(`${key}=${val}`)
      }
    }

    fs.writeFileSync(envPath, newLines.join('\n'), 'utf-8')
    return { ok: true }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('settings:getTachiDir', async () => {
  return getTachiDir()
})

// ─── IPC: Scan Runner ────────────────────────────────────────────────────────

let activeProcess: ChildProcess | null = null

ipcMain.handle('scan:start', async (event, opts: {
  inputType: 'directory' | 'ard' | 'url'
  inputPath: string
  outputDir: string
  provider: string
  model: string
  apiKey?: string
}) => {
  if (activeProcess) {
    activeProcess.kill()
    activeProcess = null
  }

  const tachiRun = getTachiRunPath()
  const python = process.platform === 'win32' ? 'python' : 'python3'

  const args = [
    tachiRun,
    '--non-interactive',
    '--input-type', opts.inputType,
    '--input-path', opts.inputPath,
    '--output-dir', opts.outputDir,
    '--provider', opts.provider,
    '--model', opts.model,
  ]
  if (opts.apiKey) {
    args.push('--api-key', opts.apiKey)
  }

  return new Promise<{ ok: boolean; error?: string }>((resolve) => {
    try {
      activeProcess = spawn(python, args, {
        cwd: path.dirname(tachiRun),
        env: { ...process.env }
      })

      activeProcess.stdout?.on('data', (data: Buffer) => {
        const lines = data.toString().split('\n').filter(l => l.trim())
        for (const line of lines) {
          mainWindow?.webContents.send('scan:log', line)
        }
      })

      activeProcess.stderr?.on('data', (data: Buffer) => {
        const lines = data.toString().split('\n').filter(l => l.trim())
        for (const line of lines) {
          mainWindow?.webContents.send('scan:log', `[stderr] ${line}`)
        }
      })

      activeProcess.on('close', (code) => {
        activeProcess = null
        if (code === 0) {
          mainWindow?.webContents.send('scan:complete', { ok: true })
          resolve({ ok: true })
        } else {
          mainWindow?.webContents.send('scan:complete', { ok: false, error: `Process exited with code ${code}` })
          resolve({ ok: false, error: `Process exited with code ${code}` })
        }
      })

      activeProcess.on('error', (err) => {
        activeProcess = null
        mainWindow?.webContents.send('scan:complete', { ok: false, error: err.message })
        resolve({ ok: false, error: err.message })
      })
    } catch (e: any) {
      resolve({ ok: false, error: e.message })
    }
  })
})

ipcMain.handle('scan:cancel', async () => {
  if (activeProcess) {
    activeProcess.kill()
    activeProcess = null
  }
  return { ok: true }
})

// ─── IPC: App info ───────────────────────────────────────────────────────────

ipcMain.handle('app:getVersion', () => app.getVersion())
ipcMain.handle('app:getDefaultOutputBase', () => path.join(os.homedir(), 'threat-modeling-scans'))

// ─── IPC: PDF Export ─────────────────────────────────────────────────────────

ipcMain.handle('pdf:export', async (_, opts: { defaultFileName?: string; htmlContent?: string }) => {
  if (!mainWindow) return { ok: false, error: 'No window' }

  // 1. Ask the user where to save
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export PDF',
    defaultPath: path.join(os.homedir(), opts.defaultFileName ?? 'combined-report.pdf'),
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    buttonLabel: 'Export PDF',
  })
  if (canceled || !filePath) return { ok: false, canceled: true }

  try {
    // 2. Use Electron's printToPDF on the main window's webContents
    const pdfData = await mainWindow.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,  // include dark backgrounds / coloured badges
      landscape: false,
    })
    fs.writeFileSync(filePath, pdfData)
    // 3. Reveal the saved file in Finder / Explorer
    shell.showItemInFolder(filePath)
    return { ok: true, filePath }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
})
