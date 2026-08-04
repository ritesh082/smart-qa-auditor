# Browser Agent Core v1.0

> **A high-performance, deterministic browser automation engine and workflow orchestration platform built on Playwright and Model Context Protocol (MCP).**

---

## Overview

**Browser Agent Core v1.0** is an open-source, production-grade framework designed for automated browser interactions and multi-step workflow execution. It encapsulates Playwright inside a managed **Browser Engine**, exposing granular automation tools via standard **MCP tools** and executing declarative sequences through a reusable **Workflow Engine**.

---

## Features

- ⚡ **Playwright Encapsulation**: Private browser lifecycle management, hiding complex Playwright objects behind safe string Stable IDs (`BTN_001`, `INPUT_001`).
- 🔍 **DOM Snapshot & Fast Element Map**: Single-pass page evaluation (`read()`) and rapid in-memory locator lookup (`find()`) without DOM re-querying overhead.
- 🎯 **Interaction Engine**: Auto-scrolling, visibility/enabled pre-validation, and automatic transient error retries (up to 2 retries for click, 1 retry for type).
- ⏸️ **Human-in-the-Loop Engine**: Pause workflow execution on demand (`askHuman()`), play system buzzer bell (`\x07`), capture full-page screenshot into `screenshots/`, and seamlessly resume (`resume()`) without losing browser state or Element Map context.
- 📁 **File Transfers**: Integrated local file upload (`upload()`) and event-based file download interception (`download()`) into `downloads/`.
- ⚙️ **Reusable Workflow Engine**: Platform-agnostic step runner (`WorkflowEngine`) executing declarative sequences and generating structured JSON execution reports (`workflowReport.json`).
- 🔌 **Model Context Protocol (MCP)**: Native Stdio JSON-RPC server exposing 11 browser tools for external client hosts.

---

## Architecture Diagram

```mermaid
flowchart TD
    subgraph Client / Host
        MCPHost[MCP Client Host / Test Runner]
    end

    subgraph Workflow Subsystem
        Engine[WorkflowEngine\nsrc/workflows/workflow.engine.js]
        JobWorkflow[JobApply Workflow\nsrc/workflows/jobApply.workflow.js]
    end

    subgraph MCP Tool Layer
        Registry[MCP Server & Tools\nsrc/tools/ & src/mcp-server/]
    end

    subgraph Browser Engine
        BM[BrowserManager\nsrc/browser/browserManager.js]
        State[Observable State]
        Snapshot[DOM Snapshot]
        ElementMap[Element Map Cache]
        History[Action History Buffer]
        Pause[Pause Engine]
    end

    subgraph Output Artifacts
        Logs[logs/agent.log]
        Screenshots[screenshots/*.png]
        Downloads[downloads/*]
        Report[workflowReport.json]
    end

    MCPHost -->|Stdio JSON-RPC| Registry
    MCPHost -->|Direct Call| Engine
    JobWorkflow --> Engine
    Engine --> BM
    Registry --> BM
    BM --> State
    BM --> Snapshot
    BM --> ElementMap
    BM --> History
    BM --> Pause
    BM --> Logs
    BM --> Screenshots
    BM --> Downloads
    Engine --> Report
```

---

## Current Limitations

> [!IMPORTANT]
> **Version 1.0 Scope Boundaries**:
> The current v1.0 release provides the core browser automation, interaction engine, MCP tools, and workflow runner. The following advanced capabilities are **not** in v1.0 and are planned for **Version 2.0**:
> 
> - 🤖 **Autonomous AI Decision-Making**: v1.0 uses deterministic element maps and declared step selectors. Dynamic AI element reasoning is part of v2.0.
> - 📝 **Dynamic LLM Cover Letter Synthesis**: Cover letter generation in v1.0 uses a structured template placeholder (`generateCoverLetter()`). Dynamic LLM context generation is part of v2.0.
> - 🌐 **Platform-Specific Adapters**: Dedicated site-specific adapters for LinkedIn, Indeed, and Naukri are part of the v2.0 roadmap.
> - 🧩 **Automated CAPTCHA Solving**: CAPTCHA handling in v1.0 uses human-in-the-loop pause (`askHuman()`). Auto-solving algorithms are part of v2.0.

