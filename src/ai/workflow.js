/**
 * AI Workflow Orchestration Subsystem
 * Coordinates Planner, Reasoner, Executor, Validator, Memory, and Intervention Engine.
 * Provides autonomous execution loops while keeping Claude Desktop as the master reasoning AI.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const planner = require('./planner');
const reasoner = require('./reasoner');
const executor = require('./executor');
const validator = require('./validator');
const memory = require('./memory');
const browserManager = require('../browser/browserManager');
const interventionDetector = require('../browser/interventionDetector');
const logger = require('../utils/logger');

/**
 * Runs an autonomous AI workflow for a given goal.
 * @param {string} goal - High level goal description e.g. "Apply for job"
 * @param {object} [options={}] - Options (e.g. url, filePayload, textPayloads)
 * @returns {Promise<object>} Execution report
 */
async function runAIWorkflow(goal, options = {}) {
  const t0 = Date.now();
  logger.info(`Starting AI Workflow for goal: "${goal}"`);

  memory.reset();

  // 1. Initial Navigation if URL provided
  if (options.url) {
    await executor.executeAction('goto', { url: options.url });
    memory.addVisitedPage({ url: options.url, title: 'Target Page' });
  }

  // 2. Initial Read & Intervention Check
  const page = browserManager.getPage();
  if (page) {
    const intervention = await interventionDetector.detect(page);
    if (intervention.interventionDetected) {
      logger.warn(`Intervention detected during AI workflow start: ${intervention.reason}`);
      await browserManager.setPaused(true, intervention.reason);
      return {
        goal,
        status: 'PAUSED_FOR_HUMAN',
        intervention,
        memory: memory.getSummary(),
        duration: Date.now() - t0,
      };
    }
  }

  const initialRead = await executor.executeAction('read');
  const snapshot = initialRead.data;

  // 3. Create Plan
  const plan = planner.createPlan(goal, snapshot);
  logger.info(`AI Plan created with ${plan.steps.length} milestones.`);

  let currentSnapshot = snapshot;

  // 4. Execution Loop through plan steps
  for (const step of plan.steps) {
    logger.info(`AI Workflow: Executing Step ${step.stepNumber}/${plan.steps.length} - ${step.name}`);
    planner.updateStepStatus(plan, step.stepNumber, 'IN_PROGRESS');

    const previousSnapshot = currentSnapshot;

    // Check for Human Intervention before step
    if (page) {
      const checkIntervention = await interventionDetector.detect(page);
      if (checkIntervention.interventionDetected) {
        logger.warn(`Intervention detected during step ${step.stepNumber}: ${checkIntervention.reason}`);
        await browserManager.setPaused(true, checkIntervention.reason);
        planner.updateStepStatus(plan, step.stepNumber, 'PAUSED', checkIntervention.reason);
        break;
      }
    }

    // Step Execution Logic
    try {
      if (step.stepNumber === 1 && !options.url) {
        // Step 1: Read & Observe
        memory.addCompletedStep(step.name);
        planner.updateStepStatus(plan, step.stepNumber, 'COMPLETED');
      } else if (step.name.includes('Fill') || step.name.includes('Details') || step.name.includes('Interact')) {
        // Fill form fields if payload provided or inputs exist
        const inputs = currentSnapshot?.inputs || [];
        for (const input of inputs) {
          if (input.type === 'text' || input.type === 'email' || input.type === 'tel') {
            const val = options.textPayloads?.[input.id] || options.textPayloads?.[input.name] || 'Test Data';
            await executor.executeAction('type', { id: input.id, text: val });
            memory.addFilledField({ elementId: input.id, value: val });
          }
        }
        memory.addCompletedStep(step.name);
        planner.updateStepStatus(plan, step.stepNumber, 'COMPLETED');
      } else if (step.name.includes('Upload')) {
        // Handle File Upload
        const fileInput = reasoner.findFileInput(currentSnapshot);
        if (fileInput && options.filePath) {
          await executor.executeAction('upload', { id: fileInput.id, filePath: options.filePath });
          memory.addFilledField({ elementId: fileInput.id, value: options.filePath });
        }
        memory.addCompletedStep(step.name);
        planner.updateStepStatus(plan, step.stepNumber, 'COMPLETED');
      } else if (step.name.includes('Submit') || step.name.includes('Answer') || step.name.includes('Confirm')) {
        // Handle Submit / Continue Button click
        const candidate = reasoner.findButtonByIntent(currentSnapshot, ['submit', 'apply', 'continue', 'next']);
        if (candidate.button) {
          await executor.executeAction('click', { id: candidate.button.id });
        }
        memory.addCompletedStep(step.name);
        planner.updateStepStatus(plan, step.stepNumber, 'COMPLETED');
      } else {
        memory.addCompletedStep(step.name);
        planner.updateStepStatus(plan, step.stepNumber, 'COMPLETED');
      }

      // Re-read snapshot and validate
      const postRead = await executor.executeAction('read');
      currentSnapshot = postRead.data || currentSnapshot;

      const validation = validator.validateAction({
        previousSnapshot,
        currentSnapshot,
        actionType: 'step_execution',
      });

      logger.info(`Step ${step.stepNumber} validation result:`, validation.message);
    } catch (err) {
      logger.error(`Error in AI Workflow step ${step.stepNumber}: ${err.message}`);
      memory.recordRetry(step.name, err.message);
      planner.updateStepStatus(plan, step.stepNumber, 'FAILED', err.message);
      break;
    }
  }

  const duration = Date.now() - t0;
  const summary = planner.getPlanSummary(plan);

  const report = {
    goal,
    status: summary.isFinished ? 'COMPLETED' : 'FAILED',
    plan,
    summary,
    memory: memory.getSummary(),
    duration,
    timestamp: new Date().toISOString(),
  };

  // Write report to workflowReport.json
  const reportPath = path.resolve(__dirname, '../../workflowReport.json');
  try {
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');
  } catch (_) {}

  return report;
}

module.exports = {
  runAIWorkflow,
};
