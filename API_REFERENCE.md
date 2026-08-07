# API Reference — Personal AI Browser QA Agent (v1.0)

This document provides a comprehensive API reference for all **26 Model Context Protocol (MCP) tools** exposed by the Personal AI Browser QA Agent.

---

## 🛠️ MCP Tool Index

### Browser Lifecycle & Core Interaction
1. `browser_launch` — Launch browser instance
2. `browser_goto` — Navigate to URL
3. `browser_read` — Capture accessible DOM snapshot
4. `browser_find` — Query element in snapshot
5. `browser_click` — Click interactive element
6. `browser_type` — Type text into input field
7. `browser_upload` — Upload local file to file input
8. `browser_download` — Trigger and wait for download
9. `browser_ask_human` — Request human intervention
10. `browser_resume` — Resume execution after human intervention
11. `browser_close` — Close browser and release resources

### State & Capabilities
12. `browser_get_state` — Query active browser state
13. `browser_get_diagnostics` — Inspect system health and telemetry
14. `browser_select_provider` — Switch AI provider or browser binary

### Advanced Playwright CLI Capabilities
15. `browser_start_tracing` — Begin Playwright CLI ZIP tracing
16. `browser_stop_tracing` — Stop tracing and save ZIP
17. `browser_save_storage_state` — Save authentication storage state
18. `browser_load_storage_state` — Load authentication storage state
19. `browser_start_video_recording` — Start WebM screencast video recording
20. `browser_stop_video_recording` — Stop video recording and save file
21. `browser_inspect_attributes` — Inspect full HTML attributes of an element
22. `browser_execute_code` — Safely execute raw Playwright code snippets

### Self-Healing, Assertions & Evidence
23. `browser_recover_locator` — Run self-healing recovery on broken selector
24. `browser_assert` — Run smart assertion against page element or URL
25. `browser_collect_evidence` — Capture failure evidence package

### Autonomous Workflows
26. `browser_run_job_apply_workflow` — Execute end-to-end AI Job Application workflow

---

## 📖 Tool Specifications

### 1. `browser_launch`
Launches a browser instance with specified options.

- **Parameters**:
  - `headless` (`boolean`, optional): Run in headless mode. Default `false`.
  - `browser` (`string`, optional): Target browser (`chrome`, `msedge`, `brave`, `firefox`).
  - `profile` (`string`, optional): User profile directory name.

- **Returns**:
  ```json
  {
    "success": true,
    "browser": "Google Chrome",
    "profile": "Default",
    "headless": false
  }
  ```

---

### 2. `browser_goto`
Navigates active page to target URL.

- **Parameters**:
  - `url` (`string`, required): Fully qualified HTTP/HTTPS or file URL.

- **Returns**:
  ```json
  {
    "success": true,
    "url": "https://example.com",
    "title": "Example Domain"
  }
  ```

---

### 3. `browser_read`
Generates an accessible, structured DOM snapshot of interactive elements.

- **Parameters**: None

- **Returns**:
  ```json
  {
    "success": true,
    "url": "https://example.com",
    "snapshot": {
      "elements": [
        { "id": "BTN_001", "type": "button", "text": "Submit", "visible": true }
      ]
    }
  }
  ```

---

### 4. `browser_find`
Queries an element from the current snapshot.

- **Parameters**:
  - `id` (`string`, required): Synthetic element ID (e.g. `BTN_001`).

- **Returns**:
  ```json
  {
    "success": true,
    "element": { "id": "BTN_001", "type": "button", "text": "Submit", "visible": true }
  }
  ```

---

### 5. `browser_click`
Clicks an interactive element.

- **Parameters**:
  - `id` (`string`, required): Synthetic element ID or raw CSS selector.

- **Returns**:
  ```json
  {
    "success": true,
    "id": "BTN_001",
    "executionTimeMs": 85
  }
  ```

---

### 6. `browser_type`
Types text into an input element.

- **Parameters**:
  - `id` (`string`, required): Target input element ID.
  - `text` (`string`, required): Text content to type.

- **Returns**:
  ```json
  {
    "success": true,
    "id": "INPUT_001",
    "text": "sample user text"
  }
  ```

---

### 7. `browser_upload`
Uploads a local file to a file input element.

- **Parameters**:
  - `id` (`string`, required): Target file input ID.
  - `filePath` (`string`, required): Absolute local path to file.

