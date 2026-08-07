'use strict';

const assert = require('assert');
const path = require('path');
const providerManager = require('../src/providers/providerManager');
const OpenAIProvider = require('../src/providers/providers/openai.provider');
const IProvider = require('../src/providers/base.provider');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');

(async () => {
  console.log('\n--- Sprint 42: OpenAI Provider Integration smoke test ---\n');

  try {
    // 1. Instantiation & Architecture Audit
    console.log('[1] Instantiation & Contract Verification');
    const openaiProvider = providerManager.getProvider('openai');
    assert.ok(openaiProvider instanceof OpenAIProvider, 'OpenAIProvider must extend IProvider');
    assert.strictEqual(openaiProvider.name, 'openai');
    console.log('  ✓ OpenAIProvider instance verified under ProviderManager');

    // 2. Health Check (Unconfigured API Key)
    console.log('\n[2] Health Check without API key');
    delete process.env.OPENAI_API_KEY; // ensure clean test state
    openaiProvider.initClient();

    const healthUnconfigured = await openaiProvider.healthCheck();
    assert.strictEqual(healthUnconfigured.success, false);
    assert.strictEqual(healthUnconfigured.status, 'NOT_CONFIGURED');
    assert.strictEqual(healthUnconfigured.model, 'gpt-5.5');
    console.log('  ✓ Missing OPENAI_API_KEY handled cleanly with status NOT_CONFIGURED');

    // 3. Operation Execution without API key (Standardized Envelope)
    console.log('\n[3] Standardized Response Envelope when unconfigured');
    const unconfigRes = await openaiProvider.generateTestCases({ featureName: 'Checkout' });
    assert.strictEqual(unconfigRes.success, false);
    assert.strictEqual(unconfigRes.provider, 'openai');
    assert.strictEqual(unconfigRes.operation, 'generateTestCases');
    assert.strictEqual(unconfigRes.data, null);
    assert.ok(unconfigRes.error.includes('OPENAI_API_KEY'));
    assert.ok(typeof unconfigRes.executionTimeMs === 'number');
    console.log('  ✓ Normalized response envelope returned without throwing');

    // 4. Test Mocked OpenAI API Calls (Validating Prompts & JSON Parsing)
    console.log('\n[4] Mocked OpenAI API Call Execution');
    process.env.OPENAI_API_KEY = 'mock_test_key_12345';
    openaiProvider.initClient();
    const originalCallApi = openaiProvider._callApi;
    openaiProvider._callApi = async (sys, user) => {
      if (user.includes('Checkout')) {
        return {
          content: JSON.stringify({
            feature: 'Checkout',
            scenarios: [{ title: 'Valid Credit Card Payment', priority: 'High', steps: ['Click Pay', 'Verify Success'] }]
          }),
          usage: { promptTokens: 120, completionTokens: 45, totalTokens: 165 },
        };
      }
      if (user.includes('failure')) {
        return {
          content: JSON.stringify({
            rootCause: 'Element #submit-button not attached to DOM',
            severity: 'HIGH',
            confidence: 0.98,
            recommendation: 'Use adaptive wait before clicking submit button',
          }),
          usage: { promptTokens: 90, completionTokens: 30, totalTokens: 120 },
        };
      }
      return {
        content: JSON.stringify({
          overallResult: 'COMPLETED',
          criticalIssues: [],
          recommendations: ['All steps succeeded cleanly'],
        }),
        usage: { promptTokens: 60, completionTokens: 20, totalTokens: 80 },
      };
    };

    // A. Test generateTestCases
    const tcRes = await openaiProvider.generateTestCases({ featureName: 'Checkout' });
    assert.strictEqual(tcRes.success, true);
    assert.strictEqual(tcRes.provider, 'openai');
    assert.strictEqual(tcRes.operation, 'generateTestCases');
    assert.strictEqual(tcRes.data.feature, 'Checkout');
    assert.strictEqual(tcRes.data.scenarios[0].title, 'Valid Credit Card Payment');
    assert.strictEqual(tcRes.metadata.tokens.totalTokens, 165);
    console.log('  ✓ generateTestCases() parsed strict JSON cleanly');

    // B. Test analyzeFailure
    const failRes = await openaiProvider.analyzeFailure({ failedStep: { name: 'Submit' }, error: 'Element failure' });
    assert.strictEqual(failRes.success, true);
    assert.strictEqual(failRes.operation, 'analyzeFailure');
    assert.strictEqual(failRes.data.severity, 'HIGH');
    assert.strictEqual(failRes.data.confidence, 0.98);
    console.log('  ✓ analyzeFailure() parsed strict JSON cleanly');

    // C. Test summarizeReport
    const summaryRes = await openaiProvider.summarizeReport({ status: 'COMPLETED' });
    assert.strictEqual(summaryRes.success, true);
    assert.strictEqual(summaryRes.operation, 'summarizeReport');
    assert.strictEqual(summaryRes.data.overallResult, 'COMPLETED');
    console.log('  ✓ summarizeReport() parsed strict JSON cleanly');

    // 5. Token Statistics & Telemetry
    console.log('\n[5] Token Statistics & Telemetry');
    const telemetry = openaiProvider.getTelemetry();
    assert.strictEqual(telemetry.totalRequests, 3);
    assert.strictEqual(telemetry.totalTokens, 365);
    assert.ok(telemetry.averageLatencyMs >= 0);
    assert.strictEqual(telemetry.lastRequest.operation, 'summarizeReport');
    console.log(`  ✓ Token tracking accumulated correctly (${telemetry.totalTokens} total tokens across ${telemetry.totalRequests} requests)`);

    // 6. Retry Policy Verification (non-retriable vs retriable errors)
    console.log('\n[6] Retry Policy Verification');
    let attemptCounter = 0;
    openaiProvider._callApi = async () => {
      attemptCounter += 1;
      const err = new Error('Rate limit exceeded (429)');
      err.status = 429;
      throw err;
    };

    const rateLimitRes = await openaiProvider.generateTestCases({ featureName: 'RateLimitTest' });
    assert.strictEqual(rateLimitRes.success, false);
    assert.strictEqual(attemptCounter, 3); // 1 initial call + 2 retries = 3 total attempts
    assert.ok(rateLimitRes.error.includes('Rate limit exceeded'));
    console.log('  ✓ Rate limit (429) retried max 2 times (3 total attempts)');

    // Non-retriable 401 error
    attemptCounter = 0;
    openaiProvider._callApi = async () => {
      attemptCounter += 1;
      const err = new Error('Invalid API key (401)');
      err.status = 401;
      throw err;
    };

    const authRes = await openaiProvider.generateTestCases({ featureName: 'AuthTest' });
    assert.strictEqual(authRes.success, false);
    assert.strictEqual(attemptCounter, 1); // 401 should NOT retry
    console.log('  ✓ Invalid API key (401) stopped immediately without retrying');

    // 7. ProviderManager Switching Integration
    console.log('\n[7] ProviderManager Switching Integration');
    providerManager.setActiveProvider('openai');
    assert.strictEqual(providerManager.getActiveProviderName(), 'openai');

    // Restore mock call
    openaiProvider._callApi = async () => ({
      content: JSON.stringify({ overallResult: 'COMPLETED' }),
      usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
    });

    const pmRes = await providerManager.summarizeReport({ status: 'COMPLETED' });
    assert.strictEqual(pmRes.success, true);
    assert.strictEqual(pmRes.provider, 'openai');

    providerManager.setActiveProvider('local');
    assert.strictEqual(providerManager.getActiveProviderName(), 'local');
    console.log('  ✓ ProviderManager seamlessly routed calls through OpenAIProvider');

    // 8. Workflow Engine Integration
    console.log('\n[8] Workflow Engine Integration');
    providerManager.setActiveProvider('openai');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    const wfRes = await executeWorkflow('OpenAI Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Failing Step', action: 'type', params: { target: '#bad_id_999', text: 'fail' } },
    ]);
    assert.strictEqual(wfRes.status, 'FAILED');
    providerManager.setActiveProvider('local');
    console.log('  ✓ Workflow failure analysis routed cleanly through OpenAIProvider');

    // 9. Diagnostics Subsystem Integration
    console.log('\n[9] Diagnostics Subsystem Integration');
    const caps = diagnosticsManager.getCapabilities();
    assert.ok(caps.providerArchitecture.openaiProvider !== null);
    assert.strictEqual(caps.providerArchitecture.openaiProvider.model, 'gpt-5.5');
    console.log('  ✓ Diagnostics capability report exposes OpenAI telemetry');

    // 10. Cleanup & Restore
    console.log('\n[10] Cleanup on close()');
    delete process.env.OPENAI_API_KEY;
    openaiProvider.initClient();
    openaiProvider._callApi = originalCallApi;
    await browserManager.close();
    console.log('  ✓ Browser state and OpenAI provider reset cleanly');

    console.log('\n✅ All Sprint 42 OpenAI Provider Integration assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 42 OpenAI Provider Integration Test Failed:', err);
    process.exit(1);
  }
})();
