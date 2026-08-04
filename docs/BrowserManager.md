# Technical Reference — BrowserManager

`src/browser/browserManager.js` is the core execution engine of Browser Agent Core v1.0. It encapsulates all Playwright interactions and manages state, element discovery, action execution, error recovery, and human pause capabilities.

---

## Key Modules & Responsibilities

### 1. Browser Lifecycle Management
- **`launch()`**: Initializes Chromium instance in headless/headful mode based on `BROWSER_HEADLESS` env variable.
- **`getContext()`**: Creates and reuses a single `BrowserContext` configured with standard viewport (`1280x800`).
- **`newPage()`**: Opens new page instances within the active context.
- **`close()`**: Gracefully shuts down Chromium, clears snapshot cache, resets state to default, and clears action history.

### 2. Observable State Engine (`getState()`)
Tracks observable browser metadata without exposing raw Playwright objects:
- `browserRunning`: `boolean`
- `pageOpen`: `boolean`
- `pageLoaded`: `boolean`
- `currentUrl`: `string | null`
- `currentTitle`: `string | null`
- `lastNavigationTime`: `ISO timestamp | null`
- `lastReadTime`: `ISO timestamp | null`
- `paused`: `boolean`
- `pauseReason`: `string | null`
- `pauseTime`: `ISO timestamp | null`

### 3. Browser Snapshot Engine (`read()`)
Captures structured page content via single-pass DOM evaluation:
- Headings (`h1`-`h6`)
- Buttons (`button`, `[role="button"]`, `input[type="submit"]`, `input[type="button"]`)
- Inputs (`input`, `textarea`, `select`)
- Links (`a[href]`)
- Forms (`form`)
- Clean page text snippet (max 5,000 chars)

Generates deterministic Stable IDs (`BTN_001`, `INPUT_001`, `LINK_001`, `FORM_001`).

### 4. Element Map (`find(id)`)
In-memory Map associating Stable IDs with Playwright locator objects (`locator.nth(_idx)`).
- `find(id)` looks up element properties (`visible`, `enabled`, `text`) without re-querying the DOM.
- Invalidated automatically upon navigation (`goto`) or DOM-mutating actions (`click`).

### 5. Interaction Engine & Retry Logic (`click`, `type`)
- **Pre-condition Validation**: Checks browser running, page open, snapshot existence, element map presence, visibility, enabled/editable state. Throws non-retriable `ValidationError` on failure.
- **Auto Scroll**: Executes `scrollIntoViewIfNeeded()` prior to action execution.
- **Transient Error Retry**:
  - `click(id)`: Retries up to 2 times (3 attempts total) on Playwright execution errors. Automatically waits for navigation settlement (`waitForLoadState('load')`).
  - `type(id, text)`: Retries up to 1 time (2 attempts total). Uses Playwright `fill()` to clear and input text.

### 6. File Transfer Engine (`upload`, `download`)
- **`upload(id, filePath)`**: Verifies `<input type="file">` and local file existence, auto-scrolls element, and invokes Playwright `setInputFiles(filePath)`.
- **`download(options)`**: Intercepts Playwright `download` events and saves downloaded files into the `downloads/` directory.

### 7. Action History Buffer (`getActionHistory()`)
In-memory log buffer storing up to 100 recent action entries:
- `timestamp`: ISO String
- `action`: `string` ('click', 'type', 'wait', 'upload', 'download', 'askHuman', 'resume')
- `elementId`: `string | null`
- `duration`: `number` (ms)
- `result`: `'success' | 'failure'`

Automatically evicts oldest entries (FIFO) when buffer exceeds 100 records.

### 8. Pause Engine (`askHuman`, `resume`)
- **`askHuman({ reason, question })`**: Emits system bell buzzer (`\x07`), logs `"HUMAN INTERVENTION REQUIRED"`, captures full-page screenshot into `screenshots/`, and sets `paused: true`.
- **`resume()`**: Verifies browser & page existence, clears pause flag, and logs workflow resumption.
