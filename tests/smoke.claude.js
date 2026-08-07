'use strict';

const assert = require('assert');
const path = require('path');
const providerManager = require('../src/providers/providerManager');
const ClaudeProvider = require('../src/providers/providers/claude.provider');
const IProvider = require('../src/providers/base.provider');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');

console.log('\n--- Sprint 43: Claude Provider Integration smoke test ---\n');

(async () => {
  try {
    // ──────────────────────────────────────────────────────
    // 1. Instantiation & IProvider Contract Verification
    // ──────────────────────────────────────────────────────
    console.log('[1] Instantiation & Contract Verification');
    const claudeProvider = providerManager.getProvider('claude');
    assert.ok(claudeProvider instanceof ClaudeProvider, 'claudeProvider must be a ClaudeProvider instance');
    assert.ok(claudeProvider instanceof IProvider, 'ClaudeProvider must extend IProvider');
    assert.strictEqual(claudeProvider.name, 'claude');
    assert.ok(typeof claudeProvider.generateTestCases === 'function');
    assert.ok(typeof claudeProvider.analyzeFailure === 'function');
    assert.ok(typeof claudeProvider.summarizeReport === 'function');
    assert.ok(typeof claudeProvider.healthCheck === 'function');
    assert.ok(typeof claudeProvider.getTelemetry === 'function');
    console.log('  ✓ ClaudeProvider instance verified under ProviderManager');

    // ──────────────────────────────────────────────────────
    // 2. Health check without API key (NOT_CONFIGURED)
    // ──────────────────────────────────────────────────────
    console.log('\n[2] Health Check without API key');
    delete process.env.ANTHROPIC_API_KEY;
    claudeProvider.initClient();
    const healthRes = await claudeProvider.healthCheck();
    assert.strictEqual(healthRes.success, false);
    assert.strictEqual(healthRes.provider, 'claude');
    assert.strictEqual(healthRes.status, 'NOT_CONFIGURED');
    assert.ok(healthRes.message.includes('ANTHROPIC_API_KEY'));
    console.log('  ✓ Missing ANTHROPIC_API_KEY handled cleanly with status NOT_CONFIGURED');

    // ──────────────────────────────────────────────────────
    // 3. Normalized envelope returned when unconfigured
    // ──────────────────────────────────────────────────────
    console.log('\n[3] Standardized Response Envelope when unconfigured');
    const unconfigRes = await claudeProvider.generateTestCases({ featureName: 'Unconfigured' });
    assert.strictEqual(unconfigRes.success, false);
    assert.strictEqual(unconfigRes.provider, 'claude');
    assert.strictEqual(unconfigRes.operation, 'generateTestCases');
    assert.ok(unconfigRes.error.includes('ANTHROPIC_API_KEY'));
    assert.ok(typeof unconfigRes.executionTimeMs === 'number');
    console.log('  ✓ Normalized response envelope returned without throwing');

    // ──────────────────────────────────────────────────────
    // 4. Mocked Claude API Calls
    // ──────────────────────────────────────────────────────
    console.log('\n[4] Mocked Claude API Call Execution');
    process.env.ANTHROPIC_API_KEY = 'mock_claude_key_12345';
    claudeProvider.initClient();

    const originalCallApi = claudeProvider._callApi;
    claudeProvider._callApi = async (sys, user) => {
      if (user.includes('Login')) {
        return {
          content: JSON.stringify({
            feature: 'Login',
            scenarios: [
              { title: 'Valid Credentials Login', priority: 'High', steps: ['Enter email', 'Enter password', 'Click Login'] },
            ],
          }),
          usage: { promptTokens: 130, completionTokens: 55, totalTokens: 185 },
        };
      }
      if (user.includes('failure') || user.includes('Failed Step')) {
        return {
          content: JSON.stringify({
            rootCause: 'Input field #password was detached from DOM before interaction',
            severity: 'HIGH',
            confidence: 0.97,
            recommendation: 'Add adaptive wait before interacting with dynamically rendered fields',
          }),
          usage: { promptTokens: 95, completionTokens: 35, totalTokens: 130 },
        };
      }
      return {
        content: JSON.stringify({
          overallResult: 'COMPLETED',
          criticalIssues: [],
          recommendations: ['All workflow steps completed cleanly'],
        }),
        usage: { promptTokens: 65, completionTokens: 25, totalTokens: 90 },
      };
    };

    const tcRes = await claudeProvider.generateTestCases({ featureName: 'Login' });
    assert.strictEqual(tcRes.success, true);
    assert.strictEqual(tcRes.provider, 'claude');
    assert.strictEqual(tcRes.operation, 'generateTestCases');
    assert.strictEqual(tcRes.data.feature, 'Login');
    assert.strictEqual(tcRes.data.scenarios[0].title, 'Valid Credentials Login');
    assert.strictEqual(tcRes.metadata.tokens.totalTokens, 185);
    console.log('  ✓ generateTestCases() parsed strict JSON cleanly');

    const failRes = await claudeProvider.analyzeFailure({ failedStep: { name: 'PasswordField' }, error: 'DOM failure' });
    assert.strictEqual(failRes.success, true);
    assert.strictEqual(failRes.operation, 'analyzeFailure');
    assert.strictEqual(failRes.data.severity, 'HIGH');
    assert.strictEqual(failRes.data.confidence, 0.97);
    console.log('  ✓ analyzeFailure() parsed strict JSON cleanly');

    const summaryRes = await claudeProvider.summarizeReport({ status: 'COMPLETED' });
    assert.strictEqual(summaryRes.success, true);
    assert.strictEqual(summaryRes.operation, 'summarizeReport');
    assert.strictEqual(summaryRes.data.overallResult, 'COMPLETED');
    console.log('  ✓ summarizeReport() parsed strict JSON cleanly');

    // ──────────────────────────────────────────────────────
    // 5. Token Statistics & Telemetry
    // ──────────────────────────────────────────────────────
    console.log('\n[5] Token Statistics & Telemetry');
    const telemetry = claudeProvider.getTelemetry();
    assert.strictEqual(telemetry.provider, 'claude');
    assert.strictEqual(telemetry.totalRequests, 3);
    assert.strictEqual(telemetry.totalTokens, 405);
    assert.ok(telemetry.averageLatencyMs >= 0);
    assert.strictEqual(telemetry.lastRequest.operation, 'summarizeReport');
    assert.ok(typeof telemetry.model === 'string');
    assert.ok(typeof telemetry.apiKeyConfigured === 'boolean');
    console.log(`  ✓ Token tracking accumulated correctly (${telemetry.totalTokens} total tokens across ${telemetry.totalRequests} requests)`);

    // ──────────────────────────────────────────────────────
    // 6. Retry Policy Verification
    // ──────────────────────────────────────────────────────
    console.log('\n[6] Retry Policy Verification');
    let attemptCounter = 0;
    claudeProvider._callApi = async () => {
      attemptCounter += 1;
      const err = new Error('Rate limit exceeded (429)');
      err.status = 429;
      throw err;
    };
    const rateLimitRes = await claudeProvider.generateTestCases({ featureName: 'RateLimitTest' });
    assert.strictEqual(rateLimitRes.success, false);
    assert.strictEqual(attemptCounter, 3, `Expected 3 total attempts, got ${attemptCounter}`);
    assert.ok(rateLimitRes.error.includes('Rate limit'));
    console.log('  ✓ Rate limit (429) retried max 2 times (3 total attempts)');

    attemptCounter = 0;
    claudeProvider._callApi = async () => {
      attemptCounter += 1;
      const err = new Error('Invalid API key (401)');
      err.status = 401;
      throw err;
    };
    const authRes = await claudeProvider.generateTestCases({ featureName: 'AuthTest' });
    assert.strictEqual(authRes.success, false);
    assert.strictEqual(attemptCounter, 1, `Expected 1 attempt for 401, got ${attemptCounter}`);
    console.log('  ✓ Invalid API key (401) stopped immediately without retrying');

    // ──────────────────────────────────────────────────────
    // 7. ProviderManager Switching Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[7] ProviderManager Switching Integration');
    providerManager.setActiveProvider('claude');
    assert.strictEqual(providerManager.getActiveProviderName(), 'claude');

    claudeProvider._callApi = async () => ({
      content: JSON.stringify({ overallResult: 'COMPLETED', criticalIssues: [], recommendations: [] }),
      usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
    });

    const pmRes = await providerManager.summarizeReport({ status: 'COMPLETED' });
    assert.strictEqual(pmRes.success, true);
    assert.strictEqual(pmRes.provider, 'claude');

    providerManager.setActiveProvider('local');
    assert.strictEqual(providerManager.getActiveProviderName(), 'local');
    console.log('  ✓ ProviderManager seamlessly routed calls through ClaudeProvider');

    // ──────────────────────────────────────────────────────
    // 8. Workflow Engine Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[8] Workflow Engine Integration');
    providerManager.setActiveProvider('claude');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    const wfRes = await executeWorkflow('Claude Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Failing Step', action: 'type', params: { target: '#bad_id_999', text: 'fail' } },
    ]);
    assert.strictEqual(wfRes.status, 'FAILED');
    providerManager.setActiveProvider('local');
    console.log('  ✓ Workflow failure analysis routed cleanly through ClaudeProvider');

    // ──────────────────────────────────────────────────────
    // 9. Diagnostics Subsystem Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[9] Diagnostics Subsystem Integration');
    const caps = diagnosticsManager.getCapabilities();
    assert.ok(caps.providerArchitecture, 'providerArchitecture block must exist in capabilities');
    assert.ok(caps.providerArchitecture.claudeProvider, 'claudeProvider telemetry must be exposed');
    assert.ok(typeof caps.providerArchitecture.claudeProvider.totalRequests === 'number');
    assert.ok(typeof caps.providerArchitecture.claudeProvider.model === 'string');
    console.log('  ✓ Diagnostics capability report exposes Claude telemetry');

    // ──────────────────────────────────────────────────────
    // 10. Cleanup & State Reset
    // ──────────────────────────────────────────────────────
    console.log('\n[10] Cleanup on close()');
    delete process.env.ANTHROPIC_API_KEY;
    claudeProvider.initClient();
    claudeProvider._callApi = originalCallApi;
    await browserManager.close();
    console.log('  ✓ Browser state and Claude provider reset cleanly');

    console.log('\n✅ All Sprint 43 Claude Provider Integration assertions passed.\n');

  } catch (err) {
    console.error('\n❌ Sprint 43 Claude Provider Integration Test Failed:', err);
    await browserManager.close().catch(() => {});
    process.exit(1);
  }
})();
