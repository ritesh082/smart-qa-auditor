'use strict';

const IProvider = require('./base.provider');

/**
 * GeminiProvider: Architecture placeholder for Google Gemini API integration.
 * Zero HTTP requests or API calls.
 */
class GeminiProvider extends IProvider {
  constructor() {
    super('gemini');
  }

  async generateTestCases(params = {}) {
    return {
      success: false,
      provider: this.name,
      message: 'GeminiProvider placeholder - API key not configured',
      testCases: [],
      timestamp: new Date().toISOString(),
    };
  }

  async analyzeFailure(params = {}) {
    return {
      success: false,
      provider: this.name,
      message: 'GeminiProvider placeholder - API key not configured',
      analysis: null,
      timestamp: new Date().toISOString(),
    };
  }

  async summarizeReport(params = {}) {
    return {
      success: false,
      provider: this.name,
      message: 'GeminiProvider placeholder - API key not configured',
      summary: null,
      timestamp: new Date().toISOString(),
    };
  }

  async healthCheck() {
    return {
      provider: this.name,
      status: 'NOT_CONFIGURED',
      message: 'Gemini API key not configured (Architecture Placeholder)',
    };
  }
}

module.exports = GeminiProvider;
