# Workflow Subsystem (`src/workflows/`)

## Purpose
The `src/workflows/` directory contains the platform-agnostic `WorkflowEngine` and specific workflow declarative definitions.

## Key Modules
- **`workflow.engine.js`**: Reusable workflow execution engine that processes an array of step declarations, handles custom step handlers, tracks step metrics, handles human interventions, and outputs structured execution reports to `workflowReport.json`.
- **`jobApply.workflow.js`**: 12-step AI Job Application workflow definition using `WorkflowEngine` and `BrowserManager`. Includes `generateCoverLetter` placeholder.

## Rules & Constraints
- **No Direct Playwright Calls**: Workflows orchestrate actions strictly through `BrowserManager`.
- **Platform Agnostic Engine**: `workflow.engine.js` contains no site-specific code, making it reusable for future platform adapters (LinkedIn, Indeed, Naukri).
