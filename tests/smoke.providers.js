'use strict';

const assert = require('assert');
const path = require('path');
const providerManager = require('../src/providers/providerManager');
const IProvider = require('../src/providers/base.provider');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');

(async () => {
  console.log('\n--- Sprint 41: AI Provider Architecture Foundation smoke test ---\n');

  try {
    // 1. Initial Registration Audit
    console.log('[1] Initial Provider Registration');
    const registered = providerManager.getRegisteredProviders();
    assert.deepStrictEqual(registered, ['local', 'openai', 'claude', 'gemini']);
    assert.strictEqual(providerManager.getActiveProviderName(), 'local');
    console.log('  ✓ Initial 4 providers registered: local, openai, claude, gemini');

    // 2. Custom Provider Registration
    console.log('\n[2] Custom Provider Registration');
    class MockCustomProvider extends IProvider {
      constructor() { super('custom'); }
      async generateTestCases() { return { success: true, provider: 'custom' }; }
      async healthCheck() { return { provider: 'custom', status: 'HEALTHY', message: 'Ready' }; }
    }
    providerManager.registerProvider('custom', new MockCustomProvider());
    assert.ok(providerManager.getRegisteredProviders().includes('custom'));
    console.log('  ✓ Custom provider registered successfully');

    // 3. Provider Selection & Switching
    console.log('\n[3] Provider Selection & Switching');
    providerManager.setActiveProvider('openai');
    assert.strictEqual(providerManager.getActiveProviderName(), 'openai');
    providerManager.setActiveProvider('claude');
    assert.strictEqual(providerManager.getActiveProviderName(), 'claude');
    providerManager.setActiveProvider('local');
    assert.strictEqual(providerManager.getActiveProviderName(), 'local');
    console.log('  ✓ Provider switching verified');

    // 4. Unknown Provider Rejection
    console.log('\n[4] Unknown Provider Handling');
    assert.throws(() => {
      providerManager.setActiveProvider('non_existent_provider_xyz');
    }, /Unknown provider "non_existent_provider_xyz"/);
    console.log('  ✓ Unknown provider cleanly rejected with descriptive error');

    // 5. Health Check Audit
    console.log('\n[5] Health Check Audit');
    const healthMap = await providerManager.getProviderHealth();
    assert.strictEqual(healthMap.local.status, 'HEALTHY');
    assert.strictEqual(healthMap.openai.status, 'NOT_CONFIGURED');
    assert.strictEqual(healthMap.claude.status, 'NOT_CONFIGURED');
    assert.strictEqual(healthMap.gemini.status, 'NOT_CONFIGURED');
    console.log('  ✓ Health checks verified for all providers');

    // 6. Local Provider Execution
    console.log('\n[6] Local Provider Execution');
    const tcRes = await providerManager.generateTestCases({ topic: 'Authentication' });
    assert.strictEqual(tcRes.success, true);
    assert.strictEqual(tcRes.provider, 'local');
    assert.ok(tcRes.testCases.length >= 3);

    const failAnalysis = await providerManager.analyzeFailure({ error: 'Timeout waiting for #submit' });
    assert.strictEqual(failAnalysis.success, true);
    assert.strictEqual(failAnalysis.provider, 'local');

    const summary = await providerManager.summarizeReport({ status: 'COMPLETED', stepsCompleted: 5 });
    assert.strictEqual(summary.success, true);
    assert.strictEqual(summary.provider, 'local');
    console.log('  ✓ Local provider test case generation, failure analysis, and report summary passed');

    // 7. Placeholder Provider Execution
    console.log('\n[7] Placeholder Provider Execution (no API calls)');
    providerManager.setActiveProvider('openai');
    const openaiRes = await providerManager.generateTestCases();
    assert.strictEqual(openaiRes.success, false);
    assert.strictEqual(openaiRes.provider, 'openai');
    // OpenAI is now a real implementation — without API key, returns structured error
    assert.ok(openaiRes.error !== null && openaiRes.error !== undefined);

    providerManager.setActiveProvider('claude');
    const claudeRes = await providerManager.generateTestCases();
    assert.strictEqual(claudeRes.success, false);
    assert.strictEqual(claudeRes.provider, 'claude');

    providerManager.setActiveProvider('local');
    console.log('  ✓ Architecture placeholders execute safely without API calls');

    // 8. Workflow Engine Integration
    console.log('\n[8] Workflow Engine Integration');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    const wfRes = await executeWorkflow('Provider Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Failing Step', action: 'type', params: { target: '#bad_id_999', text: 'fail' } },
    ]);
    assert.strictEqual(wfRes.status, 'FAILED');
    assert.ok(providerManager.getStatistics().totalCalls > 0);
    console.log('  ✓ Workflow engine integrated cleanly with ProviderManager');

    // 9. Diagnostics Subsystem Integration
    console.log('\n[9] Diagnostics Subsystem Integration');
    const capabilities = diagnosticsManager.getCapabilities();
    assert.ok(capabilities.availableTools.includes('browser_select_provider'));
    assert.ok(capabilities.supportedFeatures.includes('aiProviderArchitecture'));
    assert.ok(capabilities.providerArchitecture !== undefined);
    assert.strictEqual(capabilities.providerArchitecture.activeProvider, 'local');
    console.log('  ✓ Diagnostics capabilities include provider architecture');

    // 10. State Tracking & Cleanup on close()
    console.log('\n[10] State Tracking & Cleanup');
    const bState = browserManager.getState();
    assert.strictEqual(bState.activeProvider, 'local');
    assert.ok(bState.providerStatistics.totalCalls > 0);
    assert.ok(bState.providerHistory.length > 0);

    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.activeProvider, 'local');
    assert.strictEqual(finalState.providerStatistics.totalCalls, 0);
    assert.strictEqual(finalState.providerHistory.length, 0);
    console.log('  ✓ Provider state reset cleanly on browser close()');

    console.log('\n✅ All Sprint 41 AI Provider Architecture Foundation assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 41 AI Provider Architecture Test Failed:', err);
    process.exit(1);
  }
})();
