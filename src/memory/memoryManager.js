'use strict';

const fs = require('fs');
const path = require('path');
const browserManager = require('../browser/browserManager');

const WORKFLOW_REPORT_FILE = path.resolve(__dirname, '../../workflowReport.json');

/**
 * Read-Only Memory Subsystem
 * Aggregates runtime browser state, action history, and workflow reports.
 * Never stores duplicate state copies or exposes Playwright objects.
 */

function getMemoryState() {
  const state = browserManager.getState();
  const history = browserManager.getActionHistory();

  let latestReport = null;
  if (fs.existsSync(WORKFLOW_REPORT_FILE)) {
    try {
      const raw = fs.readFileSync(WORKFLOW_REPORT_FILE, 'utf8');
      latestReport = JSON.parse(raw);
    } catch (_) {}
  }

  return {
    state,
    history,
    latestWorkflowReport: latestReport,
    timestamp: new Date().toISOString(),
  };
}

module.exports = {
  getMemoryState,
};
