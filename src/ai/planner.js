/**
 * AI Planner Subsystem
 * Workflow Goal Planner & Milestone State Tracker.
 * Decomposes high-level natural language goals into structured milestone steps for Claude & execution engine.
 */

'use strict';

/**
 * Creates a milestone plan for a given goal and DOM snapshot.
 * @param {string} goal - e.g. "Apply for Software Engineer job"
 * @param {object} [snapshot] - Initial Browser Snapshot
 * @returns {{ goal: string, steps: Array<{ stepNumber: number, name: string, description: string, status: string, error?: string }>, createdAt: string }}
 */
function createPlan(goal, snapshot = null) {
  const normalizedGoal = (goal || 'Execute task').trim();

  // Basic milestone templates based on goal keywords
  let stepDefs = [];

  if (/apply|job|candidate/i.test(normalizedGoal)) {
    stepDefs = [
      { name: 'Navigate & Open Page', description: 'Ensure application page is loaded' },
      { name: 'Fill Personal Details', description: 'Complete name, email, phone input fields' },
      { name: 'Upload Resume', description: 'Attach resume file to file input' },
      { name: 'Answer Screening Questions', description: 'Complete additional form questions' },
      { name: 'Submit Application', description: 'Click final submit button and confirm' },
    ];
  } else if (/search|find|lookup/i.test(normalizedGoal)) {
    stepDefs = [
      { name: 'Navigate & Open Page', description: 'Load target search page' },
      { name: 'Enter Search Query', description: 'Type query into search input box' },
      { name: 'Submit Search', description: 'Click search button or press Enter' },
      { name: 'Inspect Results', description: 'Extract and read search results' },
    ];
  } else {
    stepDefs = [
      { name: 'Observe Page', description: 'Read DOM snapshot and inspect elements' },
      { name: 'Interact with Form', description: 'Fill fields or click elements as required' },
      { name: 'Confirm Completion', description: 'Verify state transition and finish' },
    ];
  }

  const steps = stepDefs.map((s, idx) => ({
    stepNumber: idx + 1,
    name: s.name,
    description: s.description,
    status: 'PENDING',
    error: null,
  }));

  return {
    goal: normalizedGoal,
    steps,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Updates the status of a specific step in the plan.
 * @param {object} plan
 * @param {number} stepNumber
 * @param {'PENDING'|'IN_PROGRESS'|'COMPLETED'|'FAILED'} status
 * @param {string} [error=null]
 */
function updateStepStatus(plan, stepNumber, status, error = null) {
  if (!plan || !Array.isArray(plan.steps)) return;
  const step = plan.steps.find((s) => s.stepNumber === stepNumber);
  if (step) {
    step.status = status;
    step.error = error;
  }
}

/**
 * Returns the next PENDING step in the plan.
 * @param {object} plan
 * @returns {object|null}
 */
function getNextStep(plan) {
  if (!plan || !Array.isArray(plan.steps)) return null;
  return plan.steps.find((s) => s.status === 'PENDING') || null;
}

/**
 * Returns a summary of current plan progress.
 * @param {object} plan
 * @returns {object}
 */
function getPlanSummary(plan) {
  if (!plan) {
    return { goal: null, totalSteps: 0, completedStepsCount: 0, pendingStepsCount: 0, isFinished: true };
  }

  const totalSteps = plan.steps.length;
  const completedStepsCount = plan.steps.filter((s) => s.status === 'COMPLETED').length;
  const pendingStepsCount = plan.steps.filter((s) => s.status === 'PENDING').length;
  const isFinished = completedStepsCount === totalSteps || plan.steps.some((s) => s.status === 'FAILED');

  return {
    goal: plan.goal,
    totalSteps,
    completedStepsCount,
    pendingStepsCount,
    isFinished,
  };
}

module.exports = {
  createPlan,
  updateStepStatus,
  getNextStep,
  getPlanSummary,
};
