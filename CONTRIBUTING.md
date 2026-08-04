# Contributing Guidelines

Thank you for your interest in contributing to **Browser Agent Core**! We welcome contributions, bug reports, and feature requests.

---

## Coding Rules & Principles

1. **Strict Playwright Encapsulation**:
   - Playwright instances (`Browser`, `BrowserContext`, `Page`, `Locator`) MUST stay strictly inside `src/browser/browserManager.js`.
   - Never import Playwright directly in `src/tools/` or `src/workflows/`.

2. **One Responsibility Per File**:
   - Each MCP tool resides in its own file (`src/tools/browser.<action>.js`).
   - Keep helper modules focused and decoupled.

3. **No Unnecessary Refactoring**:
   - Preserve existing public API signatures and behavior.
   - Do not refactor unrelated files when fixing a specific bug or adding a test.

4. **Error Handling & Validation**:
   - Differentiate between validation errors (`ValidationError`) and transient execution errors.
   - Never retry validation errors (missing elements, disabled inputs).
   - MCP tools should return structured JSON payloads instead of throwing raw unhandled exceptions.

---

## Folder & Naming Conventions

- **Module Files**: `camelCase.js` (e.g. `browserManager.js`, `workflow.engine.js`).
- **MCP Tool Files**: `browser.<action>.js` (e.g. `browser.click.js`).
- **Smoke Tests**: `tests/smoke.<feature>.js` (e.g. `smoke.workflow.js`).
- **Fixtures**: `tests/fixtures/<name>.html`.

---

## Git Workflow & Commit Format

We follow conventional commit format:

- `feat(scope): ...` for new features
- `fix(scope): ...` for bug fixes
- `docs(scope): ...` for documentation changes
- `test(scope): ...` for test additions or updates
- `chore(scope): ...` for maintenance tasks

### Example
```text
feat(sprint-5): implement reusable Workflow Engine and AI Job Apply Workflow
```

---

## Testing Requirements

Before opening a pull request, verify that all smoke tests pass cleanly:

```bash
npm run test:all
```

All 8 smoke test suites must pass without errors.
