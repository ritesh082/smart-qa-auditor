'use strict';

const providerManager = require('./providerManager');
const logger = require('../utils/logger');

/**
 * AIOrchestrator: Intelligent Provider Routing & Decision Layer.
 * Acts as the orchestration middleware between Workflow Engine and ProviderManager.
 *
 * Key Capabilities:
 *  - Capability-based provider routing
 *  - Automatic multi-provider failover
 *  - Health & latency monitoring
 *  - Cost-aware and performance-aware routing strategies
 *  - Comprehensive telemetry, metrics, and decision history
 */

const DEFAULT_CAPABILITIES = {
  openai: {
    generateTestCases: true,
    analyzeFailure: true,
    summarizeReport: true,
  },
  claude: {
    generateTestCases: true,
    analyzeFailure: true,
    summarizeReport: true,
  },
  gemini: {
    generateTestCases: true,
    analyzeFailure: true,
    summarizeReport: true,
  },
  local: {
    generateTestCases: false,
    analyzeFailure: true,
    summarizeReport: false,
  },
};

const DEFAULT_COST_RANKING = ['local', 'gemini', 'openai', 'claude'];
const DEFAULT_FAILOVER_ORDER = ['openai', 'claude', 'gemini', 'local'];

class AIOrchestrator {
  constructor() {
    this.capabilities = JSON.parse(JSON.stringify(DEFAULT_CAPABILITIES));
    this.routingStrategy = 'smart'; // 'smart' | 'cost' | 'latency' | 'health' | 'explicit'
    this.failoverOrder = [...DEFAULT_FAILOVER_ORDER];
    this.operationRoutes = {
      generateTestCases: 'openai',
      analyzeFailure: 'claude',
      summarizeReport: 'gemini',
    };

    // State Tracking
    this.lastProvider = null;
    this.lastFailover = null;
    this.lastDecision = null;
    this.routingHistory = []; // Capped at 100 entries

    // Metrics
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalLatencyMs: 0,
      averageLatencyMs: 0,
      providerUsage: {},
      providerFailures: {},
      providerSwitches: 0,
      fallbackCount: 0,
    };

