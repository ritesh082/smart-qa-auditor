# Changelog

All notable changes to the `browser-agent` project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-08-04

### Added
- **Core Browser Engine (`BrowserManager`)**:
  - Playwright Chromium instance lifecycle management (`launch`, `getContext`, `newPage`, `close`).
  - Observable state machine (`getState()`) tracking `browserRunning`, `pageOpen`, `pageLoaded`, `currentUrl`, `currentTitle`, `lastNavigationTime`, `lastReadTime`, `paused`, `pauseReason`, `pauseTime`.
  - DOM Snapshot evaluation engine (`read()`) assigning Stable Element IDs (`BTN_NNN`, `INPUT_NNN`, `LINK_NNN`, `FORM_NNN`).
  - Fast in-memory Element Map lookup (`find()`).
  - Interaction engine with automatic scroll into view, pre-condition validation, and transient error retries (`click`, `type`, `wait`).
  - Strict `ValidationError` separation (validation errors are never retried).
  - In-memory Action History log buffer with 100-entry max limit and FIFO auto-eviction (`getActionHistory()`).
  - Human-in-the-loop Pause Engine (`askHuman`, `resume`) featuring system bell buzzer (`\x07`) and automatic screenshot capture (`screenshots/<timestamp>.png`).
  - File transfer engine (`upload` for file inputs and `download` for page download events into `downloads/`).

- **MCP Server Layer**:
  - Stdio JSON-RPC MCP server (`@modelcontextprotocol/sdk`).
  - 11 registered MCP tools: `browser.open`, `browser.goto`, `browser.read`, `browser.find`, `browser.click`, `browser.type`, `browser.wait`, `browser.askHuman`, `browser.resume`, `browser.upload`, `browser.download`.

- **Workflow Engine & Job Application Workflow**:
  - Reusable, platform-agnostic `WorkflowEngine` (`src/workflows/workflow.engine.js`).
  - 12-step AI Job Application workflow (`src/workflows/jobApply.workflow.js`) with mock cover letter generator placeholder (`generateCoverLetter()`).
  - Automated structured execution reporting saved to `workflowReport.json`.

- **Testing & Fixtures**:
  - Comprehensive smoke test suite (`smoke.launch.js`, `smoke.goto.js`, `smoke.read.js`, `smoke.state.js`, `smoke.find.js`, `smoke.interaction.js`, `smoke.human.js`, `smoke.workflow.js`).
  - HTML test fixtures (`test-page.html`, `job-apply-page.html`).

- **Documentation**:
  - Comprehensive documentation suite in `docs/` (`Architecture.md`, `BrowserManager.md`, `WorkflowEngine.md`, `MCP.md`, `Roadmap.md`, `VersionHistory.md`).
  - Open-source project files: `CONTRIBUTING.md`, `LICENSE` (MIT), root `README.md`, and subsystem READMEs.
