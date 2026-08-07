# Quick Start Guide — Personal AI Browser QA Agent (v1.0)

Get up and running with the **Personal AI Browser QA Agent** in less than 5 minutes.

---

## ⚡ Quick Setup (3 Steps)

### Step 1: Install Dependencies
```bash
npm install && npx playwright install chromium
```

### Step 2: Configure Environment
```bash
cp .env.example .env
```
*(Optionally add your `OPENAI_API_KEY`, `CLAUDE_API_KEY`, or `GEMINI_API_KEY` to `.env`)*

### Step 3: Run Verification Test
```bash
npm run test:launch
```

---

## 🚀 Running Your First Workflow

Create a file named `my-first-workflow.js`:

```javascript
const browserManager = require('./src/browser/browserManager');
const { executeWorkflow } = require('./src/workflows/workflow.engine');

(async () => {
  // 1. Launch Browser
  await browserManager.launch({ headless: false });

  // 2. Execute Declarative Workflow
  const report = await executeWorkflow('Google Search Workflow', [
    { name: 'Navigate to Google', action: 'goto', params: { url: 'https://www.google.com' } },
    { name: 'Read Page State', action: 'read' },
  ]);

  console.log('Workflow Execution Status:', report.status);

  // 3. Clean Shutdown
  await browserManager.close();
})();
```

Run the script:
```bash
node my-first-workflow.js
```

---

## 🔌 Connecting to an MCP Client (Claude Desktop / Cursor)

Add the agent to your MCP configuration file (e.g. `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "browser-qa-agent": {
      "command": "node",
      "args": ["d:/browser-agent/src/index.js"],
      "env": {
        "BROWSER_HEADLESS": "false"
      }
    }
  }
}
```

Now your AI assistant can directly interact with browsers using 26 powerful MCP tools!

---

## 🧪 Quick Test Commands

| Task | Command |
|------|---------|
| Run All Regression Tests | `npm run test:all` |
| Test AI Orchestrator | `npm run test:orchestrator` |
| Test Evidence Engine | `npm run test:evidence` |
| Test Smart Assertions | `npm run test:assertions` |
| Test Self-Healing Locators | `npm run test:recovery` |

---

## Next Steps

- Explore [MCP_TOOLS.md](file:///d:/browser-agent/MCP_TOOLS.md) for tool capabilities.
- Check [CONFIGURATION.md](file:///d:/browser-agent/CONFIGURATION.md) for full environment options.
- Read [ARCHITECTURE.md](file:///d:/browser-agent/ARCHITECTURE.md) to learn about internal design.
