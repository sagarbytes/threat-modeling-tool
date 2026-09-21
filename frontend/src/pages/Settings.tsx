import React, { useState, useEffect } from 'react'
import { Button } from '../components/ui/Button'

export function Settings() {
  const [provider, setProvider] = useState('anthropic')
  const [model, setModel] = useState('claude-sonnet-4-6')
  const [outputBase, setOutputBase] = useState('')

  // API keys
  const [anthropicKey, setAnthropicKey] = useState('')
  const [openaiKey, setOpenaiKey] = useState('')
  const [geminiKey, setGeminiKey] = useState('')
  const [openrouterKey, setOpenrouterKey] = useState('')

  // Stored key indicators (boolean check)
  const [hasAnthropic, setHasAnthropic] = useState(false)
  const [hasOpenai, setHasOpenai] = useState(false)
  const [hasGemini, setHasGemini] = useState(false)
  const [hasOpenrouter, setHasOpenrouter] = useState(false)

  const [tachiDir, setTachiDir] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [status, setStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null)

  useEffect(() => {
    // Load config from tachi/.env
    window.electronAPI.readSettings().then(res => {
      if (res.ok && res.settings) {
        const s = res.settings
        if (s.PROVIDER) setProvider(s.PROVIDER)
        if (s.MODEL) setModel(s.MODEL)

        // API Keys presence
        if (s.ANTHROPIC_API_KEY) {
          setHasAnthropic(true)
          setAnthropicKey('••••••••••••••••••••••••')
        }
        if (s.OPENAI_API_KEY) {
          setHasOpenai(true)
          setOpenaiKey('••••••••••••••••••••••••')
        }
        if (s.GEMINI_API_KEY) {
          setHasGemini(true)
          setGeminiKey('••••••••••••••••••••••••')
        }
        if (s.OPENROUTER_API_KEY) {
          setHasOpenrouter(true)
          setOpenrouterKey('••••••••••••••••••••••••')
        }
      }
    })

    window.electronAPI.getDefaultOutputBase().then(base => {
      setOutputBase(base)
    })

    window.electronAPI.getTachiDir().then(dir => {
      setTachiDir(dir)
    })
  }, [])

  const handleBrowseOutput = async () => {
    const dir = await window.electronAPI.openDirectory()
    if (dir) setOutputBase(dir)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setStatus(null)

    const updates: Record<string, string> = {
      PROVIDER: provider,
      MODEL: model,
    }

    // Only write keys if the user typed a new non-placeholder value
    if (anthropicKey && anthropicKey !== '••••••••••••••••••••••••') {
      updates.ANTHROPIC_API_KEY = anthropicKey
      setHasAnthropic(true)
    }
    if (openaiKey && openaiKey !== '••••••••••••••••••••••••') {
      updates.OPENAI_API_KEY = openaiKey
      setHasOpenai(true)
    }
    if (geminiKey && geminiKey !== '••••••••••••••••••••••••') {
      updates.GEMINI_API_KEY = geminiKey
      setHasGemini(true)
    }
    if (openrouterKey && openrouterKey !== '••••••••••••••••••••••••') {
      updates.OPENROUTER_API_KEY = openrouterKey
      setHasOpenrouter(true)
    }

    const res = await window.electronAPI.writeSettings(updates)
    setIsSaving(false)

    if (res.ok) {
      setStatus({ type: 'success', msg: 'Configuration settings saved successfully.' })
    } else {
      setStatus({ type: 'error', msg: res.error || 'Failed to write configuration variables.' })
    }
  }

  return (
    <div style={{ padding: '32px', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>Application Settings</h2>
        <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
          Configure API credentials, default LLM providers, and output directory bases.
        </p>
      </div>

      {status && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '6px',
          fontSize: '13px',
          border: '1px solid',
          borderColor: status.type === 'success' ? '#a7f3d0' : 'var(--severity-critical-border)',
          background: status.type === 'success' ? '#ecfdf5' : 'var(--severity-critical-bg)',
          color: status.type === 'success' ? '#065f46' : 'var(--severity-critical)'
        }}>
          {status.msg}
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* Provider selection */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>Default LLM Provider</label>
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

        {/* Model ID */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>Default Model Name</label>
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

        {/* Output Directory Base */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>Default Output Directory Base</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input 
              type="text" 
              value={outputBase}
              onChange={(e) => setOutputBase(e.target.value)}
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
            <Button type="button" onClick={handleBrowseOutput}>
              Browse...
            </Button>
          </div>
        </div>

        {/* API Credentials */}
        <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>API Keys (.env credentials)</h3>
          
          {/* Anthropic */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>Anthropic Claude Key</label>
              {hasAnthropic && <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 500 }}>✓ Configured</span>}
            </div>
            <input 
              type="password" 
              placeholder="sk-ant-..."
              value={anthropicKey}
              onChange={(e) => setAnthropicKey(e.target.value)}
              style={{
                fontSize: '13px',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--color-border-strong)',
                outline: 'none'
              }}
            />
          </div>

          {/* OpenAI */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>OpenAI GPT Key</label>
              {hasOpenai && <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 500 }}>✓ Configured</span>}
            </div>
            <input 
              type="password" 
              placeholder="sk-proj-..."
              value={openaiKey}
              onChange={(e) => setOpenaiKey(e.target.value)}
              style={{
                fontSize: '13px',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--color-border-strong)',
                outline: 'none'
              }}
            />
          </div>

          {/* Gemini */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>Gemini API Key</label>
              {hasGemini && <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 500 }}>✓ Configured</span>}
            </div>
            <input 
              type="password" 
              placeholder="AIzaSy..."
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              style={{
                fontSize: '13px',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--color-border-strong)',
                outline: 'none'
              }}
            />
          </div>

          {/* OpenRouter */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>OpenRouter API Key</label>
              {hasOpenrouter && <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 500 }}>✓ Configured</span>}
            </div>
            <input 
              type="password" 
              placeholder="sk-or-v1-..."
              value={openrouterKey}
              onChange={(e) => setOpenrouterKey(e.target.value)}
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

        {/* Configuration Path debug helper */}
        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', background: 'var(--color-surface)', padding: '12px', borderRadius: '6px', marginTop: '8px', border: '1px solid var(--color-border)' }}>
          <strong>Configuration directory:</strong> <code style={{ fontSize: '10px' }}>{tachiDir}/.env</code>
        </div>

        <div style={{ display: 'flex', gap: '12px', borderTop: '1px solid var(--color-border)', paddingTop: '20px', marginTop: '12px' }}>
          <Button type="submit" variant="primary" loading={isSaving}>
            Save Configuration
          </Button>
        </div>

      </form>

    </div>
  )
}
export default Settings
