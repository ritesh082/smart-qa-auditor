/**
 * AI Memory Subsystem
 * Maintains state history for active workflow execution:
 * visited pages, filled form fields, completed steps, action retries, and errors.
 * Prevents loop traps and duplicate actions.
 */

'use strict';

class AIMemory {
  constructor() {
    this.reset();
  }

  reset() {
    this.visitedPages = [];
    this.filledFields = new Map(); // elementId -> { label, value, timestamp }
    this.completedSteps = [];
    this.retries = new Map(); // stepName -> retryCount
    this.errors = [];
    this.startTime = new Date().toISOString();
  }

  /**
   * Records a visited page.
   * @param {{ url: string, title: string }} pageInfo
   */
  addVisitedPage({ url, title }) {
    if (!url) return;
    const exists = this.visitedPages.some((p) => p.url === url);
    if (!exists) {
      this.visitedPages.push({
        url,
        title: title || '',
        visitedAt: new Date().toISOString(),
      });
    }
  }

  /**
   * Records a filled form field to prevent duplicate typing.
   * @param {{ elementId: string, label?: string, value: string }} fieldData
   */
  addFilledField({ elementId, label = '', value }) {
    if (!elementId) return;
    this.filledFields.set(elementId, {
      elementId,
      label,
      value,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Checks if an element has already been filled with the given value.
   * @param {string} elementId
   * @returns {boolean}
   */
  isFieldFilled(elementId) {
    return this.filledFields.has(elementId);
  }

  /**
   * Records a completed workflow step.
   * @param {string} stepName
   */
  addCompletedStep(stepName) {
    if (!stepName) return;
    if (!this.completedSteps.includes(stepName)) {
      this.completedSteps.push(stepName);
    }
  }

  /**
   * Tracks retries for a failed step.
   * @param {string} stepName
   * @param {string} [error]
   * @returns {number} Current retry count for step
   */
  recordRetry(stepName, error = null) {
    const current = this.retries.get(stepName) || 0;
    const nextCount = current + 1;
    this.retries.set(stepName, nextCount);

    if (error) {
      this.errors.push({
        stepName,
        retry: nextCount,
        error,
        timestamp: new Date().toISOString(),
      });
    }

    return nextCount;
  }

  /**
   * Returns current retry count for a step.
   * @param {string} stepName
   * @returns {number}
   */
  getRetryCount(stepName) {
    return this.retries.get(stepName) || 0;
  }

  /**
   * Returns structured memory summary.
   * @returns {object}
   */
  getSummary() {
    return {
      visitedPagesCount: this.visitedPages.length,
      visitedPages: [...this.visitedPages],
      filledFieldsCount: this.filledFields.size,
      filledFields: Array.from(this.filledFields.values()),
      completedStepsCount: this.completedSteps.length,
      completedSteps: [...this.completedSteps],
      totalErrorsCount: this.errors.length,
      errors: [...this.errors],
      startTime: this.startTime,
    };
  }
}

module.exports = new AIMemory();
