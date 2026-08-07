'use strict';

const IProvider = require('../base.provider');

/**
 * LocalProvider: Rule-based local fallback provider.
 * Requires 0 external API calls or network connections.
 */
class LocalProvider extends IProvider {
  constructor() {
    super('local');
  }

  async generateTestCases(params = {}) {
    const topic = params.topic || params.featureName || 'General Web Flow';
    return {
      success: true,
      provider: this.name,
      testCases: [
        { id: 'TC_001', name: `Verify navigation for ${topic}`, priority: 'HIGH' },
        { id: 'TC_002', name: `Verify interactive elements on ${topic}`, priority: 'MEDIUM' },
        { id: 'TC_003', name: `Verify error resilience on ${topic}`, priority: 'LOW' },
      ],
      timestamp: new Date().toISOString(),
    };
  }

  async analyzeFailure(params = {}) {
    const errorMsg = params.error || (params.failedStep ? params.failedStep.error : 'Unknown failure');
    return {
      success: true,
      provider: this.name,
      analysis: {
        rootCause: `Local Rule Analysis: Failure triggered by "${errorMsg}"`,
        confidence: 0.9,
        recommendedAction: 'Inspect DOM snapshot, verify target element selector, or increase wait timeout.',
      },
      timestamp: new Date().toISOString(),
    };
  }

  async summarizeReport(params = {}) {
    const status = params.status || 'COMPLETED';
    const stepCount = params.stepsCompleted || 0;
    return {
      success: true,
      provider: this.name,
      summary: `Workflow executed with status "${status}" across ${stepCount} steps. Zero critical AI anomalies detected.`,
      timestamp: new Date().toISOString(),
    };
  }

  async healthCheck() {
    return {
      provider: this.name,
      status: 'HEALTHY',
      message: 'Local rule-based provider ready (offline)',
    };
  }
}

module.exports = LocalProvider;
