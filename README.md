# Personal AI Browser QA Agent (v1.0)

> An autonomous, AI-powered browser automation and quality assurance testing agent built on **Playwright**, **Model Context Protocol (MCP)**, and a multi-provider **AI Orchestration Architecture**.

---

## 🌟 Project Overview

The **Personal AI Browser QA Agent** is an enterprise-ready, open-source automation engine designed to empower AI assistants and autonomous workflows to navigate web applications, execute declarative test suites, perform self-healing element recovery, evaluate smart assertions, collect complete failure evidence, and route intelligence dynamically across multiple LLM providers (**OpenAI**, **Anthropic Claude**, **Google Gemini**, and **Local Rules**).

Built with **strict architectural decoupling**, zero Playwright handle leakage, non-throwing diagnostic invariants, and **100% backward compatibility** verified across 29 automated test suites.

---

## ✨ Features

- **🌐 Browser Engine Core**: Full lifecycle management of Playwright Chromium, Microsoft Edge, Brave, and Firefox binaries with persistent profile loading.
- **🔄 Reusable Workflow Engine**: Executes multi-step declarative workflows with step reporting and human intervention detection.
- **🤖 AI Provider Architecture**: Unified provider framework supporting **OpenAI** (`gpt-5.5`), **Anthropic Claude** (`claude-sonnet-4-5`), **Google Gemini** (`gemini-2.5-pro`), and built-in **LocalProvider**.
- **🧠 AI Orchestrator**: Capability-driven provider routing, automatic multi-tiered failover (`OpenAI -> Claude -> Gemini -> Local`), and cost/latency routing strategies.
- **🎯 Smart Assertion Engine**: Unified `assert()` interface supporting 13 assertion types with dynamic retry loops.
- **🩹 Self-Healing Locator Engine**: 4-tier heuristic locator recovery algorithm with confidence scoring (≥ 0.80 threshold).
- **📦 Test Evidence Engine**: Automatically collects non-throwing failure artifacts (`metadata.json`, `screenshot.png`, `dom.html`, console errors, network failures, trace ZIPs, screencast WebM videos).
- **🛠️ 26 MCP Tools**: Native Model Context Protocol (MCP) server implementation for seamless integration with Claude Desktop, Cursor, and AI agents.
- **⚡ Playwright CLI Integration**: Native support for ZIP tracing, WebM video recording, storage state serialization, element attribute inspection, and dynamic code execution.
- **🤝 Human-in-the-Loop Engine**: Detection and pause/resume primitives for CAPTCHAs, OTPs, and manual logins.

---

## 🏛️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                MCP Client (Claude Desktop / Cursor / LLM)               │
└─────────────────────────────────────────────────────────────────────────┘
                                     │ JSON-RPC 2.0
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        MCP Tool Layer (26 Tools)                        │
└─────────────────────────────────────────────────────────────────────────┘
                   │                                     │
                   ▼                                     ▼
┌──────────────────────────────────────┐   ┌──────────────────────────────┐
│           Workflow Engine            │   │      BrowserManager Core     │
└──────────────────────────────────────┘   └──────────────────────────────┘
                   │                                     │
                   ▼                                     ├─► Diagnostics Engine
┌──────────────────────────────────────┐                 ├─► Evidence Engine
│            AI Orchestrator           │                 ├─► Smart Assertions
└──────────────────────────────────────┘                 ├─► Self-Healing Locators
                   │                                     └─► Tracing / Storage / Video
                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                             ProviderManager                             │
└─────────────────────────────────────────────────────────────────────────┘
     │                    │                    │                    │
     ▼                    ▼                    ▼                    ▼
OpenAIProvider      ClaudeProvider       GeminiProvider       LocalProvider
```

For complete architecture details, view [ARCHITECTURE.md](file:///d:/browser-agent/ARCHITECTURE.md).

---

## 📁 Folder Structure

```
browser-agent/
├── src/
│   ├── browser/            # BrowserManager core & Playwright tools
│   ├── workflows/          # Declarative Workflow Engine
│   ├── providers/          # AI Provider Layer & AI Orchestrator
│   │   ├── providers/      # OpenAI, Claude, Gemini, Local providers
│   │   ├── prompts/        # Externalized prompt template layer
│   │   ├── schemas/        # Zod & JSON schema validation layer
│   │   └── utils/          # Shared telemetry, retry, and JSON parser utils
│   ├── diagnostics/        # Diagnostics Subsystem & Health Monitoring
│   ├── tools/              # MCP Tool definitions (26 tools)
│   └── index.js            # Main MCP Server entry point
├── tests/                  # 29 Regression & Smoke Test Suites
├── evidence/               # Failure evidence storage
├── traces/                 # Playwright CLI trace ZIP storage
├── videos/                 # Screencast video recording storage
├── storage/                # Authentication storage states
├── CONFIGURATION.md        # Complete configuration guide
├── ARCHITECTURE.md         # Detailed architectural guide
├── API_REFERENCE.md        # Specification for 26 MCP tools
├── MCP_TOOLS.md            # MCP tool categories and usage examples
├── QUICK_START.md          # 5-minute onboarding guide
├── INSTALLATION.md         # Step-by-step installation guide
├── CHANGELOG.md            # Version release notes
├── ROADMAP.md              # Completed milestones & future vision
└── CONTRIBUTING.md         # Contribution guidelines
```

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install && npx playwright install chromium
```

