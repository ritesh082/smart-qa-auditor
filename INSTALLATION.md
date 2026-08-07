# Installation Guide — Personal AI Browser QA Agent (v1.0)

This guide provides step-by-step instructions for installing, configuring, and deploying the **Personal AI Browser QA Agent**.

---

## Prerequisites

Before starting, ensure your system meets the following prerequisites:

- **Node.js**: `v18.0.0` or higher (v20+ recommended). Check with `node -v`.
- **npm**: `v9.0.0` or higher. Check with `npm -v`.
- **Operating System**: Windows 10/11, macOS 12+, or Linux (Ubuntu 22.04+ LTS).
- **Git**: Installed and available on system PATH.

---

## Step 1: Clone Repository

Clone the project repository to your local machine:

```bash
git clone https://github.com/ritesh082/paywrite-browser-agent.git
cd paywrite-browser-agent
```

---

## Step 2: Install Node.js Dependencies

Install all core dependencies using `npm`:

```bash
npm install
```

### Core Dependencies Included
- `@modelcontextprotocol/sdk`: Model Context Protocol (MCP) server implementation
- `playwright`: Cross-browser automation engine
- `zod`: Schema validation
- `dotenv`: Environment variable loader

---

## Step 3: Install Playwright Browsers

Install the browser binaries (Chromium, Firefox, WebKit) required by Playwright:

```bash
npx playwright install chromium
```

*(Optional) Install all browser binaries:*

```bash
npx playwright install
```

---

## Step 4: Environment Setup

Create your `.env` configuration file from the provided example:

```bash
cp .env.example .env
```

Edit `.env` to configure your preferred AI Provider credentials:

```env
# Browser Execution Mode
BROWSER_HEADLESS=false
DEFAULT_BROWSER=chrome

# AI Provider API Keys
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-5.5

CLAUDE_API_KEY=your_anthropic_api_key_here
CLAUDE_MODEL=claude-sonnet-4-5

GEMINI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-pro

# AI Orchestrator Strategy
ROUTING_STRATEGY=smart
```

*Note: If no API keys are configured, the agent gracefully defaults to the built-in `LocalProvider`.*

---

## Step 5: Verification & Smoke Test

Run the automated test suite to confirm installation integrity:

```bash
# Run all 29 regression test suites
npm run test:all
```

Expected output:
```
✅ All Version 2 Final Completion integration assertions passed.
29 / 29 Test Suites Passing
```

---

## Running Locally

To start the MCP server locally in interactive mode:

```bash
npm start
```

For development mode with automatic reload:

```bash
npm run dev
```

---

## Production Deployment

### 1. Docker / Containerized Environment
Ensure container images provide necessary Playwright dependencies:
```dockerfile
FROM mcr.microsoft.com/playwright:v1.40.0-focal
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV BROWSER_HEADLESS=true
CMD ["npm", "start"]
```

### 2. CI/CD Integration (GitHub Actions)
```yaml
name: QA Agent Regression
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 20
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run test:all
```

---

## Troubleshooting Installation

- **Missing Shared Libraries on Linux**: Run `npx playwright install-deps`.
- **Node Version Mismatch**: Upgrade Node.js using `nvm install 20 && nvm use 20`.
- **Permission Errors on Windows**: Run terminal as Administrator or check folder write access.
