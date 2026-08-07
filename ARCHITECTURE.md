# Architecture Guide — Personal AI Browser QA Agent (v1.0)

This document provides a deep architectural overview of the **Personal AI Browser QA Agent**, detailing subsystem boundaries, data flows, intelligence layers, and execution resilience.

---

## 🏛️ High-Level System Architecture

The project follows a strictly layered, decoupled architecture. The **BrowserManager** owns all Playwright browser interactions, while the **AI Orchestrator** manages provider selection, failover, and model invocation.

```mermaid
graph TD
    Client[MCP Client / User / AI Assistant] -->|JSON-RPC 2.0| MCPLayer[MCP Tool Layer (26 Tools)]
    MCPLayer --> WorkflowEngine[Workflow Engine]
    MCPLayer --> BrowserManager[BrowserManager Core]
    
    WorkflowEngine -->|Failure Analysis / AI Tasks| AIOrchestrator[AI Orchestrator]
    AIOrchestrator -->|Capability Routing & Failover| ProviderManager[ProviderManager]
    
    ProviderManager --> OpenAI[OpenAIProvider (GPT-5.5)]
    ProviderManager --> Claude[ClaudeProvider (Sonnet 4.5)]
    ProviderManager --> Gemini[GeminiProvider (2.5 Pro)]
    ProviderManager --> Local[LocalProvider (Rule Engine)]
    
    BrowserManager --> Diagnostics[Diagnostics Engine]
    BrowserManager --> Evidence[Test Evidence Engine]
    BrowserManager --> Assertions[Smart Assertion Engine]
    BrowserManager --> SelfHealing[Self-Healing Locator Engine]
    BrowserManager --> Tracing[CLI Tracing / Video / Storage]
```

---

## 🧩 Subsystem Architecture & Responsibilities

### 1. BrowserManager Core (`src/browser/browserManager.js`)
- Single point of ownership for Playwright `Browser`, `BrowserContext`, and `Page` instances.
- Exposes clean, high-level interaction methods (`launch`, `goto`, `read`, `find`, `click`, `type`, `upload`, `download`, `askHuman`, `resume`, `close`).
- Implements **Adaptive Wait Strategy** (monitors network idle and DOM stability).
- Zero Playwright object leakage to external modules.

### 2. Workflow Engine (`src/workflows/workflow.engine.js`)
- Executes declarative multi-step automated workflows.
- Handles step ordering, state propagation, step reporting, and human intervention pauses.
- Communicates **exclusively** with `AIOrchestrator` for failure analysis and AI reasoning.

### 3. AI Orchestrator (`src/providers/aiOrchestrator.js`)
- Middleware layer between Workflow Engine and ProviderManager.
- Performs capability-driven routing (`generateTestCases`, `analyzeFailure`, `summarizeReport`).
- Executes automatic multi-provider failover chains (`OpenAI -> Claude -> Gemini -> Local`).
- Tracks provider ranking, health, average latency, and fallback counts.

### 4. Provider Architecture (`src/providers/`)
- Unified provider abstraction based on `IProvider`.
- All providers normalize output into a canonical response envelope:
  ```json
  {
    "success": true,
    "provider": "claude",
    "operation": "analyzeFailure",
    "data": { ... },
    "metadata": { ... },
    "executionTimeMs": 120,
    "error": null
  }
  ```
- Modular structure:
  - `prompts/`: Template layer isolating prompt definitions from business logic.
  - `schemas/`: Zod/JSON schemas enforcing strict JSON parsing.
  - `utils/`: Shared utilities (`jsonParser`, `retry`, `telemetry`).

### 5. Smart Assertion Engine (`src/tools/browser.assert.js`)
- Single unified assertion interface `assert(condition)`.
- Supports 13 assertion types (`text`, `visible`, `hidden`, `enabled`, `disabled`, `checked`, `unchecked`, `value`, `url`, `title`, `count`, `attribute`, `css`).
- Built-in dynamic retry loop (2000 ms configurable period).
- Failures return structured results without crashing `BrowserManager`.

### 6. Self-Healing Locator Engine (`src/tools/browser.recovery.js`)
- Triggers automatically when a locator fails.
- Ranks candidate elements using 4 heuristic strategies:
  1. Exact Text Match (Score: 0.90)
  2. Substring Text Match (Score: 0.85)
  3. Placeholder Attribute Match (Score: 0.82)
  4. ID Heuristic Similarity (Score: 0.95)
- Automatically recovers broken selectors if confidence threshold (≥ 0.80) is met.

### 7. Test Evidence Engine (`src/tools/browser.evidence.js`)
- Automatically captures full debugging evidence on failure.
- Stores non-throwing artifacts inside `evidence/timestamp/`:
  - `metadata.json`
  - `screenshot.png`
  - `dom.html`
  - Console errors/warnings
  - Network failures (4xx / 5xx)
  - Trace and Video file references.
- Capped at 100 folders to prevent disk bloat.

### 8. Diagnostics Engine (`src/diagnostics/diagnosticsManager.js`)
- Provides runtime self-inspection without state mutation.
- Computes health score (0-100), process memory usage, active profile, assertion stats, evidence history, and AI Orchestrator telemetry.

---

## 🔄 Execution & Failover Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as AI Assistant / MCP
    participant BM as BrowserManager
    participant WE as Workflow Engine
    participant Orchestrator as AI Orchestrator
    participant OpenAI as OpenAIProvider
    participant Claude as ClaudeProvider
    participant Local as LocalProvider

    User->>WE: executeWorkflow("Job Apply")
    WE->>BM: click("BTN_SUBMIT")
    BM-->>WE: Error: Element #BTN_SUBMIT not found
    
    WE->>BM: collectEvidence()
    BM-->>WE: Evidence written to ./evidence/timestamp/
    
    WE->>Orchestrator: analyzeFailure(failedStep)
    Orchestrator->>OpenAI: analyzeFailure(params)
    OpenAI-->>Orchestrator: HTTP 503 / Service Unavailable
    
    Note over Orchestrator: Automatic Failover Triggered
    Orchestrator->>Claude: analyzeFailure(params)
    Claude-->>Orchestrator: { success: true, rootCause: "DOM re-rendered", recommendation: "Wait for element" }
    
    Orchestrator-->>WE: Normalized Failure Report
    WE-->>User: Structured Execution Report (Status: FAILED + AI Analysis)
```

---

## 🔒 Architectural Guardrails

1. **Zero Playwright Leakage**: External callers never access Playwright `Page` or `Context` handles.
2. **Exception Immunity**: Evidence collection and assertion evaluation never throw fatal crashes.
3. **Memory Safety**: Action history, evidence folders, traces, and routing history are strictly capped at 100 items.
4. **100% Backward Compatibility**: All 29 regression test suites validate backward compatibility across every sprint.
