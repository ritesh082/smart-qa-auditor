'use strict';

/**
 * Reusable Workflow Engine.
 * Executes declarative workflow step sequences using BrowserManager.
 * Future workflows (LinkedIn, Indeed, Naukri) reuse this exact engine.
 */

const fs = require('fs');
const path = require('path');
const browserManager = require('../browser/browserManager');
const aiOrchestrator = require('../providers/aiOrchestrator');
const logger = require('../utils/logger');

/**
 * Executes a declarative sequence of steps within the managed browser.
 * @param {string} workflowName
 * @param {Array<{ name: string, action?: string, params?: object|function, handler?: function }>} steps
 * @param {object} initialContext
 * @returns {Promise<object>} Structured execution report
 */
async function executeWorkflow(workflowName, steps = [], initialContext = {}) {
  const t0 = Date.now();
  logger.info(`Starting Workflow Engine: "${workflowName}" (${steps.length} steps)`);

  const context = { ...initialContext };
  const stepsCompleted = [];
  let failedStep = null;
  let status = 'COMPLETED';

  const humanIntervention = {
    triggered: false,
    reason: null,
    question: null,
    screenshotPath: null,
  };

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const stepIndex = i + 1;
    const stepLabel = `${stepIndex}. ${step.name}`;

    logger.info(`[Workflow: ${workflowName}] Executing Step ${stepIndex}/${steps.length}: ${step.name}`);

    try {
      if (typeof step.handler === 'function') {
        await step.handler(context, step, browserManager);
      } else if (step.action) {
        const params = typeof step.params === 'function' ? step.params(context) : (step.params || {});
        switch (step.action) {
          case 'goto':
            await browserManager.goto(params.url);
            break;
          case 'read':
            context.lastSnapshot = await browserManager.read();
            break;
          case 'find':
            context.lastElement = await browserManager.find(params.id);
            break;
          case 'click':
            await browserManager.click(params.id);
            break;
          case 'type':
            await browserManager.type(params.id, params.text);
            break;
          case 'upload':
            await browserManager.upload(params.id, params.filePath);
            break;
          case 'askHuman': {
            const askRes = await browserManager.askHuman(params);
            humanIntervention.triggered = true;
            humanIntervention.reason = askRes.reason;
            humanIntervention.question = askRes.question;
            humanIntervention.screenshotPath = askRes.screenshotPath;
            break;
          }
          case 'resume':
            await browserManager.resume();
            break;
          case 'wait':
            await browserManager.wait(params);
            break;
          default:
            throw new Error(`Unsupported engine action: "${step.action}"`);
        }
      } else {
        throw new Error(`Step "${step.name}" has no action or handler defined.`);
      }

      stepsCompleted.push(stepLabel);
      logger.info(`[Workflow: ${workflowName}] Step ${stepIndex} completed successfully.`);
    } catch (err) {
      status = 'FAILED';
      failedStep = {
        stepNumber: stepIndex,
        stepName: step.name,
        error: err.message,
      };
      logger.error(`[Workflow: ${workflowName}] Step ${stepIndex} failed: ${err.message}`);
      await browserManager.collectEvidence({ trigger: 'workflow_failure', workflowStep: step.name }).catch(() => {});
      await aiOrchestrator.analyzeFailure({ workflow: workflowName, failedStep }).catch(() => {});
      break;
    }
  }

  const duration = Date.now() - t0;
  const reportPath = path.resolve(__dirname, '../../workflowReport.json');

  // Check if human intervention occurred during workflow execution
  const history = browserManager.getActionHistory();
  const askHumanEntry = history.find(h => h.action === 'askHuman');
  if (askHumanEntry || context.humanIntervention) {
    humanIntervention.triggered = true;
    humanIntervention.reason = context.humanIntervention?.reason || humanIntervention.reason || 'Human intervention requested';
    humanIntervention.question = context.humanIntervention?.question || humanIntervention.question || null;
    humanIntervention.screenshotPath = context.humanIntervention?.screenshotPath || humanIntervention.screenshotPath || null;
  }

  const recoveredSteps = history.filter(h => h.recovered || h.category === 'RECOVERED').length;
  const retrySuccessCount = history.filter(h => h.category === 'RETRY_SUCCESS' || h.retryCount > 0).length;
  const timingIssuesCount = history.filter(h => h.category === 'TEMPORARY_TIMING_ISSUE').length;

  const browserState = browserManager.getState();
  const traceInfo = browserState.currentTrace || browserState.lastTrace || null;
  const storageStateInfo = browserState.lastStorageState || null;
  const videoInfo = browserState.currentVideo || browserState.lastVideo || null;
  const inspectedElementInfo = browserState.lastInspectedElement || null;
  const codeExecutionInfo = browserState.lastCodeExecution || null;
  const selfHealingLocatorInfo = browserState.lastRecoveredLocator || null;
  const assertionsInfo = browserState.assertionStatistics ? {
    statistics: browserState.assertionStatistics,
    lastAssertion: browserState.lastAssertion || null,
  } : null;
  const evidenceInfo = browserState.lastEvidence || null;

  const report = {
    workflow: workflowName,
    status,
    stepsCompleted,
    failedStep,
    humanIntervention,
    executionReliability: {
      recoveredSteps,
      retrySuccessCount,
      timingIssuesCount,
      totalActions: history.length,
    },
    trace: traceInfo,
    storageState: storageStateInfo,
    video: videoInfo,
    inspectedElement: inspectedElementInfo,
    codeExecution: codeExecutionInfo,
    selfHealingLocator: selfHealingLocatorInfo,
    assertions: assertionsInfo,
    evidence: evidenceInfo,
    duration,
    timestamp: new Date().toISOString(),
  };

  try {
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');
    logger.info(`Workflow report written to ${reportPath}`);
  } catch (err) {
    logger.error(`Failed to write workflowReport.json: ${err.message}`);
  }

  return report;
}

module.exports = {
  executeWorkflow,
};
