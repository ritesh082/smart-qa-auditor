'use strict';

const IProvider = require('./base.provider');
const LocalProvider = require('./providers/local.provider');
const OpenAIProvider = require('./providers/openai.provider');
const ClaudeProvider = require('./providers/claude.provider');
const GeminiProvider = require('./providers/gemini.provider');

/**
 * ProviderManager: Central management registry and single entry point
 * for all AI provider calls across the QA Browser Agent.
 */
class ProviderManager {
  constructor() {
    this.providers = new Map();
    this.activeProviderName = 'local';
    this.lastCall = null;
    this.history = [];
    this.stats = {
      totalCalls: 0,
      providerUsage: {},
    };

    // Register default built-in architecture providers
    this.registerProvider('local', new LocalProvider());
    this.registerProvider('openai', new OpenAIProvider());
    this.registerProvider('claude', new ClaudeProvider());
    this.registerProvider('gemini', new GeminiProvider());
  }

  /**
   * Registers a provider instance.
   * @param {string} name
   * @param {IProvider} instance
   */
  registerProvider(name, instance) {
    if (!name || typeof name !== 'string') {
      throw new Error('Provider registration requires a valid name');
    }
    if (!(instance instanceof IProvider)) {
      throw new Error(`Provider "${name}" must extend IProvider interface`);
    }
    const key = name.toLowerCase();
    this.providers.set(key, instance);
    if (this.stats.providerUsage[key] === undefined) {
      this.stats.providerUsage[key] = 0;
    }
    return true;
  }

  /**
   * Sets the active provider.
   * @param {string} name
   */
  setActiveProvider(name) {
    if (!name || typeof name !== 'string') {
      throw new Error('Provider name must be a non-empty string');
    }
    const key = name.toLowerCase();
    if (!this.providers.has(key)) {
      const available = Array.from(this.providers.keys()).join(', ');
      throw new Error(`Unknown provider "${name}". Registered providers: ${available}`);
    }
    this.activeProviderName = key;
    return true;
  }

  /**
   * Returns current active provider name.
   */
  getActiveProviderName() {
    return this.activeProviderName;
  }

  /**
   * Returns active provider instance.
   */
  getActiveProvider() {
    return this.providers.get(this.activeProviderName);
  }

  /**
   * Returns a specific provider instance by name.
   * @param {string} name
   */
  getProvider(name) {
    if (!name) return null;
    return this.providers.get(name.toLowerCase()) || null;
  }

  /**
   * Returns array of registered provider names.
   */
  getRegisteredProviders() {
    return Array.from(this.providers.keys());
  }

  /**
   * Runs healthCheck for all registered providers.
   * @returns {Promise<object>}
   */
  async getProviderHealth() {
    const healthMap = {};
    for (const [key, instance] of this.providers.entries()) {
      try {
        healthMap[key] = await instance.healthCheck();
      } catch (err) {
        healthMap[key] = { provider: key, status: 'ERROR', message: err.message };
      }
    }
    return healthMap;
  }

  /**
   * Delegates generateTestCases call to active provider.
   */
  async generateTestCases(params = {}) {
    return this.recordAndExecute('generateTestCases', params);
  }

  /**
   * Delegates analyzeFailure call to active provider.
   */
  async analyzeFailure(params = {}) {
    return this.recordAndExecute('analyzeFailure', params);
  }

  /**
   * Delegates summarizeReport call to active provider.
   */
  async summarizeReport(params = {}) {
    return this.recordAndExecute('summarizeReport', params);
  }

  /**
   * Delegates healthCheck call to active provider or specified provider.
   */
  async healthCheck(name = null) {
    const pName = name ? name.toLowerCase() : this.activeProviderName;
    const provider = this.getProvider(pName);
    if (!provider) {
      throw new Error(`Unknown provider "${name}"`);
    }
    return provider.healthCheck();
  }

  /**
   * Records execution call in statistics and history (capped at 100).
   */
  async recordAndExecute(methodName, params) {
    const provider = this.getActiveProvider();
    const providerName = this.activeProviderName;
    const startTime = Date.now();

    let result = null;
    let error = null;

    try {
      result = await provider[methodName](params);
    } catch (err) {
      error = err.message;
      result = {
        success: false,
        provider: providerName,
        error: err.message,
        timestamp: new Date().toISOString(),
      };
    }

    const durationMs = Date.now() - startTime;
    const callRecord = {
      provider: providerName,
      method: methodName,
      durationMs,
      success: result ? result.success : false,
      timestamp: new Date().toISOString(),
      error,
    };

    this.lastCall = callRecord;
    this.stats.totalCalls += 1;
    this.stats.providerUsage[providerName] = (this.stats.providerUsage[providerName] || 0) + 1;

    this.history.push(callRecord);
    if (this.history.length > 100) {
      this.history.shift();
    }

    return result;
  }

  getLastCall() {
    return this.lastCall ? { ...this.lastCall } : null;
  }

  getHistory() {
    return [...this.history];
  }

  getStatistics() {
    return {
      totalCalls: this.stats.totalCalls,
      activeProvider: this.activeProviderName,
      providerUsage: { ...this.stats.providerUsage },
    };
  }

  resetState() {
    this.activeProviderName = 'local';
    this.lastCall = null;
    this.history.length = 0;
    this.stats.totalCalls = 0;
    for (const key of this.providers.keys()) {
      this.stats.providerUsage[key] = 0;
    }
  }
}

// Export singleton instance
const providerManager = new ProviderManager();
providerManager.IProvider = IProvider;
providerManager.ProviderManager = ProviderManager;

module.exports = providerManager;
