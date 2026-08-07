'use strict';

const browserManager = require('../browser/browserManager');
const browserProvider = require('../browser/browserProvider');
const browserProfiles = require('../browser/browserProfiles');
const providerManager = require('../providers/providerManager');
const aiOrchestrator = require('../providers/aiOrchestrator');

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
  const cb = browserManager.getCurrentBrowser();
  const cp = browserManager.getCurrentProfile();

  const warnings = [];
  const recommendations = [];
  let healthScore = 100;

  if (!state.browserRunning) {
    healthScore -= 40;
    warnings.push('Browser is not currently running.');
    recommendations.push('Invoke browser_launch() or browser_goto() to start browser.');
  } else if (!state.pageOpen) {
    healthScore -= 20;
    warnings.push('No active page is open.');
    recommendations.push('Navigate to a URL using browser_goto().');
  }

  if (state.paused) {
    healthScore -= 15;
    warnings.push(`Workflow paused by human intervention: ${state.pauseReason || 'Unknown reason'}`);
    recommendations.push('Invoke browser_resume() after human intervention is resolved.');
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
    currentBrowser: cb.id,
    browserExecutable: cb.executablePath,
    browserProfile: cp,
    browserMode: browserManager.getBrowserMode(),
    browserVersion: '1.0.0',
    runningBrowser: state.browserRunning ? cb.name : null,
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
  const cb = browserManager.getCurrentBrowser();
  const cp = browserManager.getCurrentProfile();
  const bState = browserManager.getState();

  return {
    agentVersion: '1.0.0',
    mcpSdkVersion: '^1.30.0',
    playwrightVersion: '^1.62.1',
    nodeVersion: process.version,
    platform: process.platform,
    architecture: process.arch,
    supportsVisibleMode: true,
    supportsHeadlessMode: true,
    supportsProfiles: true,
    supportsPersistentSessions: true,
    currentBrowserMode: browserManager.getBrowserMode(),
    currentBrowser: cb.id,
    currentProfile: cp,
    installedBrowsers: browserProvider.detectInstalledBrowsers(),
    supportedBrowsers: browserProvider.getSupportedBrowsers(),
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
      'browser_intervention',
      'browser_start_trace',
      'browser_stop_trace',
      'browser_save_storage_state',
      'browser_load_storage_state',
      'browser_start_video_recording',
      'browser_stop_video_recording',
      'browser_inspect_attributes',
      'browser_execute_code',
      'browser_recover_locator',
      'browser_assert',
      'browser_collect_evidence',
      'browser_select_provider',
    ],
    supportedFeatures: [
      'autoScroll',
      'transientRetries',
      'humanPauseEngine',
      'fileTransfers',
      'reusableWorkflowEngine',
      'readOnlyMemory',
      'selfDiagnostics',
      'browserProviderLayer',
      'persistentUserProfiles',
      'interventionDetectionEngine',
      'playwrightCliTracing',
      'playwrightCliStorageState',
      'playwrightCliVideoRecording',
      'playwrightCliElementInspection',
      'playwrightCliCodeExecution',
      'selfHealingLocatorEngine',
      'smartAssertionEngine',
      'testEvidenceEngine',
      'aiProviderArchitecture',
    ],
    assertionEngine: {
      assertionEngineVersion: '1.0.0',
      supportedAssertions: [
        'text', 'visible', 'hidden', 'enabled', 'disabled',
        'checked', 'unchecked', 'value', 'url', 'title',
        'count', 'attribute', 'css',
      ],
      retryEnabled: true,
      retryTimeoutMs: 2000,
      totalAssertions: bState.assertionStatistics ? bState.assertionStatistics.totalAssertions : 0,
      passedAssertions: bState.assertionStatistics ? bState.assertionStatistics.passedAssertions : 0,
      failedAssertions: bState.assertionStatistics ? bState.assertionStatistics.failedAssertions : 0,
    },
    evidenceEngine: {
      totalEvidenceCollected: bState.evidenceCount || 0,
      lastEvidenceTimestamp: bState.lastEvidence ? bState.lastEvidence.metadata.timestamp : null,
    },
    providerArchitecture: {
      registeredProviders: providerManager.getRegisteredProviders(),
      activeProvider: providerManager.getActiveProviderName(),
      providerStatistics: providerManager.getStatistics(),
      openaiProvider: (providerManager.getProvider('openai') && providerManager.getProvider('openai').getTelemetry)
        ? providerManager.getProvider('openai').getTelemetry()
        : null,
      claudeProvider: (providerManager.getProvider('claude') && providerManager.getProvider('claude').getTelemetry)
        ? providerManager.getProvider('claude').getTelemetry()
        : null,
      geminiProvider: (providerManager.getProvider('gemini') && providerManager.getProvider('gemini').getTelemetry)
        ? providerManager.getProvider('gemini').getTelemetry()
        : null,
    },
    orchestrator: aiOrchestrator.getDiagnostics(),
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
