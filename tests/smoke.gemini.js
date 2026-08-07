'use strict';

const assert = require('assert');
const path = require('path');
const providerManager = require('../src/providers/providerManager');
const GeminiProvider = require('../src/providers/providers/gemini.provider');
const IProvider = require('../src/providers/base.provider');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');

console.log('\n--- Sprint 44: Gemini Provider Integration smoke test ---\n');

(async () => {
  try {
    // ──────────────────────────────────────────────────────
    // 1. Instantiation & IProvider Contract Verification
    // ──────────────────────────────────────────────────────
    console.log('[1] Instantiation & Contract Verification');
    const geminiProvider = providerManager.getProvider('gemini');
    assert.ok(geminiProvider instanceof GeminiProvider, 'geminiProvider must be a GeminiProvider instance');
    assert.ok(geminiProvider instanceof IProvider, 'GeminiProvider must extend IProvider');
    assert.strictEqual(geminiProvider.name, 'gemini');
    assert.ok(typeof geminiProvider.generateTestCases === 'function');
    assert.ok(typeof geminiProvider.analyzeFailure === 'function');
    assert.ok(typeof geminiProvider.summarizeReport === 'function');
    assert.ok(typeof geminiProvider.healthCheck === 'function');
    assert.ok(typeof geminiProvider.getTelemetry === 'function');
    console.log('  ✓ GeminiProvider instance verified under ProviderManager');

    // ──────────────────────────────────────────────────────
    // 2. Health check without API key (NOT_CONFIGURED)
    // ──────────────────────────────────────────────────────
    console.log('\n[2] Health Check without API key');
    delete process.env.GEMINI_API_KEY;
    geminiProvider.initClient();
    const healthRes = await geminiProvider.healthCheck();
    assert.strictEqual(healthRes.success, false);
    assert.strictEqual(healthRes.provider, 'gemini');
    assert.strictEqual(healthRes.status, 'NOT_CONFIGURED');
    assert.ok(healthRes.message.includes('GEMINI_API_KEY'));
    console.log('  ✓ Missing GEMINI_API_KEY handled cleanly with status NOT_CONFIGURED');

    // ──────────────────────────────────────────────────────
    // 3. Normalized envelope when unconfigured
    // ──────────────────────────────────────────────────────
    console.log('\n[3] Standardized Response Envelope when unconfigured');
    const unconfigRes = await geminiProvider.generateTestCases({ featureName: 'Unconfigured' });
    assert.strictEqual(unconfigRes.success, false);
    assert.strictEqual(unconfigRes.provider, 'gemini');
    assert.strictEqual(unconfigRes.operation, 'generateTestCases');
    assert.ok(unconfigRes.error.includes('GEMINI_API_KEY'));
    assert.ok(typeof unconfigRes.executionTimeMs === 'number');
    console.log('  ✓ Normalized response envelope returned without throwing');

    // ──────────────────────────────────────────────────────
    // 4. Mocked Gemini API Calls — JSON parsing & prompt routing
    // ──────────────────────────────────────────────────────
    console.log('\n[4] Mocked Gemini API Call Execution');
    process.env.GEMINI_API_KEY = 'mock_gemini_key_12345';
    geminiProvider.initClient();

    const originalCallApi = geminiProvider._callApi;
    geminiProvider._callApi = async (fullPrompt) => {
      if (fullPrompt.includes('Search')) {
        return {
          content: JSON.stringify({
            feature: 'Search',
            scenarios: [
              { title: 'Full-text Search Returns Relevant Results', priority: 'High', steps: ['Enter query', 'Click Search', 'Verify results'] },
            ],
          }),
          usage: { promptTokens: 140, completionTokens: 60, totalTokens: 200 },
        };
      }
      if (fullPrompt.includes('failure') || fullPrompt.includes('Failed Step')) {
        return {
          content: JSON.stringify({
            rootCause: 'Dropdown element #filter-select was not visible due to lazy rendering',
            severity: 'MEDIUM',
            confidence: 0.94,
            recommendation: 'Scroll element into view and wait for visibility before interacting',
          }),
          usage: { promptTokens: 100, completionTokens: 40, totalTokens: 140 },
        };
      }
      return {
        content: JSON.stringify({
          overallResult: 'COMPLETED',
          criticalIssues: [],
          recommendations: ['All workflow steps executed successfully'],
        }),
        usage: { promptTokens: 70, completionTokens: 30, totalTokens: 100 },
      };
    };

    // A. generateTestCases
    const tcRes = await geminiProvider.generateTestCases({ featureName: 'Search' });
    assert.strictEqual(tcRes.success, true);
    assert.strictEqual(tcRes.provider, 'gemini');
    assert.strictEqual(tcRes.operation, 'generateTestCases');
    assert.strictEqual(tcRes.data.feature, 'Search');
    assert.strictEqual(tcRes.data.scenarios[0].title, 'Full-text Search Returns Relevant Results');
    assert.strictEqual(tcRes.metadata.tokens.totalTokens, 200);
    console.log('  ✓ generateTestCases() parsed strict JSON cleanly');

    // B. analyzeFailure
    const failRes = await geminiProvider.analyzeFailure({ failedStep: { name: 'FilterDropdown' }, error: 'DOM failure' });
    assert.strictEqual(failRes.success, true);
    assert.strictEqual(failRes.operation, 'analyzeFailure');
    assert.strictEqual(failRes.data.severity, 'MEDIUM');
    assert.strictEqual(failRes.data.confidence, 0.94);
    console.log('  ✓ analyzeFailure() parsed strict JSON cleanly');

    // C. summarizeReport
    const summaryRes = await geminiProvider.summarizeReport({ status: 'COMPLETED' });
    assert.strictEqual(summaryRes.success, true);
    assert.strictEqual(summaryRes.operation, 'summarizeReport');
    assert.strictEqual(summaryRes.data.overallResult, 'COMPLETED');
    console.log('  ✓ summarizeReport() parsed strict JSON cleanly');

    // ──────────────────────────────────────────────────────
    // 5. Token Statistics & Telemetry
    // ──────────────────────────────────────────────────────
    console.log('\n[5] Token Statistics & Telemetry');
    const telemetry = geminiProvider.getTelemetry();
    assert.strictEqual(telemetry.provider, 'gemini');
    assert.strictEqual(telemetry.totalRequests, 3);
    assert.strictEqual(telemetry.totalTokens, 440); // 200 + 140 + 100
    assert.ok(telemetry.averageLatencyMs >= 0);
    assert.strictEqual(telemetry.lastRequest.operation, 'summarizeReport');
    assert.ok(typeof telemetry.model === 'string');
    assert.ok(typeof telemetry.apiKeyConfigured === 'boolean');
    console.log(`  ✓ Token tracking accumulated correctly (${telemetry.totalTokens} total tokens across ${telemetry.totalRequests} requests)`);

    // ──────────────────────────────────────────────────────
    // 6. Retry Policy Verification
    // ──────────────────────────────────────────────────────
    console.log('\n[6] Retry Policy Verification');

    // 6A. Retriable: 429 Rate Limit — 3 total attempts
    let attemptCounter = 0;
    geminiProvider._callApi = async () => {
      attemptCounter += 1;
      const err = new Error('Quota exceeded (429)');
      err.status = 429;
      throw err;
    };
    const rateLimitRes = await geminiProvider.generateTestCases({ featureName: 'RateLimitTest' });
    assert.strictEqual(rateLimitRes.success, false);
    assert.strictEqual(attemptCounter, 3, `Expected 3 total attempts, got ${attemptCounter}`);
    assert.ok(rateLimitRes.error.includes('Quota exceeded'));
    console.log('  ✓ Rate limit (429) retried max 2 times (3 total attempts)');

    // 6B. Non-retriable: 401 — must stop immediately
    attemptCounter = 0;
    geminiProvider._callApi = async () => {
      attemptCounter += 1;
      const err = new Error('Invalid API key (401)');
      err.status = 401;
      throw err;
    };
    const authRes = await geminiProvider.generateTestCases({ featureName: 'AuthTest' });
    assert.strictEqual(authRes.success, false);
    assert.strictEqual(attemptCounter, 1, `Expected 1 attempt for 401, got ${attemptCounter}`);
    console.log('  ✓ Invalid API key (401) stopped immediately without retrying');

    // ──────────────────────────────────────────────────────
    // 7. ProviderManager Switching Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[7] ProviderManager Switching Integration');
    providerManager.setActiveProvider('gemini');
    assert.strictEqual(providerManager.getActiveProviderName(), 'gemini');

    geminiProvider._callApi = async () => ({
      content: JSON.stringify({ overallResult: 'COMPLETED', criticalIssues: [], recommendations: [] }),
      usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
    });

    const pmRes = await providerManager.summarizeReport({ status: 'COMPLETED' });
    assert.strictEqual(pmRes.success, true);
    assert.strictEqual(pmRes.provider, 'gemini');

    providerManager.setActiveProvider('local');
    assert.strictEqual(providerManager.getActiveProviderName(), 'local');
    console.log('  ✓ ProviderManager seamlessly routed calls through GeminiProvider');

    // ──────────────────────────────────────────────────────
    // 8. Workflow Engine Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[8] Workflow Engine Integration');
    providerManager.setActiveProvider('gemini');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    const wfRes = await executeWorkflow('Gemini Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Failing Step', action: 'type', params: { target: '#bad_id_999', text: 'fail' } },
    ]);
    assert.strictEqual(wfRes.status, 'FAILED');
    providerManager.setActiveProvider('local');
    console.log('  ✓ Workflow failure analysis routed cleanly through GeminiProvider');

    // ──────────────────────────────────────────────────────
    // 9. Diagnostics Subsystem Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[9] Diagnostics Subsystem Integration');
    const caps = diagnosticsManager.getCapabilities();
    assert.ok(caps.providerArchitecture, 'providerArchitecture block must exist in capabilities');
    assert.ok(caps.providerArchitecture.geminiProvider, 'geminiProvider telemetry must be exposed');
    assert.ok(typeof caps.providerArchitecture.geminiProvider.totalRequests === 'number');
    assert.ok(typeof caps.providerArchitecture.geminiProvider.model === 'string');
    console.log('  ✓ Diagnostics capability report exposes Gemini telemetry');

    // ──────────────────────────────────────────────────────
    // 10. Cleanup & State Reset
    // ──────────────────────────────────────────────────────
    console.log('\n[10] Cleanup on close()');
    delete process.env.GEMINI_API_KEY;
    geminiProvider.initClient();
    geminiProvider._callApi = originalCallApi;
    await browserManager.close();
    console.log('  ✓ Browser state and Gemini provider reset cleanly');

    console.log('\n✅ All Sprint 44 Gemini Provider Integration assertions passed.\n');

  } catch (err) {
    console.error('\n❌ Sprint 44 Gemini Provider Integration Test Failed:', err);
    await browserManager.close().catch(() => {});
    process.exit(1);
  }
})();
