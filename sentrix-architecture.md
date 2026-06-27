<!-- [TOPOLOGY_CONFIDENCE: INFERRED_FROM_CODEBASE (NO_IAC_CONFIGURATIONS_DETECTED)] -->
> [!WARNING]
> **Topology Confidence**: Inferred from codebase due to missing IaC descriptors. Defaulting to worst-case untrusted network stances.

# System Architecture Overview

## 1. Components

### server (Type: `backend_service`)
* **Technology Stack**: Node.js
* **Exposed API Endpoints**:
  - `GET /health` (No Auth) [File: `server/src/index.js:23`]
  - `POST /chat` (No Auth) [File: `server/src/routes/chat.js:174`]
### KPMG CHATBOT (Type: `frontend`)
* **Technology Stack**: Frontend

> [!WARNING]
> **Security Review Promoted Source Snippet**:
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 558*
> ```javascript
> 
> // --- LOCALSTORAGE HELPERS ---
> 
> const STORAGE_KEY = 'sentrix_conversations';
> 
> function loadConversations() {
>   try {
> ```


## 2. Trust Boundaries

### Boundary: External User Access Zone (Type: `network`)
* **Contained Components**: KPMG CHATBOT
* **Stance Policy**: `defaultToWorstCase = false` (Source: `none`)

### Boundary: Internal Service VPC Zone (Type: `network`)
* **Contained Components**: server
* **Stance Policy**: `defaultToWorstCase = true` (Source: `no_iac_fallback`)
* **Details**: VPC boundaries inferred from code port bindings (no IaC found). Defaulting to worst-case untrusted network topology.

## 3. Data Flows

*No data flows could be linked statically between client calls and endpoint APIs.*