    this._initMetrics();
  }

  _initMetrics() {
    const registered = providerManager.getRegisteredProviders();
    registered.forEach((name) => {
      if (this.metrics.providerUsage[name] === undefined) {
        this.metrics.providerUsage[name] = 0;
      }
      if (this.metrics.providerFailures[name] === undefined) {
        this.metrics.providerFailures[name] = 0;
      }
    });
  }

  // ──────────────────────────────────────────────────────────
  // Capability Registry Management
  // ──────────────────────────────────────────────────────────

  getCapabilitiesRegistry() {
    return JSON.parse(JSON.stringify(this.capabilities));
  }

  setCapability(providerName, capability, value) {
    if (!providerName || typeof providerName !== 'string') return false;
    const key = providerName.toLowerCase();
    if (!this.capabilities[key]) {
      this.capabilities[key] = {};
    }
    this.capabilities[key][capability] = Boolean(value);
    return true;
  }

  hasCapability(providerName, operation) {
    if (!providerName || !operation) return false;
    const key = providerName.toLowerCase();
    const pCaps = this.capabilities[key];
    if (!pCaps) return false;
    return Boolean(pCaps[operation]);
  }

  getCapableProviders(operation) {
    if (!operation || typeof operation !== 'string') return [];
    const registered = providerManager.getRegisteredProviders();
    return registered.filter((pName) => this.hasCapability(pName, operation));
  }

  // ──────────────────────────────────────────────────────────
  // Configuration & Routing Policy
  // ──────────────────────────────────────────────────────────

  setRoutingStrategy(strategy) {
    const valid = ['smart', 'cost', 'latency', 'health', 'explicit'];
    if (!valid.includes(strategy)) {
      throw new Error(`Invalid routing strategy "${strategy}". Allowed: ${valid.join(', ')}`);
    }
    this.routingStrategy = strategy;
    return true;
  }

  getRoutingStrategy() {
    return this.routingStrategy;
  }

  setOperationRoute(operation, providerName) {
    if (!operation || !providerName) return false;
    this.operationRoutes[operation] = providerName.toLowerCase();
    return true;
  }

  setFailoverOrder(orderArray) {
    if (!Array.isArray(orderArray) || orderArray.length === 0) {
      throw new Error('Failover order must be a non-empty array of provider names');
    }
    this.failoverOrder = orderArray.map((p) => String(p).toLowerCase());
    return true;
  }

  getFailoverOrder() {
    return [...this.failoverOrder];
  }

  // ──────────────────────────────────────────────────────────
  // Provider Selection Logic
  // ──────────────────────────────────────────────────────────

  selectCandidateChain(operation, options = {}) {
    const capable = this.getCapableProviders(operation);
    if (capable.length === 0) {
      return [];
    }

    // 1. Explicit provider override requested
    if (options.provider) {
      const explicitKey = String(options.provider).toLowerCase();
      if (this.hasCapability(explicitKey, operation)) {
        const remaining = capable.filter((p) => p !== explicitKey);
        return [explicitKey, ...this._sortCandidates(remaining, options)];
      }
    }

    // 2. Routing based on strategy
    const strategy = options.strategy || this.routingStrategy;
    let ordered = [];

    switch (strategy) {
      case 'cost':
        ordered = [...DEFAULT_COST_RANKING].filter((p) => capable.includes(p));
        // Add any capable providers not in DEFAULT_COST_RANKING at the end
        capable.forEach((p) => {
          if (!ordered.includes(p)) ordered.push(p);
        });
        break;

      case 'latency':
        ordered = this._sortByLatency(capable);
        break;

      case 'health':
        ordered = this._sortByHealth(capable);
        break;

      case 'explicit': {
        const active = providerManager.getActiveProviderName();
        if (capable.includes(active)) {
          ordered = [active, ...capable.filter((p) => p !== active)];
        } else {
          ordered = [...capable];
        }
        break;
      }

      case 'smart':
      default: {
        // Check if there is an operation-specific default route
        const preferred = this.operationRoutes[operation];
        if (preferred && capable.includes(preferred)) {
          const rest = capable.filter((p) => p !== preferred);
          ordered = [preferred, ...this._sortCandidates(rest, options)];
        } else {
          ordered = this._sortCandidates(capable, options);
        }
        break;
      }
    }

    return ordered;
  }

  _sortCandidates(candidates, options = {}) {
    // Order candidates by configured failover order preference, prioritizing health
    const orderMap = {};
    this.failoverOrder.forEach((p, idx) => { orderMap[p] = idx; });

    return [...candidates].sort((a, b) => {
      const rankA = orderMap[a] !== undefined ? orderMap[a] : 99;
      const rankB = orderMap[b] !== undefined ? orderMap[b] : 99;
      return rankA - rankB;
    });
  }

  _sortByLatency(candidates) {
    const stats = providerManager.getStatistics();
    return [...candidates].sort((a, b) => {
      const instanceA = providerManager.getProvider(a);
      const instanceB = providerManager.getProvider(b);
      const latA = instanceA?.getTelemetry?.()?.averageLatencyMs || 0;
      const latB = instanceB?.getTelemetry?.()?.averageLatencyMs || 0;
      return latA - latB;
    });
  }

  _sortByHealth(candidates) {
    return [...candidates].sort((a, b) => {
      const pA = providerManager.getProvider(a);
      const pB = providerManager.getProvider(b);
      const isConfiguredA = pA?.apiKey ? 1 : 0;
      const isConfiguredB = pB?.apiKey ? 1 : 0;
      return isConfiguredB - isConfiguredA;
    });
  }

  // ──────────────────────────────────────────────────────────
  // Core Execution & Intelligent Failover
  // ──────────────────────────────────────────────────────────

  async generateTestCases(params = {}, options = {}) {
    return this.executeRequest('generateTestCases', params, options);
  }

  async analyzeFailure(params = {}, options = {}) {
    return this.executeRequest('analyzeFailure', params, options);
  }

  async summarizeReport(params = {}, options = {}) {
    return this.executeRequest('summarizeReport', params, options);
  }

  async healthCheck(name = null) {
    if (name) {
      const p = providerManager.getProvider(name);
      if (!p) {
        return {
          provider: name,
          status: 'OFFLINE',
          message: `Unknown provider "${name}"`,
        };
      }
      return p.healthCheck();
    }

    const healthMap = await providerManager.getProviderHealth();
    return {
      orchestrator: 'HEALTHY',
      strategy: this.routingStrategy,
      providers: healthMap,
    };
  }

  async executeRequest(operation, params = {}, options = {}) {
    const startTime = Date.now();
    this.metrics.totalRequests += 1;

    // Capability check
    const candidateChain = this.selectCandidateChain(operation, options);

    if (candidateChain.length === 0) {
      const durationMs = Date.now() - startTime;
      this.metrics.failedRequests += 1;
      const errorMsg = `No capable provider found for capability "${operation}"`;

      const errResponse = {
        success: false,
        provider: null,
        operation,
        data: null,
        metadata: { routingStrategy: this.routingStrategy },
        executionTimeMs: durationMs,
        error: errorMsg,
      };

      this._recordDecision(operation, null, candidateChain, false, errorMsg, durationMs);
      return errResponse;
    }

    let lastError = null;
    let selectedProvider = null;
    let finalResponse = null;

    for (let i = 0; i < candidateChain.length; i++) {
      const pName = candidateChain[i];
      const isFailoverAttempt = i > 0;

      if (isFailoverAttempt) {
        this.metrics.fallbackCount += 1;
        this.metrics.providerSwitches += 1;
        this.lastFailover = {
          timestamp: new Date().toISOString(),
          operation,
          fromProvider: candidateChain[i - 1],
          toProvider: pName,
          reason: lastError || 'Primary provider execution failed',
        };
        logger.warn(`[AIOrchestrator] Failover triggered: ${candidateChain[i - 1]} → ${pName} for operation "${operation}"`);
      }

      selectedProvider = pName;
      this.metrics.providerUsage[pName] = (this.metrics.providerUsage[pName] || 0) + 1;

      // Temporary active provider switch in ProviderManager
      const prevActive = providerManager.getActiveProviderName();
      providerManager.setActiveProvider(pName);

      try {
        const providerInstance = providerManager.getProvider(pName);
        if (!providerInstance || typeof providerInstance[operation] !== 'function') {
          throw new Error(`Provider "${pName}" does not implement operation "${operation}"`);
        }

        const res = await providerInstance[operation](params);

        if (res && res.success) {
          finalResponse = res;
          break;
        } else {
          lastError = res?.error || `Provider "${pName}" returned success: false`;
          this.metrics.providerFailures[pName] = (this.metrics.providerFailures[pName] || 0) + 1;
        }
      } catch (err) {
        lastError = err.message || String(err);
        this.metrics.providerFailures[pName] = (this.metrics.providerFailures[pName] || 0) + 1;
      }
    }

    const durationMs = Date.now() - startTime;
    this.metrics.totalLatencyMs += durationMs;
    this.metrics.averageLatencyMs = Math.round(this.metrics.totalLatencyMs / this.metrics.totalRequests);

    if (finalResponse && finalResponse.success) {
      this.metrics.successfulRequests += 1;
      this.lastProvider = selectedProvider;
      this._recordDecision(operation, selectedProvider, candidateChain, true, null, durationMs);
      return finalResponse;
    } else {
      this.metrics.failedRequests += 1;
      const errorResponse = {
        success: false,
        provider: selectedProvider,
        operation,
        data: null,
        metadata: {
          failoverChainTried: candidateChain,
          routingStrategy: this.routingStrategy,
        },
        executionTimeMs: durationMs,
        error: lastError || `All candidate providers failed for operation "${operation}"`,
      };

      this._recordDecision(operation, selectedProvider, candidateChain, false, errorResponse.error, durationMs);
      return errorResponse;
    }
  }

  _recordDecision(operation, provider, chain, success, error, durationMs) {
    const decision = {
      timestamp: new Date().toISOString(),
      operation,
      selectedProvider: provider,
      strategy: this.routingStrategy,
      failoverChain: chain,
      success,
      error,
      durationMs,
    };

    this.lastDecision = decision;
    this.routingHistory.push(decision);
    if (this.routingHistory.length > 100) {
      this.routingHistory.shift();
    }
  }

  // ──────────────────────────────────────────────────────────
  // Monitoring, Telemetry, and Diagnostics
  // ──────────────────────────────────────────────────────────

  getHealthStatus() {
    const registered = providerManager.getRegisteredProviders();
    const healthMap = {};
    registered.forEach((name) => {
      const p = providerManager.getProvider(name);
      if (!p) {
        healthMap[name] = 'OFFLINE';
      } else if (p.apiKey === null && name !== 'local') {
        healthMap[name] = 'NOT_CONFIGURED';
      } else {
        const failCount = this.metrics.providerFailures[name] || 0;
        healthMap[name] = failCount > 2 ? 'DEGRADED' : 'HEALTHY';
      }
    });
    return healthMap;
  }

  getProviderRanking() {
    const registered = providerManager.getRegisteredProviders();
    const healthMap = this.getHealthStatus();

    return [...registered].sort((a, b) => {
      // 1. Rank by Health Status
      const statusWeight = { HEALTHY: 3, DEGRADED: 2, NOT_CONFIGURED: 1, OFFLINE: 0 };
      const weightA = statusWeight[healthMap[a]] || 0;
      const weightB = statusWeight[healthMap[b]] || 0;
      if (weightA !== weightB) return weightB - weightA;

      // 2. Rank by Latency
      const pA = providerManager.getProvider(a);
      const pB = providerManager.getProvider(b);
      const latA = pA?.getTelemetry?.()?.averageLatencyMs || 0;
      const latB = pB?.getTelemetry?.()?.averageLatencyMs || 0;
      return latA - latB;
    });
  }

  getMetrics() {
    return {
      totalRequests: this.metrics.totalRequests,
      successfulRequests: this.metrics.successfulRequests,
      failedRequests: this.metrics.failedRequests,
      averageLatency: this.metrics.averageLatencyMs,
      providerUsage: { ...this.metrics.providerUsage },
      providerFailures: { ...this.metrics.providerFailures },
      providerSwitches: this.metrics.providerSwitches,
      fallbackCount: this.metrics.fallbackCount,
    };
  }

  getState() {
    return {
      lastProvider: this.lastProvider,
      lastFailover: this.lastFailover ? { ...this.lastFailover } : null,
      lastDecision: this.lastDecision ? { ...this.lastDecision } : null,
      routingHistoryCount: this.routingHistory.length,
      providerStatistics: providerManager.getStatistics(),
    };
  }

  getDiagnostics() {
    return {
      version: '1.0.0',
      strategy: this.routingStrategy,
      failoverOrder: this.getFailoverOrder(),
      providerRanking: this.getProviderRanking(),
      providerHealth: this.getHealthStatus(),
      providerCapabilities: this.getCapabilitiesRegistry(),
      providerMetrics: this.getMetrics(),
      state: this.getState(),
    };
  }

  resetState() {
    this.capabilities = JSON.parse(JSON.stringify(DEFAULT_CAPABILITIES));
    this.routingStrategy = 'smart';
    this.failoverOrder = [...DEFAULT_FAILOVER_ORDER];
    this.lastProvider = null;
    this.lastFailover = null;
    this.lastDecision = null;
    this.routingHistory.length = 0;
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalLatencyMs: 0,
      averageLatencyMs: 0,
      providerUsage: {},
      providerFailures: {},
      providerSwitches: 0,
      fallbackCount: 0,
    };
    this._initMetrics();
  }
}

// Singleton export
const aiOrchestrator = new AIOrchestrator();
aiOrchestrator.AIOrchestrator = AIOrchestrator;

module.exports = aiOrchestrator;