- **Returns**:
  ```json
  {
    "success": true,
    "id": "FILE_001",
    "filePath": "/path/to/resume.pdf"
  }
  ```

---

### 8. `browser_download`
Triggers and waits for a file download.

- **Parameters**:
  - `id` (`string`, required): Element ID that triggers download.

- **Returns**:
  ```json
  {
    "success": true,
    "filename": "report.pdf",
    "path": "./downloads/report.pdf",
    "size": 145020
  }
  ```

---

### 9. `browser_ask_human`
Pauses execution and requests human intervention.

- **Parameters**:
  - `reason` (`string`, required): Reason for intervention (e.g. `CAPTCHA detected`).
  - `question` (`string`, optional): Prompt for user.

- **Returns**:
  ```json
  {
    "success": true,
    "paused": true,
    "reason": "CAPTCHA detected"
  }
  ```

---

### 10. `browser_resume`
Resumes execution after human intervention.

- **Parameters**: None

- **Returns**:
  ```json
  {
    "success": true,
    "paused": false
  }
  ```

---

### 11. `browser_close`
Closes active browser session.

- **Parameters**: None

- **Returns**:
  ```json
  {
    "success": true,
    "message": "Browser closed cleanly"
  }
  ```

---

### 12. `browser_get_state`
Returns active state summary.

- **Parameters**: None

- **Returns**:
  ```json
  {
    "browserRunning": true,
    "pageOpen": true,
    "url": "https://example.com",
    "title": "Example Domain",
    "paused": false
  }
  ```

---

### 13. `browser_get_diagnostics`
Queries system health scores, capability matrix, assertion statistics, and AI Orchestrator telemetry.

- **Parameters**: None

- **Returns**:
  ```json
  {
    "healthScore": 100,
    "status": "HEALTHY",
    "orchestrator": {
      "version": "1.0.0",
      "strategy": "smart",
      "providerRanking": ["openai", "claude", "gemini", "local"]
    }
  }
  ```

---

### 14. `browser_select_provider`
Switches active AI provider or browser binary.

- **Parameters**:
  - `provider` (`string`, required): AI provider (`local`, `openai`, `claude`, `gemini`) or browser (`chrome`, `msedge`, `brave`, `firefox`).

- **Returns**:
  ```json
  {
    "success": true,
    "activeProvider": "claude"
  }
  ```

---

### 15. `browser_start_tracing` & 16. `browser_stop_tracing`
Starts/stops Playwright CLI ZIP tracing.

- **Returns**:
  ```json
  {
    "success": true,
    "traceFile": "./traces/trace_12345.zip"
  }
  ```

---

### 17. `browser_save_storage_state` & 18. `browser_load_storage_state`
Saves/loads session cookies and localStorage to/from JSON.

- **Parameters**:
  - `name` (`string`, optional): File identifier.

---

### 19. `browser_start_video_recording` & 20. `browser_stop_video_recording`
Starts/stops WebM screencast video recording.

- **Returns**:
  ```json
  {
    "success": true,
    "videoFile": "./videos/video_12345.webm"
  }
  ```

---

### 21. `browser_inspect_attributes`
Returns all raw HTML attributes of an element.

- **Parameters**:
  - `target` (`string`, required): Element ID or CSS selector.

---

### 22. `browser_execute_code`
Safely evaluates a raw Playwright code snippet.

- **Parameters**:
  - `code` (`string`, required): JavaScript code using `page`.

---

### 23. `browser_recover_locator`
Runs self-healing locator recovery on a broken selector.

- **Parameters**:
  - `brokenSelector` (`string`, required): The failing selector.

---

### 24. `browser_assert`
Runs dynamic assertion against page content or URL.

- **Parameters**:
  - `assertionType` (`string`, required): Assertion type (e.g. `text`, `visible`, `url`).
  - `target` (`string`, optional): Element ID or selector.
  - `expected` (`any`, optional): Expected value.

---

### 25. `browser_collect_evidence`
Captures failure debugging artifacts to `./evidence/timestamp/`.

- **Parameters**:
  - `trigger` (`string`, optional): Reason for collection.

---

### 26. `browser_run_job_apply_workflow`
Runs autonomous end-to-end Job Apply workflow.

- **Parameters**:
  - `jobUrl` (`string`, required): Application URL.
