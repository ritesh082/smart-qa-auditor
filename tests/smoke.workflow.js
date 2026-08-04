'use strict';

/**
 * Smoke test for Sprint 5 — AI Job Apply Workflow.
 * Run with: npm run test:workflow
 *
 * Runs complete End-to-End Job Apply workflow using reusable WorkflowEngine.
 */

require('dotenv').config({ quiet: true });

const fs                = require('fs');
const path              = require('path');
const { pathToFileURL } = require('url');
const browserManager    = require('../src/browser/browserManager');
const { runJobApplyWorkflow } = require('../src/workflows/jobApply.workflow');

const JOB_PAGE = pathToFileURL(
  path.resolve(__dirname, 'fixtures/job-apply-page.html')
).href;

function assert(label, condition, detail = '') {
  if (!condition) {
    console.error(`  FAIL [${label}]${detail ? ' — ' + detail : ''}`);
    process.exit(1);
  }
  console.log(`  ✓ ${label}${detail ? ' — ' + detail : ''}`);
}

async function run() {
  console.log('--- Sprint 5: AI Job Apply Workflow smoke test ---\n');

  // Create temporary resume file for test
  const tempResumePath = path.resolve(__dirname, 'fixtures/sample_resume.pdf');
  fs.writeFileSync(tempResumePath, 'PDF Dummy Content for Resume Upload');

  console.log('[1] Execute runJobApplyWorkflow (with triggerHumanCheck=true)');
  const report = await runJobApplyWorkflow({
    jobUrl: JOB_PAGE,
    applicant: {
      name: 'Alice Smith',
      email: 'alice@example.com',
    },
    resumePath: tempResumePath,
    triggerHumanCheck: true,
  });

  // Clean up temporary resume file
  if (fs.existsSync(tempResumePath)) {
    fs.unlinkSync(tempResumePath);
  }

  // ── Assertions ─────────────────────────────────────────────────────────────
  console.log('\n[2] Verify Workflow Report Output');
  assert('report returned', report !== null && typeof report === 'object');
  assert('workflow name correct', report.workflow === 'AI Job Apply Workflow');
  assert('status is COMPLETED', report.status === 'COMPLETED');
  assert('stepsCompleted count is 12', report.stepsCompleted.length === 12);
  assert('failedStep is null', report.failedStep === null);
  assert('humanIntervention triggered is true', report.humanIntervention.triggered === true);
  assert('duration is number > 0', typeof report.duration === 'number' && report.duration > 0);

  // Check workflowReport.json on disk
  const reportDiskPath = path.resolve(__dirname, '../workflowReport.json');
  assert('workflowReport.json created on disk', fs.existsSync(reportDiskPath));

  const diskReportRaw = fs.readFileSync(reportDiskPath, 'utf-8');
  const diskReport = JSON.parse(diskReportRaw);
  assert('disk report status is COMPLETED', diskReport.status === 'COMPLETED');
  assert('disk report steps match', diskReport.stepsCompleted.length === 12);

  // Close browser & verify state reset
  await browserManager.close();
  assert('browser closed cleanly', browserManager.getState().browserRunning === false);

  console.log('\n✅ All Sprint 5 AI Job Apply Workflow assertions passed.');
}

run().catch(async (err) => {
  console.error('\n❌ Workflow smoke test failed:', err.message);
  console.error(err.stack);
  await browserManager.close().catch(() => {});
  process.exit(1);
});
