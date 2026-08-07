'use strict';

/**
 * Base IProvider interface / abstract class for AI Providers.
 * All concrete providers must extend this class and implement its contract.
 */
class IProvider {
  constructor(name) {
    if (!name) {
      throw new Error('Provider name is required');
    }
    this.name = name.toLowerCase();
  }

  /**
   * Generates QA test cases for target params/workflow.
   * @param {object} params
   * @returns {Promise<object>}
   */
  async generateTestCases(params = {}) {
    throw new Error(`generateTestCases not implemented for provider "${this.name}"`);
  }

  /**
   * Analyzes workflow or assertion failures.
   * @param {object} params
   * @returns {Promise<object>}
   */
  async analyzeFailure(params = {}) {
    throw new Error(`analyzeFailure not implemented for provider "${this.name}"`);
  }

  /**
   * Summarizes workflow or diagnostic execution reports.
   * @param {object} params
   * @returns {Promise<object>}
   */
  async summarizeReport(params = {}) {
    throw new Error(`summarizeReport not implemented for provider "${this.name}"`);
  }

  /**
   * Performs provider health check.
   * @returns {Promise<{ provider: string, status: string, message: string }>}
   */
  async healthCheck() {
    return {
      provider: this.name,
      status: 'UNKNOWN',
      message: 'Health check not implemented',
    };
  }
}

module.exports = IProvider;
