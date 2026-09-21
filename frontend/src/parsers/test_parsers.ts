import { parseRiskScoresMd } from './parseRiskScoresMd'
import type { Finding } from '../types/finding'

// --- Mock schemas and data ---

const RUN_A_CONTENT = `
# Risk Scoring Report

## 2. Scored Threat Table

| ID  | Component  | Threat                                              | CVSS Base | Exploitability | Scalability | Reachability | Composite Score | Severity Band | Mitigation                                                                      |
|-----|------------|-----------------------------------------------------|-----------|----------------|-------------|--------------|-----------------|---------------|---------------------------------------------------------------------------------|
| T-1 | routes     | Unsanitized input allows NoSQL injection.           | 9.0       | 8.5            | 7.0         | 8.0          | 8.6             | Critical      | Implement stringent input validation and use parameterized queries.              |
| I-1 | routes     | Hardcoded secrets may expose sensitive data.        | 7.5       | 6.0            | 5.0         | 7.0          | 6.8             | High          | Remove hardcoded secrets.                                                       |

## 3. Dimensional Breakdown

### T-1: NoSQL Injection
**CVSS Base:** 9.0 (CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:L)
**Exploitability:** 8.5
**Scalability:** 7.0
**Reachability:** 8.0

### I-1: Hardcoded secrets
**CVSS Base:** 7.5 (CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N)
**Exploitability:** 6.0
**Scalability:** 5.0
**Reachability:** 7.0

## 4. Governance Fields

| ID  | Component  | Risk Owner | Remediation SLA | Risk Disposition | Review Date  |
|-----|------------|------------|-----------------|------------------|--------------|
| T-1 | routes     | Unassigned | 24h             | Mitigate         | 2026-06-24   |
`

const RUN_B_CONTENT = `
# Risk Scorer Agent Output

## 2. Scored Threat Table

| ID | Component | MAESTRO Layer | Category | CVSS Base | Exploit. | Scalability | Reach. | Composite | Severity | Correlation |
|----|-----------|---------------|----------|-----------|----------|-------------|--------|-----------|----------|-------------|
| I-1 | lib | L3 — Agent Framework | Information Disclosure | 9.3 | 9.0 | 9.0 | 4.0 | **8.1** | High | CG-1 (primary) |
| S-1 | lib | L3 — Agent Framework | Spoofing | 9.3 | 8.8 | 8.8 | 5.0 | **8.1** | High | CG-1 (peer) |

## 3. Dimensional Breakdown

### I-1: Hardcoded secrets
**CVSS Base:** 9.3 (CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:N)
**Exploitability:** 9.0
**Scalability:** 9.0
**Reachability:** 4.0

### S-1: Spoofing
**CVSS Base:** 9.3 (CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:N)
**Exploitability:** 8.8
**Scalability:** 8.8
**Reachability:** 5.0

## 4. Governance Fields

| ID  | Component  | Risk Owner | Remediation SLA | Risk Disposition | Review Date  |
|-----|------------|------------|-----------------|------------------|--------------|
| I-1 | lib        | Security   | 7d              | Mitigate         | 2026-07-05   |
`

