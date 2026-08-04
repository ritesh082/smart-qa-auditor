'use strict';

const browserManager = require('../browser/browserManager');

/**
 * Diagnostics Subsystem
 * Exposes health metrics, runtime status, system capabilities, and versioning.
 * Does not expose internal Playwright objects or mutate state.
 */

function getHealth() {
  const state = browserManager.getState();
  const history = browserManager.getActionHistory();
  const uptime = Math.floor(process.uptime());
  const mem = process.memoryUsage();

  const warnings = [];
  const recommendations = [];
  let healthScore = 100;

  if (!state.browserRunning) {
    healthScore -= 40;
    warnings.push('Browser is not currently running.');
    recommendations.push('Invoke browser.launch() or browser.goto() to start browser.');
  } else if (!state.pageOpen) {
    healthScore -= 20;
    warnings.push('No active page is open.');
    recommendations.push('Navigate to a URL using browser.goto().');
  }

  if (state.paused) {
    healthScore -= 15;
    warnings.push(`Workflow paused by human intervention: ${state.pauseReason || 'Unknown reason'}`);
    recommendations.push('Invoke browser.resume() after human intervention is resolved.');
  }

  const heapUsedMB = Math.round(mem.heapUsed / 1024 / 1024);
  if (heapUsedMB > 500) {
    healthScore -= 20;
    warnings.push(`High process memory usage: ${heapUsedMB} MB heap used.`);
    recommendations.push('Close inactive pages or restart browser if memory continues growing.');
  }

  healthScore = Math.max(0, healthScore);

  let status = 'HEALTHY';
  if (healthScore < 50) {
    status = 'UNHEALTHY';
  } else if (healthScore < 80) {
    status = 'DEGRADED';
  }

  return {
    healthScore,
    status,
    browserState: state,
    pageState: {
      pageOpen: state.pageOpen,
      pageLoaded: state.pageLoaded,
      currentUrl: state.currentUrl,
      currentTitle: state.currentTitle,
    },
    workflowState: {
      paused: state.paused,
      pauseReason: state.pauseReason,
      actionHistoryCount: history.length,
    },
    uptime,
    memoryUsage: {
      heapUsed: mem.heapUsed,
      heapTotal: mem.heapTotal,
      rss: mem.rss,
      heapUsedMB,
    },
    warnings,
    recommendations,
  };
}

function getCapabilities() {
  return {
    agentVersion: '1.0.0',
    mcpSdkVersion: '^1.30.0',
    playwrightVersion: '^1.62.1',
    nodeVersion: process.version,
    platform: process.platform,
    architecture: process.arch,
    availableTools: [
      'browser_launch',
      'browser_goto',
      'browser_read',
      'browser_find',
      'browser_click',
      'browser_type',
      'browser_wait',
      'browser_askHuman',
      'browser_resume',
      'browser_upload',
      'browser_download',
      'browser_health',
      'browser_capabilities',
    ],
    supportedFeatures: [
      'autoScroll',
      'transientRetries',
      'humanPauseEngine',
      'fileTransfers',
      'reusableWorkflowEngine',
      'readOnlyMemory',
      'selfDiagnostics',
    ],
    supportedResources: [
      'resource://state',
      'resource://history',
      'resource://logs',
      'resource://screenshots/latest',
      'resource://downloads/latest',
      'resource://report/latest',
    ],
  };
}

module.exports = {
  getHealth,
  getCapabilities,
};
