import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ScanProgressLog } from '../components/features/ScanProgressLog'
import { Button } from '../components/ui/Button'
import { useScan } from '@/context/ScanContext'

export function NewScan() {
  const navigate = useNavigate()
  const { loadScanFromDir } = useScan()

  // Form Fields State
  const [inputType, setInputType] = useState<'directory' | 'ard' | 'url'>('directory')
  const [inputPath, setInputPath] = useState('')
  const [outputDir, setOutputDir] = useState('')
  const [provider, setProvider] = useState('anthropic')
  const [model, setModel] = useState('claude-sonnet-4-6')
  const [apiKey, setApiKey] = useState('')

  // Settings status
  const [hasStoredKey, setHasStoredKey] = useState(false)
  const [defaultOutputBase, setDefaultOutputBase] = useState('')

  // Scan execution state
  const [isScanning, setIsScanning] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [scanError, setScanError] = useState<string | null>(null)
  const [showConfirmModal, setShowConfirmModal] = useState(false)

  // Load defaults
  useEffect(() => {
    window.electronAPI.getDefaultOutputBase().then(base => {
      setDefaultOutputBase(base)
      setOutputDir(`${base}/scan-${new Date().toISOString().replace(/[:.]/g, '-')}`)
    })

    window.electronAPI.readSettings().then(res => {
      if (res.ok && res.settings) {
        if (res.settings.PROVIDER) setProvider(res.settings.PROVIDER)
        if (res.settings.MODEL) setModel(res.settings.MODEL)
        
        // Check if there is an API key configured for the default provider
        const keyName = getApiKeyName(res.settings.PROVIDER || 'anthropic')
        if (res.settings[keyName] || res.settings.LLM_API_KEY) {
          setHasStoredKey(true)
        }
      }
    })
  }, [])

  // Auto update model / key status when provider changes
  useEffect(() => {
    window.electronAPI.readSettings().then(res => {
      if (res.ok && res.settings) {
        const keyName = getApiKeyName(provider)
        if (res.settings[keyName] || res.settings.LLM_API_KEY) {
          setHasStoredKey(true)
          setApiKey('') // clear override if key is stored
        } else {
          setHasStoredKey(false)
        }

        // Update model to provider defaults if needed
        const defaultModels: Record<string, string> = {
          'anthropic': 'claude-sonnet-4-6',
          'openai': 'gpt-4o',
          'gemini': 'gemini-1.5-pro',
          'openrouter': 'anthropic/claude-sonnet-5'
        }
        if (defaultModels[provider]) {
          setModel(defaultModels[provider])
        }
      }
    })
  }, [provider])

  const getApiKeyName = (p: string) => {
    switch (p) {
      case 'anthropic': return 'ANTHROPIC_API_KEY'
      case 'openai': return 'OPENAI_API_KEY'
      case 'gemini': return 'GEMINI_API_KEY'
      case 'openrouter': return 'OPENROUTER_API_KEY'
      default: return 'LLM_API_KEY'
    }
  }

  const handleInputPathChange = (val: string) => {
    setInputPath(val)
    if (inputType === 'url' && val.trim()) {
      const parts = val.trim().replace(/\.git$/i, '').split('/')
      const repoName = parts[parts.length - 1] || 'repo'
      if (repoName) {
        setOutputDir(`${defaultOutputBase}/${repoName}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
      }
    }
  }

  // Browse file dialog triggers
  const handleSelectInput = async () => {
    if (inputType === 'directory') {
      const dir = await window.electronAPI.openDirectory()
      if (dir) {
        setInputPath(dir)
        // Auto derive output folder name based on repository name
        const repoName = dir.split(/[/\\]/).pop() || 'scan'
        setOutputDir(`${defaultOutputBase}/${repoName}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
      }
    } else if (inputType === 'ard') {
      const file = await window.electronAPI.openFile([
        { name: 'Architecture Reference Documents', extensions: ['md', 'txt'] }
      ])
      if (file) {
        setInputPath(file)
        const fileName = file.split(/[/\\]/).pop()?.split('.').shift() || 'scan'
        setOutputDir(`${defaultOutputBase}/${fileName}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
      }
    }
  }

  const handleSelectOutput = async () => {
    const dir = await window.electronAPI.saveDirectory(outputDir)
    if (dir) setOutputDir(dir)
  }

  const handleRunScan = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputPath || !outputDir) return
    setShowConfirmModal(true)
  }

  const startScanSubprocess = async () => {
    setShowConfirmModal(false)
    setIsScanning(true)
    setScanError(null)
    setLogs([])

    // Save key to settings if typed!
    if (apiKey) {
      const keyName = getApiKeyName(provider)
      await window.electronAPI.writeSettings({
        [keyName]: apiKey
      })
    }

    // Bind log listeners
    const removeLogListener = window.electronAPI.onScanLog((line) => {
      setLogs(prev => [...prev, line])
    })

    const removeCompleteListener = window.electronAPI.onScanComplete(async (result) => {
      removeLogListener()
      removeCompleteListener()
      setIsScanning(false)

      if (result.ok) {
        // Auto load results
        const loaded = await loadScanFromDir(outputDir)
        if (loaded) {
          navigate(`/scan/${encodeURIComponent(outputDir)}/dashboard`)
        } else {
          setScanError('Threat scan succeeded but output artifacts could not be parsed.')
        }
      } else {
        setScanError(result.error || 'Scan process encountered an error.')
      }
    })

    const runResult = await window.electronAPI.startScan({
      inputType,
      inputPath,
      outputDir,
      provider,
      model,
      apiKey: apiKey || undefined
    })

    if (!runResult.ok) {
      removeLogListener()
      removeCompleteListener()
      setIsScanning(false)
      setScanError(runResult.error || 'Failed to start subprocess execution.')
    }
  }

  const handleCancelScan = async () => {
    await window.electronAPI.cancelScan()
    setIsScanning(false)
  }

  return (
    <div style={{ padding: '32px', maxWidth: '800px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>Create Threat Modeling Scan</h2>
        <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
          Discover components and score STRIDE threats on your local architecture or remote Git repositories.
        </p>
      </div>

      {!isScanning ? (
        <form onSubmit={handleRunScan} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Input Type */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>Source Input Type</span>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="inputType" 
                  checked={inputType === 'directory'} 
                  onChange={() => { setInputType('directory'); setInputPath('') }} 
                />
                Local Repository Directory
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="inputType" 
                  checked={inputType === 'ard'} 
                  onChange={() => { setInputType('ard'); setInputPath('') }} 
                />
                Existing ARD configuration (architecture.md)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="inputType" 
                  checked={inputType === 'url'} 
                  onChange={() => { setInputType('url'); setInputPath('') }} 
                />
                Git Repository URL
              </label>
            </div>
          </div>

          {/* Input Path */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              {inputType === 'directory' ? 'Select Repository Folder' : inputType === 'ard' ? 'Select Architecture Reference File' : 'Enter Git Repository URL'}
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input 
                type="text" 
                placeholder={
                  inputType === 'directory' 
                    ? '/path/to/local/codebase' 
                    : inputType === 'ard' 
                    ? '/path/to/architecture.md' 
                    : 'https://github.com/username/repository.git'
                }
                value={inputPath}
                onChange={(e) => handleInputPathChange(e.target.value)}
                required
                style={{
                  flexGrow: 1,
                  fontSize: '13px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border-strong)',
                  outline: 'none'
                }}
              />
              {inputType !== 'url' && (
                <Button type="button" onClick={handleSelectInput}>
                  Browse...
                </Button>
              )}
            </div>
          </div>

          {/* Output Path */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              Output Artifacts Directory
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input 
                type="text" 
                placeholder="/path/to/save/scan-output"
                value={outputDir}
                onChange={(e) => setOutputDir(e.target.value)}
                required
                style={{
                  flexGrow: 1,
                  fontSize: '13px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border-strong)',
                  outline: 'none'
                }}
              />
              <Button type="button" onClick={handleSelectOutput}>
                Browse...
              </Button>
            </div>
          </div>

          {/* LLM Credentials Provider Settings */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderTop: '1px solid var(--color-border)', paddingTop: '20px' }}>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>LLM Provider</label>
              <select 
                value={provider} 
                onChange={(e) => setProvider(e.target.value)}
                style={{
                  fontSize: '13px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border-strong)',
                  background: 'var(--color-bg)',
                  outline: 'none'
                }}
              >
                <option value="anthropic">Anthropic Claude</option>
                <option value="openai">OpenAI GPT</option>
                <option value="gemini">Google Gemini</option>
                <option value="openrouter">OpenRouter API</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>Model Identifier</label>
              <input 
                type="text" 
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
                style={{
                  fontSize: '13px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border-strong)',
                  outline: 'none'
                }}
              />
            </div>

          </div>

          {/* Key status indicator or credential override input */}
          <div style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            {hasStoredKey ? (
              <span style={{ fontSize: '13px', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: '#10b981' }}>✓</span>
                Stored credentials available in configuration.
              </span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '13px', color: 'var(--severity-high)', fontWeight: 600 }}>
                  ⚠️ No API keys configured in environment for {provider}
                </span>
                <input 
                  type="password" 
                  placeholder={`Enter ${provider.toUpperCase()}_API_KEY value to run scan`}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  style={{
                    fontSize: '13px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border-strong)',
                    outline: 'none'
                  }}
                />
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                  This override key will not be persisted to settings. Configure keys in settings for continuous use.
                </span>
              </div>
            )}
          </div>

          {/* Form Actions */}
          <div style={{ display: 'flex', gap: '12px', borderTop: '1px solid var(--color-border)', paddingTop: '20px', marginTop: '12px' }}>
            <Button type="submit" variant="primary" disabled={!inputPath || !outputDir}>
              🚀 Launch Threat Scan
            </Button>
            <Button type="button" onClick={() => navigate('/scans')}>
              Cancel
            </Button>
          </div>

        </form>
      ) : (
        /* Progress log visualization */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '13px', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className="spinner" />
              <span>Scanning: <strong>{inputPath.split(/[/\\]/).pop()}</strong></span>
            </span>
            <Button variant="danger" onClick={handleCancelScan}>
              Cancel Execution
            </Button>
          </div>

          <ScanProgressLog logs={logs} />
        </div>
      )}

      {scanError && (
        <div style={{
          border: '1px solid var(--severity-critical-border)',
          background: 'var(--severity-critical-bg)',
          color: 'var(--severity-critical)',
          padding: '16px',
          borderRadius: '8px',
          fontSize: '13px'
        }}>
          <strong>Execution Failure:</strong> {scanError}
        </div>
      )}

      {showConfirmModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            background: 'var(--color-bg)',
            border: '1px solid var(--color-border-strong)',
            borderRadius: '12px',
            padding: '28px',
            width: '90%',
            maxWidth: '500px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px'
          }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 600 }}>Confirm Threat Modeling Scan</h3>
              <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                Please review your configurations before starting the LLM-powered modeling pipeline.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', background: 'var(--color-surface)', padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
              <div><strong>Input Type:</strong> {inputType === 'directory' ? 'Codebase Repository' : 'Existing ARD File'}</div>
              <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}><strong>Input Path:</strong> {inputPath}</div>
              <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}><strong>Output Directory:</strong> {outputDir}</div>
              <div><strong>LLM Provider:</strong> {provider.toUpperCase()}</div>
              <div><strong>LLM Model:</strong> {model}</div>
              <div><strong>Credentials Source:</strong> {apiKey ? 'Typed Key (will be saved to settings)' : 'Stored Configuration'}</div>
            </div>

            <div style={{
              background: 'var(--severity-high-bg, #fef2f2)',
              color: 'var(--severity-high, #991b1b)',
              border: '1px solid var(--severity-high-border, #fee2e2)',
              padding: '12px',
              borderRadius: '6px',
              fontSize: '12px',
              lineHeight: 1.4
            }}>
              <strong>⚠️ Cost Notice:</strong> This operation performs 2 separate LLM API calls (Threat Orchestration and Risk Scoring) which may consume significant tokens depending on the codebase/ARD size.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <Button type="button" onClick={() => setShowConfirmModal(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={startScanSubprocess}>
                Confirm & Start Scan
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
export default NewScan