const SYNTHETIC_CONTENT = `
# Synthetic Scored Table

## 2. Scored Threat Table

| Exploit. | Scale. | Reach. | Severity | Composite | Component | ID | CVSS Base | Custom Metric |
|----------|--------|--------|----------|-----------|-----------|----|-----------|---------------|
| 5.5      | 6.2    | 9.1    | Medium   | 6.0       | backend   | S-1| 7.2       | custom-val-1  |

## 4. Governance Fields

| Review Date  | Risk Owner | Remediation SLA | Risk Disposition | ID  | Component  |
|--------------|------------|-----------------|------------------|-----|------------|
| 2026-08-15   | Admin      | 30d             | Review           | S-1 | backend    |
`

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`)
  }
}

function runTests() {
  console.log('--- STARTING PARSER TESTS ---')

  // Test Case 1: Run A (10 Columns, including Threat and Mitigation, no Maestro/Correlation)
  console.log('Testing Run A Schema...')
  const findingsA = parseRiskScoresMd(RUN_A_CONTENT)
  assert(findingsA.length === 2, `Expected 2 findings, got ${findingsA.length}`)
  
  const t1A = findingsA.find(f => f.id === 'T-1')!
  assert(t1A !== undefined, 'T-1 not found in Run A')
  assert(t1A.component === 'routes', `T-1 Component expected 'routes', got '${t1A.component}'`)
  assert(t1A.description === 'Unsanitized input allows NoSQL injection.', `T-1 Description mismatch: ${t1A.description}`)
  assert(t1A.compositeScore === 8.6, `T-1 Composite expected 8.6, got ${t1A.compositeScore}`)
  assert(t1A.severityBand === 'Critical', `T-1 Severity expected 'Critical', got '${t1A.severityBand}'`)
  assert(t1A.mitigation === 'Implement stringent input validation and use parameterized queries.', `T-1 Mitigation mismatch: ${t1A.mitigation}`)
  assert(t1A.cvssBase === 9.0, `T-1 CVSS expected 9.0, got ${t1A.cvssBase}`)
  assert(t1A.exploitability === 8.5, `T-1 Exploitability expected 8.5, got ${t1A.exploitability}`)
  // Governance check
  assert(t1A.sla === '24h', `T-1 SLA expected '24h', got '${t1A.sla}'`)
  assert(t1A.disposition === 'Mitigate', `T-1 Disposition expected 'Mitigate', got '${t1A.disposition}'`)
  assert(t1A.reviewDate === '2026-06-24', `T-1 Review Date expected '2026-06-24', got '${t1A.reviewDate}'`)
  assert(t1A.additionalFields?.['Risk Owner'] === 'Unassigned', `T-1 Risk Owner expected 'Unassigned', got '${t1A.additionalFields?.['Risk Owner']}'`)
  console.log('✅ Run A parsed successfully!')

  // Test Case 2: Run B (11 Columns, abbreviated headers, MAESTRO, Correlation, no Mitigation)
  console.log('Testing Run B Schema...')
  const findingsB = parseRiskScoresMd(RUN_B_CONTENT)
  assert(findingsB.length === 2, `Expected 2 findings, got ${findingsB.length}`)

  const i1B = findingsB.find(f => f.id === 'I-1')!
  assert(i1B !== undefined, 'I-1 not found in Run B')
  assert(i1B.component === 'lib', `I-1 Component expected 'lib', got '${i1B.component}'`)
  assert(i1B.description === 'Information Disclosure', `I-1 Description (maps to Category column) expected 'Information Disclosure', got '${i1B.description}'`)
  assert(i1B.compositeScore === 8.1, `I-1 Composite expected 8.1, got ${i1B.compositeScore}`)
  assert(i1B.severityBand === 'High', `I-1 Severity expected 'High', got '${i1B.severityBand}'`)
  assert(i1B.mitigation === '', `I-1 Mitigation expected empty, got '${i1B.mitigation}'`)
  assert(i1B.maestroLayer === 'L3 — Agent Framework', `I-1 Maestro Layer expected 'L3 — Agent Framework', got '${i1B.maestroLayer}'`)
  assert(i1B.additionalFields?.['Correlation'] === 'CG-1 (primary)', `I-1 Correlation expected 'CG-1 (primary)', got '${i1B.additionalFields?.['Correlation']}'`)
  assert(i1B.cvssBase === 9.3, `I-1 CVSS Base expected 9.3, got ${i1B.cvssBase}`)
  assert(i1B.reachability === 4.0, `I-1 Reachability expected 4.0, got ${i1B.reachability}`)
  // Governance check
  assert(i1B.sla === '7d', `I-1 SLA expected '7d', got '${i1B.sla}'`)
  assert(i1B.disposition === 'Mitigate', `I-1 Disposition expected 'Mitigate', got '${i1B.disposition}'`)
  assert(i1B.reviewDate === '2026-07-05', `I-1 Review Date expected '2026-07-05', got '${i1B.reviewDate}'`)
  assert(i1B.additionalFields?.['Risk Owner'] === 'Security', `I-1 Risk Owner expected 'Security', got '${i1B.additionalFields?.['Risk Owner']}'`)
  console.log('✅ Run B parsed successfully!')

  // Test Case 3: Synthetic Shuffled Table (Shuffled column orders, unrecognized column)
  console.log('Testing Synthetic Shuffled Schema...')
  const findingsSynthetic = parseRiskScoresMd(SYNTHETIC_CONTENT)
  assert(findingsSynthetic.length === 1, `Expected 1 finding, got ${findingsSynthetic.length}`)

  const s1S = findingsSynthetic.find(f => f.id === 'S-1')!
  assert(s1S !== undefined, 'S-1 not found in Synthetic')
  assert(s1S.component === 'backend', `S-1 Component expected 'backend', got '${s1S.component}'`)
  assert(s1S.compositeScore === 6.0, `S-1 Composite expected 6.0, got ${s1S.compositeScore}`)
  assert(s1S.severityBand === 'Medium', `S-1 Severity expected 'Medium', got '${s1S.severityBand}'`)
  assert(s1S.cvssBase === 7.2, `S-1 CVSS Base expected 7.2, got ${s1S.cvssBase}`)
  assert(s1S.exploitability === 5.5, `S-1 Exploitability expected 5.5, got ${s1S.exploitability}`)
  assert(s1S.scalability === 6.2, `S-1 Scalability expected 6.2, got ${s1S.scalability}`)
  assert(s1S.reachability === 9.1, `S-1 Reachability expected 9.1, got ${s1S.reachability}`)
  assert(s1S.additionalFields?.['Custom Metric'] === 'custom-val-1', `S-1 Unrecognized column 'Custom Metric' expected 'custom-val-1', got '${s1S.additionalFields?.['Custom Metric']}'`)
  // Governance check
  assert(s1S.sla === '30d', `S-1 SLA expected '30d', got '${s1S.sla}'`)
  assert(s1S.disposition === 'Review', `S-1 Disposition expected 'Review', got '${s1S.disposition}'`)
  assert(s1S.reviewDate === '2026-08-15', `S-1 Review Date expected '2026-08-15', got '${s1S.reviewDate}'`)
  assert(s1S.additionalFields?.['Risk Owner'] === 'Admin', `S-1 Risk Owner expected 'Admin', got '${s1S.additionalFields?.['Risk Owner']}'`)
  console.log('✅ Synthetic Shuffled parsed successfully!')

  console.log('--- ALL PARSER TESTS PASSED! ---')
}

try {
  runTests()
} catch (e: any) {
  console.error('❌ TEST FAILURE:', e.message)
  process.exit(1)
}
