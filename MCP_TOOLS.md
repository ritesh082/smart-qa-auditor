# MCP Tools Guide — Personal AI Browser QA Agent (v1.0)

The **Personal AI Browser QA Agent** implements the Model Context Protocol (MCP) specification to provide 26 high-level tools for AI assistants (such as Claude Desktop, Cursor, and custom agent LLMs).

---

## 💡 Overview of MCP Tool Subsystems

The 26 tools are categorized into 5 operational domains:

```
┌─────────────────────────────────────────────────────────────────┐
│                     MCP Tool Layer (26 Tools)                    │
└─────────────────────────────────────────────────────────────────┘
    │           │               │              │             │
    ▼           ▼               ▼              ▼             ▼
Core Actions  State & Diag   Playwright CLI  Resilience   Autonomous
 (11 Tools)    (3 Tools)       (8 Tools)     (3 Tools)    (1 Tool)
```

---

## 🛠️ Complete Tool List

### Domain 1: Core Browser Automation (11 Tools)

1. `browser_launch`
   - **Purpose**: Launches browser binary (Chrome/Edge/Brave/Firefox) in headed or headless mode.
   - **Usage**: `"browser_launch({ headless: false, browser: 'chrome' })"`

2. `browser_goto`
   - **Purpose**: Navigates active page to specified URL.
   - **Usage**: `"browser_goto({ url: 'https://example.com' })"`

3. `browser_read`
   - **Purpose**: Generates an accessible snapshot mapping interactive elements to synthetic IDs.
   - **Usage**: `"browser_read()"`

4. `browser_find`
   - **Purpose**: Queries metadata for a synthetic ID without re-parsing DOM.
   - **Usage**: `"browser_find({ id: 'BTN_001' })"`

5. `browser_click`
   - **Purpose**: Triggers click on an interactive element.
   - **Usage**: `"browser_click({ id: 'BTN_001' })"`

6. `browser_type`
   - **Purpose**: Simulates keystrokes into an input element.
   - **Usage**: `"browser_type({ id: 'INPUT_001', text: 'Hello World' })"`

7. `browser_upload`
   - **Purpose**: Attaches a local file to a file input element.
   - **Usage**: `"browser_upload({ id: 'FILE_INPUT_001', filePath: 'C:/docs/resume.pdf' })"`

8. `browser_download`
   - **Purpose**: Clicks an element and waits for file download to complete.
   - **Usage**: `"browser_download({ id: 'DOWNLOAD_BTN' })"`

9. `browser_ask_human`
   - **Purpose**: Pauses workflow for human intervention (CAPTCHA, OTP, Login).
   - **Usage**: `"browser_ask_human({ reason: 'CAPTCHA detected', question: 'Please solve CAPTCHA' })"`

10. `browser_resume`
    - **Purpose**: Resumes workflow following human intervention.
    - **Usage**: `"browser_resume()"`

11. `browser_close`
    - **Purpose**: Shuts down browser and cleans up context state.
    - **Usage**: `"browser_close()"`

---

### Domain 2: State Inspection & Diagnostics (3 Tools)

12. `browser_get_state`
    - **Purpose**: Returns active session status (URL, title, memory, action history).
    - **Usage**: `"browser_get_state()"`

13. `browser_get_diagnostics`
    - **Purpose**: Evaluates health scores, memory usage, evidence logs, and AI Orchestrator telemetry.
    - **Usage**: `"browser_get_diagnostics()"`

14. `browser_select_provider`
    - **Purpose**: Switches active AI provider or target browser binary at runtime.
    - **Usage**: `"browser_select_provider({ provider: 'claude' })"`

---

### Domain 3: Playwright CLI Capabilities (8 Tools)

15. `browser_start_tracing`
    - **Purpose**: Starts capturing Playwright ZIP trace.
    - **Usage**: `"browser_start_tracing()"`

16. `browser_stop_tracing`
    - **Purpose**: Stops tracing and saves `.zip` trace archive.
    - **Usage**: `"browser_stop_tracing()"`

17. `browser_save_storage_state`
    - **Purpose**: Serializes cookies and localStorage to JSON file.
    - **Usage**: `"browser_save_storage_state({ name: 'session_auth' })"`

18. `browser_load_storage_state`
    - **Purpose**: Restores session cookies and localStorage from JSON file.
    - **Usage**: `"browser_load_storage_state({ name: 'session_auth' })"`

19. `browser_start_video_recording`
    - **Purpose**: Starts capturing WebM screencast video.
    - **Usage**: `"browser_start_video_recording()"`

20. `browser_stop_video_recording`
    - **Purpose**: Stops screencast recording and saves `.webm` video.
    - **Usage**: `"browser_stop_video_recording()"`

21. `browser_inspect_attributes`
    - **Purpose**: Returns all raw HTML attributes for an element.
    - **Usage**: `"browser_inspect_attributes({ target: '#search-input' })"`

22. `browser_execute_code`
    - **Purpose**: Safely evaluates custom Playwright code snippets.
    - **Usage**: `"browser_execute_code({ code: 'await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))' })"`

---

### Domain 4: Reliability, Assertions & Evidence (3 Tools)

23. `browser_recover_locator`
    - **Purpose**: Runs 4-tier self-healing algorithm to recover broken element selectors.
    - **Usage**: `"browser_recover_locator({ brokenSelector: '#old_id_999' })"`

24. `browser_assert`
    - **Purpose**: Unified assertion interface supporting 13 assertion types with retry.
    - **Usage**: `"browser_assert({ assertionType: 'visible', target: 'BTN_001' })"`

25. `browser_collect_evidence`
    - **Purpose**: Captures screenshots, DOM snapshot, console logs, network errors, trace & video references.
    - **Usage**: `"browser_collect_evidence({ trigger: 'manual_audit' })"`

---

### Domain 5: Autonomous AI Workflows (1 Tool)

26. `browser_run_job_apply_workflow`
    - **Purpose**: Executes end-to-end 12-step Job Application workflow.
    - **Usage**: `"browser_run_job_apply_workflow({ jobUrl: 'https://company.com/jobs/123' })"`
