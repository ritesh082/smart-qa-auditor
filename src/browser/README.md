# Browser Subsystem (`src/browser/`)

## Purpose
The `src/browser/` directory contains the core browser automation engine that encapsulates Playwright, manages browser instances, tracks state, builds snapshots, executes actions, and maintains human pause states.

## Key Components
- **`browserManager.js`**: The central module managing Playwright Chromium instances, state tracking (`getState()`), DOM evaluation (`read()`), element caching (`find()`), interaction execution (`click()`, `type()`, `wait()`), file transfers (`upload()`, `download()`), human pause state (`askHuman()`, `resume()`), and action history (`getActionHistory()`).

## Rules & Constraints
- **Strict Encapsulation**: Playwright instance objects (`Browser`, `BrowserContext`, `Page`, `Locator`) are kept strictly private inside `browserManager.js`.
- **No Direct Imports Elsewhere**: Other modules (`src/tools/`, `src/workflows/`) must NEVER import Playwright directly. They interact exclusively via `browserManager` export methods.
- **Validation vs. Execution Errors**: Validation errors (missing elements, disabled inputs) throw non-retriable `ValidationError` and are never retried. Retries apply only to transient Playwright operational errors.