### 2. Configure Environment
```bash
cp .env.example .env
```

### 3. Run Automated Tests
```bash
npm run test:all
```

For detailed setup, visit [QUICK_START.md](file:///d:/browser-agent/QUICK_START.md) and [INSTALLATION.md](file:///d:/browser-agent/INSTALLATION.md).

---

## ⚙️ Configuration & Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `BROWSER_HEADLESS` | `false` | Set `true` for headless background execution |
| `DEFAULT_BROWSER` | `chrome` | Browser binary (`chrome`, `msedge`, `brave`, `firefox`) |
| `OPENAI_API_KEY` | `null` | OpenAI API key |
| `CLAUDE_API_KEY` | `null` | Anthropic Claude API key |
| `GEMINI_API_KEY` | `null` | Google Gemini API key |
| `ROUTING_STRATEGY` | `smart` | AI Orchestrator routing policy (`smart`, `cost`, `latency`, `health`) |

See [CONFIGURATION.md](file:///d:/browser-agent/CONFIGURATION.md) for all options.

---

## 🧪 Running Tests

The repository includes **29 automated test suites** covering all engine features:

```bash
# Run complete 29-suite regression test chain
npm run test:all

# Run individual subsystem tests
npm run test:launch        # Browser Launching
npm run test:workflow      # Workflow Engine
npm run test:evidence      # Test Evidence Engine
npm run test:assertions    # Smart Assertions
npm run test:recovery      # Self-Healing Locators
npm run test:orchestrator  # AI Orchestrator & Provider Failover
```

---

## 🔌 Supported AI Providers

- **OpenAIProvider**: Official OpenAI SDK integration (`gpt-5.5`), token usage tracking, JSON mode.
- **ClaudeProvider**: Official Anthropic SDK integration (`claude-sonnet-4-5`), message block parsing.
- **GeminiProvider**: Official Google GenAI SDK integration (`gemini-2.5-pro`), `responseMimeType: 'application/json'`.
- **LocalProvider**: Offline fallback provider requiring zero API keys.

---

## 📜 Example Workflow

```javascript
const browserManager = require('./src/browser/browserManager');
const { executeWorkflow } = require('./src/workflows/workflow.engine');

(async () => {
  await browserManager.launch({ headless: false });

  const report = await executeWorkflow('Search Test', [
    { name: 'Navigate', action: 'goto', params: { url: 'https://example.com' } },
    { name: 'Read DOM', action: 'read' },
  ]);

  console.log('Report Status:', report.status);
  await browserManager.close();
})();
```

---

## 📸 Screenshots & Example Outputs

### Accessible DOM Snapshot Output
```json
{
  "url": "https://example.com",
  "title": "Example Domain",
  "snapshot": {
    "elements": [
      { "id": "LINK_001", "type": "link", "text": "More information...", "visible": true }
    ]
  }
}
```

### Failure Evidence Metadata (`metadata.json`)
```json
{
  "timestamp": "2026-08-07T12:00:00.000Z",
  "url": "https://example.com",
  "assertion": { "success": false, "assertionType": "visible", "expected": true },
  "screenshot": "./screenshot.png",
  "domSnapshot": "./dom.html",
  "consoleErrors": [],
  "networkErrors": []
}
```

---

## 🛠️ Troubleshooting

- **Playwright Binary Missing**: Run `npx playwright install chromium`.
- **API Key Not Configured**: The agent automatically falls back to `LocalProvider`.
- **Browser Execution Port Conflicts**: Ensure no zombie Chromium processes remain using `taskkill /F /IM chrome.exe` on Windows.

---

## 📊 Performance Benchmark

- **DOM Snapshot Generation**: ~15–30 ms
- **Adaptive Wait Resolution**: ~500 ms
- **Self-Healing Locator Recovery**: ~10–25 ms
- **Assertion Evaluation**: ~2–5 ms

---

## 🗺️ Roadmap & Version History

- **v1.0.0 (Current)**: Feature complete production release with 26 MCP tools, 4 AI providers, AI Orchestrator, and 29 regression test suites.
- **v2.0 (Future Vision)**: Distributed cloud execution, parallel test runner, visual UI regression dashboard.

Read [ROADMAP.md](file:///d:/browser-agent/ROADMAP.md) and [CHANGELOG.md](file:///d:/browser-agent/CHANGELOG.md).

---

## 🤝 Contributing

We welcome community contributions! Please review [CONTRIBUTING.md](file:///d:/browser-agent/CONTRIBUTING.md) for coding standards, commit style, and PR requirements.

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](file:///d:/browser-agent/LICENSE) for details.
