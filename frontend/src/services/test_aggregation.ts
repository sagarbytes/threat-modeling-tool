import { loadScan } from './artifactLoader'
import type { Finding } from '../types/finding'

// Mock threats.md content with 2 findings: T-1 and I-1
const MOCK_THREATS_MD = `
## 3. STRIDE Threat Tables

### 3.2 Tampering (T)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
| T-1 | Open | routes | L3 | - | NoSQL Injection: Unsanitized input | High | Critical | Critical | Sanitize input parameters. |

### 3.4 Information Disclosure (I)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
| I-1 | Open | lib/insecurity.ts | L2 | - | Hardcoded RSA private key | High | Critical | Critical | Remove hardcoded keys. |
`

// Mock risk-scores.md content with T-1, I-1 and an unknown finding X-9
const MOCK_RISK_SCORES_MD = `
## 2. Scored Threat Table

| ID  | Component  | Threat                                              | CVSS Base | Exploitability | Scalability | Reachability | Composite Score | Severity Band | Mitigation                                                                      |
|-----|------------|-----------------------------------------------------|-----------|----------------|-------------|--------------|-----------------|---------------|---------------------------------------------------------------------------------|
| T-1 | routes     | Unsanitized input allows NoSQL injection.           | 9.0       | 8.5            | 7.0         | 8.0          | 8.6             | Critical      | Implement stringent input validation and use parameterized queries.              |
| I-1 | routes     | Hardcoded secrets may expose sensitive data.        | 7.5       | 6.0            | 5.0         | 7.0          | 6.8             | High          | Remove hardcoded secrets and retrieve them securely from environment variables.  |
| X-9 | unknown    | A finding not present in threats.md                 | 5.0       | 5.0            | 5.0         | 5.0          | 5.0             | Medium        | None                                                                            |
`

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`)
  }
}

async function runTests() {
  console.log('--- STARTING AGGREGATION & INGESTION REGRESSION TESTS ---')

  let files: Record<string, string | null> = {}

  // Set up mock window.electronAPI
  const mockApi = {
    readFileIfExists: async (path: string) => {
      const filename = path.split(/[/\\]/).pop() || ''
      if (filename in files) {
        return { ok: true, content: files[filename] }
      }
      return { ok: true, content: null }
    },
    listDir: async () => ({ ok: true, entries: [] }),
    fileExists: async () => true,
    readFile: async () => ({ ok: false })
  }

  global.window = {
    electronAPI: mockApi
  } as any

  // Test Case 1: Load only threats.md
  console.log('\nTest Case 1: Loading only threats.md (No risk-scores.md)')
  files = {
    'threats.md': MOCK_THREATS_MD,
    'architecture.md': '# Architecture', // raw placeholder to pass validation
  }
  
  const scanData1 = await loadScan('dummy/dir')
  console.log(`Parsed count (without risk-scores): ${scanData1.findings.length}`)
  assert(scanData1.findings.length === 2, `Expected 2 findings, got ${scanData1.findings.length}`)
  
  const t1Without = scanData1.findings.find(f => f.id === 'T-1')!
  assert(t1Without !== undefined, 'T-1 must exist')
  assert(t1Without.compositeScore === 0, 'T-1 score should be unpopulated (0)')
  console.log('✅ Test Case 1 Passed!')

  // Test Case 2: Load threats.md WITH risk-scores.md
  console.log('\nTest Case 2: Loading threats.md AND risk-scores.md')
  
  // Track console warnings to assert Step 2.2 warning fires
  let warningFired = false
  const originalWarn = console.warn
  console.warn = (msg: string) => {
    if (msg.includes("unknown finding ID 'X-9'")) {
      warningFired = true
    }
    originalWarn(msg)
  }

  files = {
    'threats.md': MOCK_THREATS_MD,
    'risk-scores.md': MOCK_RISK_SCORES_MD,
    'architecture.md': '# Architecture',
  }

  const scanData2 = await loadScan('dummy/dir')
  console.warn = originalWarn // restore console.warn

  console.log(`Parsed count (with risk-scores): ${scanData2.findings.length}`)
  assert(scanData2.findings.length === 2, `Expected STILL exactly 2 findings, got ${scanData2.findings.length}`)
  
  const t1With = scanData2.findings.find(f => f.id === 'T-1')!
  const i1With = scanData2.findings.find(f => f.id === 'I-1')!
  
  // Assert enrichment occurred
  assert(t1With.compositeScore === 8.6, `T-1 composite score expected 8.6, got ${t1With.compositeScore}`)
  assert(t1With.cvssBase === 9.0, `T-1 CVSS expected 9.0, got ${t1With.cvssBase}`)
  assert(t1With.severityBand === 'Critical', `T-1 severity band expected 'Critical', got '${t1With.severityBand}'`)
  
  assert(i1With.compositeScore === 6.8, `I-1 composite score expected 6.8, got ${i1With.compositeScore}`)
  assert(i1With.cvssBase === 7.5, `I-1 CVSS expected 7.5, got ${i1With.cvssBase}`)
  
  // Assert warning for unknown ID X-9 fired
  assert(warningFired, 'Expected warning to be printed for unknown finding ID X-9')
  console.log('✅ Test Case 2 Passed!')

  console.log('\n--- ALL REGRESSION TESTS PASSED SUCCESSFULLY ---')
}

runTests().catch(err => {
  console.error('❌ REGRESSION TEST FAILURE:', err)
  process.exit(1)
})
