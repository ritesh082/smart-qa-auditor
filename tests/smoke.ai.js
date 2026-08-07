'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { planner, reasoner, executor, validator, memory, workflow } = require('../src/ai');

async function runAISmokeTest() {
  console.log('--- Sprint V2.3B: AI Decision & Reasoning Subsystem smoke test ---\n');

  // [1] Verify Planner Module
  console.log('[1] Planner module verification');
  const plan = planner.createPlan('Apply for Software Engineer job');
  assert.ok(plan.goal.includes('Apply'), 'plan goal matches');
  assert.strictEqual(plan.steps.length, 5, 'generates 5 milestone steps for job application');
  const nextStep = planner.getNextStep(plan);
  assert.strictEqual(nextStep.stepNumber, 1, 'first step is pending');
  console.log('  ✓ Planner created plan with', plan.steps.length, 'milestones');

  // [2] Verify Reasoner Module on Mock Fixture
  console.log('\n[2] Reasoner module semantic DOM analysis');
  const fixtureUrl = 'file:///' + path.resolve(__dirname, 'fixtures/mock-job-site.html').replace(/\\/g, '/');
  await browserManager.goto(fixtureUrl);
  const snapshot = await browserManager.read();

  const classification = reasoner.classifyPage(snapshot);
  assert.strictEqual(classification.category, 'APPLICATION_FORM', 'page classified as APPLICATION_FORM');
  assert.ok(classification.confidence >= 0.8, 'high classification confidence');

  const btnCandidate = reasoner.findButtonByIntent(snapshot, ['submit', 'continue', 'next']);
  assert.ok(btnCandidate.button, 'found submit/continue button candidate');

  const fileInput = reasoner.findFileInput(snapshot);
  assert.ok(fileInput, 'found file input element candidate');
  console.log('  ✓ Reasoner classified page & elements semantically (category:', classification.category, ')');

  // [3] Verify Validator Module
  console.log('\n[3] Validator module action verification');
  const valResult = validator.validateAction({
    previousSnapshot: snapshot,
    currentSnapshot: snapshot,
    actionType: 'click',
  });
  assert.strictEqual(valResult.errorDetected, false, 'no error detected');
  console.log('  ✓ Validator evaluated action state transition');

  // [4] Verify Memory Module
  console.log('\n[4] Memory module state tracking');
  memory.reset();
  memory.addVisitedPage({ url: fixtureUrl, title: 'Generic Job Portal' });
  memory.addFilledField({ elementId: 'candidate-name', label: 'Full Name', value: 'John Doe' });
  const memSummary = memory.getSummary();
  assert.strictEqual(memSummary.visitedPagesCount, 1, 'visited pages logged');
  assert.strictEqual(memSummary.filledFieldsCount, 1, 'filled fields logged');
  console.log('  ✓ Memory logged visited page and filled field state');

  // [5] Verify Workflow Orchestrator
  console.log('\n[5] Workflow orchestrator end-to-end execution');
  const resumePath = path.resolve(__dirname, 'fixtures/ai_sample_resume.pdf');
  if (!fs.existsSync(resumePath)) {
    fs.writeFileSync(resumePath, 'Dummy PDF content for AI test', 'utf-8');
  }

  const wfResult = await workflow.runAIWorkflow('Apply for Candidate Role', {
    url: fixtureUrl,
    filePath: resumePath,
  });

  if (fs.existsSync(resumePath)) {
    fs.unlinkSync(resumePath);
  }

  assert.strictEqual(wfResult.status, 'COMPLETED', 'workflow completed');
  assert.ok(wfResult.plan.steps.length > 0, 'plan steps populated');
  assert.strictEqual(wfResult.summary.completedStepsCount, 5, 'all 5 steps completed');
  console.log('  ✓ Workflow orchestrator completed autonomous loop successfully');

  // Cleanup
  await browserManager.close();
  console.log('\n✅ All Sprint V2.3B AI Decision Layer assertions passed.');
}

runAISmokeTest().catch((err) => {
  console.error('❌ AI smoke test failed:', err);
  process.exit(1);
});
