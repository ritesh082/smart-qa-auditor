# Architecture Overview — Browser Agent Core v1.0

The **Browser Agent** is designed as a layered, modular architecture for AI-driven browser automation and workflow execution. It encapsulates Playwright completely inside a managed Browser Manager layer, exposing high-level capabilities via Model Context Protocol (MCP) tools and a reusable Workflow Engine.

```mermaid
flowchart TD
    subgraph Client / Caller Layer
        MCPClient[MCP Client / Test Script]
    end

    subgraph Workflow Layer
        Engine[WorkflowEngine\nsrc/workflows/workflow.engine.js]
        JobWorkflow[JobApply Workflow\nsrc/workflows/jobApply.workflow.js]
    end

    subgraph Tool Registry Layer
        MCPTools[MCP Server Tools\nsrc/tools/]
    end

    subgraph Core Browser Engine
        BM[BrowserManager\nsrc/browser/browserManager.js]
        State[Browser State Machine]
        Snap[Browser Snapshot Engine]
        Map[Element Map]
        Hist[Action History Buffer]
        Pause[Pause Engine]
    end

    subgraph Subsystem Dependencies
        PW[Playwright / Chromium]
        FS[Filesystem: logs, screenshots, downloads]
    end

    MCPClient -->|Stdio JSON-RPC| MCPTools
    MCPClient -->|Direct Invocation| Engine
    Engine -->|Step Orchestration| BM
    JobWorkflow -->|Step Declarations| Engine
    MCPTools -->|Tool Handlers| BM
    BM --> State
    BM --> Snap
    BM --> Map
    BM --> Hist
    BM --> Pause
    BM --> PW
    BM --> FS
```

---

## Architectural Layers

### 1. Core Browser Engine (`src/browser/browserManager.js`)
The central subsystem responsible for all direct browser interactions, Playwright lifecycle control, state tracking, DOM querying, auto-scrolling, transient error retries, action logging, and human pause state management.

- **Encapsulation Principle**: Playwright instance objects (`Browser`, `BrowserContext`, `Page`, `Locator`) are kept strictly private inside `browserManager.js`. External components interact exclusively via stable string IDs and structured JSON responses.

### 2. MCP Server & Tool Registry (`src/tools/`, `src/mcp-server/`)
Implements the Model Context Protocol (MCP) server over standard I/O (Stdio), exposing safe, granular browser tools (`browser.open`, `browser.goto`, `browser.read`, `browser.find`, `browser.click`, `browser.type`, `browser.wait`, `browser.askHuman`, `browser.resume`, `browser.upload`, `browser.download`).

### 3. Workflow Layer (`src/workflows/`)
Provides a declarative, platform-agnostic `WorkflowEngine` that executes sequences of steps using `BrowserManager`. Individual workflows (like `jobApply.workflow.js`) define sequence declarations without direct browser or Playwright calls.

### 4. Planned AI Layer (Future - v2.0)
> [!NOTE]
> **Planned / Future Capability**: Autonomous AI decision-making, dynamic LLM-powered cover letter generation, and automated job site adaptation (LinkedIn, Indeed, Naukri) are scheduled for Version 2.0. In v1.0, cover letter generation is handled by a structured mock template placeholder.

---

## Data Flow & State Lifecycle

1. **Navigation & Snapshot**: `goto()` opens a URL and resets previous snapshot. `read()` executes an in-page evaluation, extracts structured metadata, generates stable element IDs (`BTN_001`, `INPUT_001`, `LINK_001`), and builds the internal `Element Map`.
2. **Lookup & Verification**: `find(id)` inspects cached locators in the `Element Map` without re-evaluating the full DOM.
3. **Action Execution**: `click(id)` and `type(id, text)` validate element state, auto-scroll target into view, execute actions with automatic retry on transient Playwright errors, invalidate snapshots on DOM mutation, and record entries in `Action History`.
4. **Human Intervention**: `askHuman()` triggers a system buzzer bell, captures page state & screenshot to `screenshots/`, and sets the Pause Engine flag (`paused: true`). Workflow resumes seamlessly via `resume()`.
5. **Execution Reporting**: `WorkflowEngine` records total duration, completed step labels, human intervention metrics, and outputs structured reports to `workflowReport.json`.
