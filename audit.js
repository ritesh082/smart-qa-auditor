/**
 * ----------------------------------------
 * Smart QA Auditor -- Entry Point
 * ----------------------------------------
 * Thin entry point. Delegates entirely to the CLI Orchestrator.
 *
 * Launch command (unchanged):
 *   node audit.js
 *
 * The full interactive flow -- URL prompt, previous config reuse,
 * audit selection, per-module configuration, summary, confirmation,
 * and Playwright execution -- is handled by utils/cli/cliOrchestrator.js.
 */

"use strict";

const { start } = require("./utils/cli/cliOrchestrator");
start();