---

## Folder Structure

```text
browser-agent/
├── docs/
│   ├── Architecture.md
│   ├── BrowserManager.md
│   ├── WorkflowEngine.md
│   ├── MCP.md
│   ├── Roadmap.md
│   └── VersionHistory.md
├── src/
│   ├── browser/
│   │   ├── browserManager.js
│   │   └── README.md
│   ├── tools/
│   │   ├── browser.click.js
│   │   ├── browser.type.js
│   │   ├── browser.wait.js
│   │   ├── ...
│   │   └── README.md
│   ├── workflows/
│   │   ├── workflow.engine.js
│   │   ├── jobApply.workflow.js
│   │   └── README.md
│   ├── utils/
│   │   ├── logger.js
│   │   └── README.md
│   ├── mcp-server/
│   │   └── server.js
│   └── index.js
├── tests/
│   ├── fixtures/
│   │   ├── test-page.html
│   │   └── job-apply-page.html
│   ├── smoke.launch.js
│   ├── smoke.goto.js
│   ├── smoke.read.js
│   ├── smoke.state.js
│   ├── smoke.find.js
│   ├── smoke.interaction.js
│   ├── smoke.human.js
│   ├── smoke.workflow.js
│   └── README.md
├── screenshots/
├── downloads/
├── logs/
├── README.md
├── PROJECT_STATUS.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── .env.example
├── .gitignore
└── package.json
```

---

## Installation & Setup

### Requirements
- **Node.js**: `>= 18.0.0`
- **npm**: `>= 9.0.0`

### 1. Clone Repository
```bash
git clone https://github.com/ritesh082/paywrite-browser-agent.git
cd paywrite-browser-agent
```

### 2. Install Dependencies & Playwright Browsers
```bash
npm install
npx playwright install chromium
```

### 3. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Edit `.env` if desired:
```env
BROWSER_HEADLESS=true
LOG_LEVEL=info
```

---

## Running the Project

### Start MCP Server
```bash
npm start
```

### Run All Smoke Tests
```bash
npm run test:all
```

---

## Workflow Example

```javascript
const { runJobApplyWorkflow } = require('./src/workflows/jobApply.workflow');

async function main() {
  const report = await runJobApplyWorkflow({
    jobUrl: 'file:///path/to/job-apply-page.html',
    applicant: {
      name: 'Alice Smith',
      email: 'alice@example.com',
    },
    resumePath: 'C:/Users/username/Documents/Resume.pdf',
    triggerHumanCheck: true,
  });

  console.log('Workflow Report:', report);
}

main();
```

---

## MCP Integration

Connect an MCP client (such as Claude Desktop) by adding `browser-agent` to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "browser-agent": {
      "command": "node",
      "args": ["d:/browser-agent/src/index.js"],
      "env": {
        "BROWSER_HEADLESS": "true"
      }
    }
  }
}
```

See [docs/MCP.md](docs/MCP.md) for full MCP tool specification details.

---

## Screenshots Section

When `browser.askHuman()` is invoked during workflow execution, full-page screenshots are saved into the `screenshots/` directory:

```text
screenshots/
└── screenshot_2026-08-04T05-29-59-675Z.png
```

---

## Roadmap

- **v1.0 (Core MVP — Current)**: Browser Engine, Snapshot & Element Map, Interaction & Retries, Human-in-the-Loop, File Transfers, Reusable Workflow Engine.
- **v2.0 (Planned)**: Autonomous AI Decision Layer, Dynamic LLM Cover Letter Synthesis, Site Adapters (LinkedIn, Indeed, Naukri).
- **v3.0 (Planned)**: Enterprise Multi-Agent Swarms, Distributed Proxy Rotation, Visual Dashboard.

See [docs/Roadmap.md](docs/Roadmap.md) for detailed release plans.

---

## Contributing & License

Contributions are welcome! Please review [CONTRIBUTING.md](CONTRIBUTING.md) before submitting pull requests.

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.
