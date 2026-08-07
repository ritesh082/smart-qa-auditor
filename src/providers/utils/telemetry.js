'use strict';

/**
 * telemetry utility.
 * Shared token tracking, latency averaging, and state management
 * for all AI providers.
 */

function createTelemetryState() {
  return {
    lastRequest: null,
    lastResponse: null,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    totalTokens: 0,
    totalRequests: 0,
    totalLatencyMs: 0,
  };
}

function recordTokenUsage(state, usage) {
  const p = usage.promptTokens || 0;
  const c = usage.completionTokens || 0;
  const t = usage.totalTokens || (p + c);
  state.totalPromptTokens += p;
  state.totalCompletionTokens += c;
  state.totalTokens += t;
}

function recordRequest(state, operation, params) {
  state.lastRequest = {
    operation,
    params,
    timestamp: new Date().toISOString(),
  };
}

function recordLatency(state, ms) {
  state.totalRequests += 1;
  state.totalLatencyMs += ms;
}

function getAverageLatency(state) {
  return state.totalRequests > 0
    ? Math.round(state.totalLatencyMs / state.totalRequests)
    : 0;
}

function buildTokenStats(state) {
  return {
    promptTokens: state.totalPromptTokens,
    completionTokens: state.totalCompletionTokens,
    totalTokens: state.totalTokens,
  };
}

function buildEnvelope(providerName, success, operation, data, extraMeta, executionTimeMs, error, state) {
  return {
    success,
    provider: providerName,
    operation,
    data,
    metadata: {
      ...extraMeta,
      tokenStats: buildTokenStats(state),
    },
    executionTimeMs,
    error,
  };
}

function buildTelemetryReport(providerName, model, apiKeyConfigured, state) {
  return {
    provider: providerName,
    model,
    apiKeyConfigured,
    totalRequests: state.totalRequests,
    promptTokens: state.totalPromptTokens,
    completionTokens: state.totalCompletionTokens,
    totalTokens: state.totalTokens,
    averageLatencyMs: getAverageLatency(state),
    lastRequest: state.lastRequest,
    lastResponse: state.lastResponse,
  };
}

function resetTelemetryState(state) {
  state.lastRequest = null;
  state.lastResponse = null;
  state.totalPromptTokens = 0;
  state.totalCompletionTokens = 0;
  state.totalTokens = 0;
  state.totalRequests = 0;
  state.totalLatencyMs = 0;
}

module.exports = {
  createTelemetryState,
  recordTokenUsage,
  recordRequest,
  recordLatency,
  getAverageLatency,
  buildTokenStats,
  buildEnvelope,
  buildTelemetryReport,
  resetTelemetryState,
};
