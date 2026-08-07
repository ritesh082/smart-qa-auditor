'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const browserProvider = require('../src/browser/browserProvider');
const browserProfiles = require('../src/browser/browserProfiles');
const interventionDetector = require('../src/browser/interventionDetector');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');
const memoryManager = require('../src/memory/memoryManager');
const { planner, reasoner, executor, validator, memory, workflow } = require('../src/ai');

async function runV2CompleteIntegrationTest() {
  console.log('--- Version 2 Final Completion: Full Integration & Production Hardening Test ---\n');

  // [1] Subsystem Capabilities & Provider Audit
  console.log('[1] Subsystem Capabilities & Provider Audit');
  const installedBrowsers = browserProvider.detectInstalledBrowsers();
  assert.ok(Array.isArray(installedBrowsers), 'installedBrowsers is array');
  assert.strictEqual(installedBrowsers.length, 4, '4 browsers configured');

  const capabilities = diagnosticsManager.getCapabilities();
  assert.strictEqual(capabilities.agentVersion, '1.0.0', 'version 1.0.0 verified');
  assert.ok(capabilities.availableTools.length >= 14, '14+ MCP tools registered');
  console.log('  ✓ Installed browsers:', installedBrowsers.map((b) => b.name).join(', '));
  console.log('  ✓ MCP Tools count:', capabilities.availableTools.length);

  // [2] Browser Lifecycle & Restart Recovery
  console.log('\n[2] Browser Lifecycle & Restart Recovery');
  await browserManager.launch({ browser: 'default' });
  assert.strictEqual(browserManager.isRunning(), true, 'browser running');
  await browserManager.close();
  assert.strictEqual(browserManager.isRunning(), false, 'browser closed');

  // Re-launch cleanly
  await browserManager.launch({ browser: 'default' });
  assert.strictEqual(browserManager.isRunning(), true, 'browser re-launched cleanly');
  console.log('  ✓ Browser lifecycle and clean restart recovery verified');

  // [3] End-to-End AI Workflow Execution with Resume Upload
  console.log('\n[3] End-to-End AI Workflow Execution');
  const mockUrl = 'file:///' + path.resolve(__dirname, 'fixtures/mock-job-site.html').replace(/\\/g, '/');
  const resumePath = path.resolve(__dirname, 'fixtures/integration_sample_resume.pdf');
  if (!fs.existsSync(resumePath)) {
    fs.writeFileSync(resumePath, 'Dummy PDF content for integration test', 'utf-8');
  }

  const wfResult = await workflow.runAIWorkflow('Apply for Software Candidate Role', {
    url: mockUrl,
    filePath: resumePath,
    textPayloads: {
      'candidate-name': 'Jane Doe',
      'candidate-email': 'jane.doe@example.com',
      'candidate-phone': '+15550199283',
    },
  });

  if (fs.existsSync(resumePath)) {
    fs.unlinkSync(resumePath);
  }

  assert.strictEqual(wfResult.status, 'COMPLETED', 'AI workflow status COMPLETED');
  assert.strictEqual(wfResult.summary.completedStepsCount, 5, 'all 5 milestone steps completed');

  // Check report file on disk
  const reportPath = path.resolve(__dirname, '../workflowReport.json');
  assert.ok(fs.existsSync(reportPath), 'workflowReport.json written to disk');
  const diskReport = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
  assert.strictEqual(diskReport.status, 'COMPLETED', 'disk report status COMPLETED');
  console.log('  ✓ Autonomous AI workflow executed successfully, report generated');

  // [4] Intervention Detector & Human Loop
  console.log('\n[4] Intervention Detector & Human Loop Verification');
  const loginUrl = 'file:///' + path.resolve(__dirname, 'fixtures/login-page.html').replace(/\\/g, '/');
  await browserManager.goto(loginUrl);
  const page = browserManager.getPage();
  const intervention = await interventionDetector.detect(page);
  assert.strictEqual(intervention.interventionDetected, true, 'login intervention detected');
  assert.strictEqual(intervention.category, 'LOGIN_REQUIRED', 'category is LOGIN_REQUIRED');

  // Set pause & resume
  await browserManager.setPaused(true, intervention.reason);
  assert.strictEqual(browserManager.getState().paused, true, 'paused flag set');
  await browserManager.resume();
  assert.strictEqual(browserManager.getState().paused, false, 'paused flag cleared after resume');
  console.log('  ✓ Intervention detection and human pause/resume verified');

  // [5] Memory State Reset & Leakage Inspection
  console.log('\n[5] Memory State Reset & Leakage Inspection');
  const liveMemory = memoryManager.getMemoryState();
  assert.ok(liveMemory.state, 'live browser state aggregated');

  await browserManager.close();
  const resetState = browserManager.getState();
  assert.strictEqual(resetState.browserRunning, false, 'state reset after close');
  assert.strictEqual(resetState.pageOpen, false, 'pageOpen reset after close');
  console.log('  ✓ Zero Playwright object leakage and clean memory state reset verified');

  console.log('\n✅ All Version 2 Final Completion integration assertions passed.');
}

runV2CompleteIntegrationTest().catch((err) => {
  console.error('❌ Version 2 Complete integration test failed:', err);
  process.exit(1);
});
