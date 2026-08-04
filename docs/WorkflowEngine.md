# Technical Reference — Workflow Engine

`src/workflows/workflow.engine.js` provides a platform-agnostic, reusable execution engine for multi-step browser workflows.

---

## Core Concept & Architecture

The `WorkflowEngine` decouples workflow step sequence definitions from the underlying browser execution. Higher-level automation workflows (such as `jobApply.workflow.js` or planned future adapters for LinkedIn, Indeed, and Naukri) declare steps as pure JavaScript objects or handler functions, passing them to `executeWorkflow()`.

```javascript
const { executeWorkflow } = require('./workflow.engine');

const report = await executeWorkflow('My Workflow', steps, initialContext);
```

---

## Step Specification Schema

Each step in a workflow sequence array is defined using the following schema:

```javascript
{
  name: "Step Name Description",
  action: "goto" | "read" | "find" | "click" | "type" | "upload" | "askHuman" | "resume" | "wait",
  params: { ... } || (context) => ({ ... }),
  handler: async (context, step, browserManager) => { ... } // Optional custom handler
}
```

### Supported Step Actions
1. **`goto`**: `params.url`
2. **`read`**: Populates `context.lastSnapshot`
3. **`find`**: `params.id`, populates `context.lastElement`
4. **`click`**: `params.id`
5. **`type`**: `params.id`, `params.text`
6. **`upload`**: `params.id`, `params.filePath`
7. **`askHuman`**: `params.reason`, `params.question`
8. **`resume`**: Resumes paused state
9. **`wait`**: `params.ms` or `params.loadState`
10. **`handler`**: Custom async function receiving `(context, step, browserManager)` for complex element detection and conditional branching.

---

## Execution Report (`workflowReport.json`)

Upon workflow completion or failure, the engine automatically formats a structured report and saves it to `workflowReport.json` in the workspace root:

```json
{
  "workflow": "AI Job Apply Workflow",
  "status": "COMPLETED",
  "stepsCompleted": [
    "1. Open Job URL",
    "2. Read Page",
    "3. Detect and Click Apply Button",
    "4. Read Application Form",
    "5. Fill Fields",
    "6. Resume Upload",
    "7. Generate Cover Letter",
    "8. Fill Cover Letter",
    "9. Review Page",
    "10. Human Verification",
    "11. Submit Application",
    "12. Wait for Completion"
  ],
  "failedStep": null,
  "humanIntervention": {
    "triggered": true,
    "reason": "Human verification required for job application",
    "question": "Please review details and click Continue to proceed.",
    "screenshotPath": "D:\\browser-agent\\screenshots\\screenshot_2026-08-04T05-29-59-675Z.png"
  },
  "duration": 3125,
  "timestamp": "2026-08-04T05:30:00.431Z"
}
```

---

## Error Recovery & Resilience

- **Fail-Fast Step Loop**: If any step throws an error, execution stops immediately, marks `status: "FAILED"`, records `failedStep` details (`stepNumber`, `stepName`, `error`), writes `workflowReport.json`, and returns the report.
- **Human Intervention Preservation**: Automatically detects `askHuman()` invocations across step handlers and records full intervention metadata (`reason`, `question`, `screenshotPath`).
