# Smoke Test Suite (`tests/`)

## Purpose
The `tests/` directory contains deterministic smoke test suites and local HTML test fixtures for validating all browser capabilities and workflow execution offline.

## Test Files
- `smoke.launch.js`: Verifies browser launch, context, and close lifecycle.
- `smoke.goto.js`: Verifies navigation and page reuse.
- `smoke.read.js`: Verifies Browser Snapshot generation and stable ID assignment.
- `smoke.state.js`: Verifies state tracking and copy safety.
- `smoke.find.js`: Verifies Element Map fast lookup.
- `smoke.interaction.js`: Verifies click, type, wait, auto-scroll, retry logic, and action history.
- `smoke.human.js`: Verifies pause engine, system bell, screenshots, resume, upload, and download.
- `smoke.workflow.js`: Verifies end-to-end workflow execution using `WorkflowEngine`.

## Test Fixtures (`tests/fixtures/`)
- `test-page.html`: Standard HTML fixture with buttons, text input, file input, and download link.
- `job-apply-page.html`: Form fixture simulating job posting, application form, file upload, cover letter textarea, and submit handler.

## Running Tests
```bash
# Run individual test
npm run test:workflow

# Run complete test suite
npm run test:all
```
