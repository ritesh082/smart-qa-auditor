# Project Roadmap — Browser Agent

This roadmap outlines the past, current, and future milestones for the `browser-agent` platform.

---

## Version 1.0 (Core MVP — Current Release) — ✅ COMPLETED

- **Sprint 1: Core Setup & Lifecycle**
  - Chromium lifecycle control (`launch`, `getContext`, `newPage`, `close`).
  - Observable Browser State tracking (`getState()`).

- **Sprint 2: Navigation & Snapshot Engine**
  - URL navigation (`goto`).
  - DOM evaluation & snapshot generation (`read`).
  - Stable ID generation (`BTN_001`, `INPUT_001`, `LINK_001`, `FORM_001`).

- **Sprint 3A: Element Lookup Engine**
  - Fast in-memory Element Map lookup (`find`).

- **Sprint 3B: Browser Interaction Engine**
  - Interaction tools (`click`, `type`, `wait`).
  - Auto-scrolling into view before actions.
  - Transient error retries (max 2 for click, max 1 for type).
  - In-memory Action History buffer (max 100 entries).

- **Sprint 4: Human-in-the-Loop Engine**
  - Workflow pause engine (`askHuman`, `resume`).
  - System buzzer bell & screenshot capture (`screenshots/`).
  - File transfers (`upload`, `download` into `downloads/`).

- **Sprint 5: Workflow Layer & Job Apply Workflow**
  - Reusable platform-agnostic `WorkflowEngine`.
  - 12-step AI Job Apply workflow definition (`jobApply.workflow.js`).
  - Structured execution reporting (`workflowReport.json`).

---

## Version 2.0 (AI Decision Layer & Platform Adapters) — 🔮 PLANNED / FUTURE

> [!NOTE]
> The following features are planned for Version 2.0 and are **not** part of v1.0 Core MVP.

- [ ] **Autonomous AI Decision-Making Engine (Planned)**
  - LLM-powered dynamic field mapping and form comprehension.
  - Automatic detection of custom web controls (shadow DOM, canvas, custom dropdowns).

- [ ] **Dynamic Cover Letter & Resume Synthesis (Planned)**
  - Integration with LLM APIs (Gemini / Claude / OpenAI) to generate bespoke cover letters dynamically based on live job description context.

- [ ] **Platform-Specific Job Adapters (Planned)**
  - LinkedIn Job Application Workflow (`linkedin.workflow.js`).
  - Indeed Job Application Workflow (`indeed.workflow.js`).
  - Naukri Job Application Workflow (`naukri.workflow.js`).

- [ ] **CAPTCHA & Multi-Factor Auth Auto-Handling (Planned)**
  - Automated CAPTCHA solving integration alongside human fallback loops.

---

## Version 3.0 (Enterprise Automation & Multi-Agent Swarms) — 🔮 PLANNED / FUTURE

- [ ] **Multi-Agent Swarm Orchestration (Planned)**
  - Parallel execution of job search and application tasks across multiple headless browser instances.
- [ ] **Distributed Proxy & Session Management (Planned)**
  - Automated IP rotation, session cookie persistence, and anti-bot evasions.
- [ ] **Analytics & Dashboard (Planned)**
  - Web dashboard tracking application metrics, interview invitations, and response rates.
