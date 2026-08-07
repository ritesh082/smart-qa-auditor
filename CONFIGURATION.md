# Configuration Guide — Personal AI Browser QA Agent (v1.0)

This guide documents all configuration options, environment variables, timeout parameters, evidence settings, and telemetry defaults for the Personal AI Browser QA Agent.

---

## Environment Variables

All settings are configured via environment variables or `.env` files.

| Variable | Type | Default | Description |
|----------|------|---------|-------------|
| `BROWSER_HEADLESS` | `boolean` | `false` | `true` for background headless execution; `false` for visible browser window with Human-in-the-Loop support. |
| `DEFAULT_BROWSER` | `string` | `chrome` | Target browser binary (`chrome`, `msedge`, `brave`, `firefox`). |
| `OPENAI_API_KEY` | `string` | `null` | OpenAI API key for `OpenAIProvider`. |
| `OPENAI_MODEL` | `string` | `gpt-5.5` | Target OpenAI model version. |
| `CLAUDE_API_KEY` | `string` | `null` | Anthropic Claude API key for `ClaudeProvider`. |
| `ANTHROPIC_API_KEY` | `string` | `null` | Alternative env var for Anthropic API key. |
| `CLAUDE_MODEL` | `string` | `claude-sonnet-4-5` | Target Anthropic model version. |
| `GEMINI_API_KEY` | `string` | `null` | Google Gemini API key for `GeminiProvider`. |
| `GEMINI_MODEL` | `string` | `gemini-2.5-pro` | Target Gemini model version. |
| `ROUTING_STRATEGY` | `string` | `smart` | AI Orchestrator routing policy (`smart`, `cost`, `latency`, `health`, `explicit`). |
| `EVIDENCE_DIR` | `string` | `./evidence` | Directory where test failure evidence artifacts are stored. |
| `STORAGE_DIR` | `string` | `./storage` | Directory where storage state JSON files are saved. |
| `TRACE_DIR` | `string` | `./traces` | Directory where Playwright CLI zip traces are stored. |
| `VIDEO_DIR` | `string` | `./videos` | Directory where WebM video recordings are saved. |

---

## Provider & Orchestrator Configuration

### AI Routing Strategies (`ROUTING_STRATEGY`)
- `smart` (Default): Automatically routes `generateTestCases` to OpenAI, `analyzeFailure` to Claude, `summarizeReport` to Gemini, and simple tasks to LocalProvider.
- `cost`: Orders providers by lowest cost: `Local -> Gemini -> OpenAI -> Claude`.
- `latency`: Ranks providers by lowest average response latency.
- `health`: Routes strictly to fully configured and `HEALTHY` providers.
- `explicit`: Forces execution through the active provider set via `browser_select_provider`.

### Failover Order Configuration
The default failover order is: `['openai', 'claude', 'gemini', 'local']`.
If the primary candidate fails or lacks API key configuration, the AI Orchestrator automatically falls back to the next capable provider in the chain.

---

## Timeouts & Limits

| Parameter | Value | Location | Description |
|-----------|-------|----------|-------------|
| Adaptive Wait Timeout | 5000 ms | `browserManager.js` | Maximum wait for page network stability. |
| Element Action Timeout | 10000 ms | `browserManager.js` | Maximum wait time for element click/type interactions. |
| Assertion Retry Period | 2000 ms | `browser.assert.js` | Short configurable retry window for dynamic assertions. |
| Code Execution Timeout | 3000 ms | `browser.code.js` | Timeout for dynamic JavaScript evaluation. |
| Action History Cap | 100 entries | `browserManager.js` | Rolling memory buffer for actions and assertions. |
| Evidence Retention Cap | 100 folders | `browser.evidence.js` | Automatic eviction of oldest evidence directories. |

---

## Evidence & Tracing Settings

### Evidence Engine Priority
When a failure occurs, artifacts are saved in `./evidence/evidence_<timestamp>/` with strict non-throwing error safety:
1. `metadata.json` (Mandatory JSON summary)
2. `screenshot.png` (Full page capture)
3. `dom.html` (Raw DOM snapshot)
4. Console Errors & Warnings
5. Network Failures (HTTP 4xx / 5xx)
6. Trace Reference Path
7. Video Reference Path

### Tracing & Video Recording
- **Playwright Tracing**: Stores `.zip` trace files containing DOM snapshots, network logs, and actions.
- **Screencast Video**: Saves lightweight `.webm` videos of interactive sessions.

---

## Diagnostics Subsystem

Exposed via `diagnosticsManager.getCapabilities()` and `diagnosticsManager.getHealth()`:
- Provides health scores (0-100), memory usage, active profile, registered capabilities, assertion statistics, evidence metadata, and AI Orchestrator telemetry.
