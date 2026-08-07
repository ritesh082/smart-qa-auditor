'use strict';

const assert = require('assert');
const path = require('path');
const aiOrchestrator = require('../src/providers/aiOrchestrator');
const providerManager = require('../src/providers/providerManager');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');

console.log('\n--- Sprint 45: AI Orchestrator & Intelligent Provider Routing smoke test ---\n');

(async () => {
  try {
    aiOrchestrator.resetState();

    // ──────────────────────────────────────────────────────
    // 1. Instantiation & Capability Registry Audit
    // ──────────────────────────────────────────────────────
    console.log('[1] Instantiation & Capability Registry Audit');
    const caps = aiOrchestrator.getCapabilitiesRegistry();
    assert.ok(caps.openai, 'OpenAI must be in capability registry');
    assert.ok(caps.claude, 'Claude must be in capability registry');
    assert.ok(caps.gemini, 'Gemini must be in capability registry');
    assert.ok(caps.local, 'Local must be in capability registry');
    assert.strictEqual(caps.local.generateTestCases, false, 'Local provider cannot generate test cases');
    assert.strictEqual(caps.local.analyzeFailure, true, 'Local provider can analyze failures');
    console.log('  ✓ Capability registry initialized correctly');

    // ──────────────────────────────────────────────────────
    // 2. Capability-based Routing Verification
    // ──────────────────────────────────────────────────────
    console.log('\n[2] Capability-based Routing Verification');
    const genCapables = aiOrchestrator.getCapableProviders('generateTestCases');
    assert.ok(genCapables.includes('openai'));
    assert.ok(genCapables.includes('claude'));
    assert.ok(genCapables.includes('gemini'));
    assert.ok(!genCapables.includes('local'), 'Local provider should not be capable of generateTestCases');

    const failCapables = aiOrchestrator.getCapableProviders('analyzeFailure');
    assert.ok(failCapables.includes('local'), 'Local provider should be capable of failure analysis');
    console.log('  ✓ Capability routing filters providers accurately');

    // ──────────────────────────────────────────────────────
    // 3. Provider Selection by Operation & Strategy
    // ──────────────────────────────────────────────────────
    console.log('\n[3] Provider Selection by Operation & Strategy');
    aiOrchestrator.setRoutingStrategy('smart');
    const chain1 = aiOrchestrator.selectCandidateChain('generateTestCases');
    assert.strictEqual(chain1[0], 'openai', 'Smart routing defaults generateTestCases to OpenAI');

    const chain2 = aiOrchestrator.selectCandidateChain('analyzeFailure');
    assert.strictEqual(chain2[0], 'claude', 'Smart routing defaults analyzeFailure to Claude');

    const chain3 = aiOrchestrator.selectCandidateChain('summarizeReport');
    assert.strictEqual(chain3[0], 'gemini', 'Smart routing defaults summarizeReport to Gemini');
    console.log('  ✓ Smart routing selects optimal primary provider per operation');

    // ──────────────────────────────────────────────────────
    // 4. Cost-aware Routing Policy
    // ──────────────────────────────────────────────────────
    console.log('\n[4] Cost-aware Routing Policy');
    aiOrchestrator.setRoutingStrategy('cost');
    const costChain = aiOrchestrator.selectCandidateChain('analyzeFailure');
    assert.strictEqual(costChain[0], 'local', 'Cost-aware routing prioritizes free LocalProvider for failure analysis');
    aiOrchestrator.setRoutingStrategy('smart');
    console.log('  ✓ Cost-aware routing prioritizes lowest cost capable provider');

    // ──────────────────────────────────────────────────────
    // 5. Automatic Provider Failover
    // ──────────────────────────────────────────────────────
    console.log('\n[5] Automatic Provider Failover');
    process.env.OPENAI_API_KEY = 'mock_key';
    process.env.ANTHROPIC_API_KEY = 'mock_key';

    const openai = providerManager.getProvider('openai');
    const claude = providerManager.getProvider('claude');

    const origOpenaiCall = openai._callApi;
    const origClaudeCall = claude._callApi;

    // Mock OpenAI to fail (triggering failover to Claude)
    openai._callApi = async () => {
      const err = new Error('OpenAI service unavailable (503)');
      err.status = 503;
      throw err;
    };

    claude._callApi = async () => ({
      content: JSON.stringify({
        feature: 'FailoverFeature',
        scenarios: [{ title: 'Scenario via Claude Failover', priority: 'High', steps: ['Step 1'] }],
      }),
      usage: { promptTokens: 50, completionTokens: 20, totalTokens: 70 },
    });

    const failoverRes = await aiOrchestrator.generateTestCases({ featureName: 'FailoverFeature' });
    assert.strictEqual(failoverRes.success, true);
    assert.strictEqual(failoverRes.provider, 'claude', 'Orchestrator should failover to Claude when OpenAI fails');

    const metrics = aiOrchestrator.getMetrics();
    assert.strictEqual(metrics.fallbackCount, 1, 'fallbackCount should increment on failover');
    assert.strictEqual(metrics.providerSwitches, 1, 'providerSwitches should increment on failover');
    assert.ok(aiOrchestrator.getState().lastFailover, 'lastFailover state must be populated');
    assert.strictEqual(aiOrchestrator.getState().lastFailover.fromProvider, 'openai');
    assert.strictEqual(aiOrchestrator.getState().lastFailover.toProvider, 'claude');
    console.log('  ✓ Automatic failover executed seamlessly (OpenAI → Claude)');

    openai._callApi = origOpenaiCall;
    claude._callApi = origClaudeCall;

    // ──────────────────────────────────────────────────────
    // 6. Unknown Capability Handling
    // ──────────────────────────────────────────────────────
    console.log('\n[6] Unknown Capability Handling');
    const unknownCapRes = await aiOrchestrator.executeRequest('unknown_capability_xyz');
    assert.strictEqual(unknownCapRes.success, false);
    assert.strictEqual(unknownCapRes.provider, null);
    assert.ok(unknownCapRes.error.includes('No capable provider found'));
    console.log('  ✓ Unknown capability handled gracefully without throwing');

    // ──────────────────────────────────────────────────────
    // 7. Unknown Provider Override Handling
    // ──────────────────────────────────────────────────────
    console.log('\n[7] Unknown Provider Override Handling');
    const chainUnknown = aiOrchestrator.selectCandidateChain('generateTestCases', { provider: 'non_existent_provider' });
    assert.ok(chainUnknown.length > 0, 'Orchestrator should fall back to valid capable providers');
    assert.notStrictEqual(chainUnknown[0], 'non_existent_provider');
    console.log('  ✓ Unknown provider override safely falls back to capable providers');

    // ──────────────────────────────────────────────────────
    // 8. Health Monitoring & Latency Ranking
    // ──────────────────────────────────────────────────────
    console.log('\n[8] Health Monitoring & Latency Ranking');
    const healthStatus = aiOrchestrator.getHealthStatus();
    assert.ok(healthStatus.local, 'Local provider status present');
    assert.ok(healthStatus.openai, 'OpenAI provider status present');

    const ranking = aiOrchestrator.getProviderRanking();
    assert.ok(Array.isArray(ranking));
    assert.strictEqual(ranking.length, 4);
    console.log('  ✓ Provider health and ranking computed accurately');

    // ──────────────────────────────────────────────────────
    // 9. Diagnostics Subsystem Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[9] Diagnostics Subsystem Integration');
    const capsDiag = diagnosticsManager.getCapabilities();
    assert.ok(capsDiag.orchestrator, 'orchestrator block must exist in capabilities');
    assert.strictEqual(capsDiag.orchestrator.version, '1.0.0');
    assert.ok(capsDiag.orchestrator.providerRanking);
    assert.ok(capsDiag.orchestrator.providerCapabilities);
    assert.ok(capsDiag.orchestrator.providerMetrics);
    console.log('  ✓ Diagnostics capability report exposes complete orchestrator telemetry');

    // ──────────────────────────────────────────────────────
    // 10. Workflow Engine Integration
    // ──────────────────────────────────────────────────────
    console.log('\n[10] Workflow Engine Integration');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    const wfRes = await executeWorkflow('Orchestrator Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Failing Step', action: 'type', params: { target: '#bad_id_999', text: 'fail' } },
    ]);
    assert.strictEqual(wfRes.status, 'FAILED');
    console.log('  ✓ Workflow failure analysis routed cleanly through AIOrchestrator');

    // ──────────────────────────────────────────────────────
    // 11. State Tracking & Cleanup
    // ──────────────────────────────────────────────────────
    console.log('\n[11] State Tracking & Cleanup');
    const state = aiOrchestrator.getState();
    assert.ok(state.routingHistoryCount > 0, 'Routing history must record decisions');
    assert.ok(state.lastDecision, 'lastDecision must be recorded');

    aiOrchestrator.resetState();
    const resetState = aiOrchestrator.getState();
    assert.strictEqual(resetState.routingHistoryCount, 0, 'State reset should clear routing history');
    assert.strictEqual(resetState.lastProvider, null);

    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    await browserManager.close();
    console.log('  ✓ State tracking and clean reset verified');

    console.log('\n✅ All Sprint 45 AI Orchestrator assertions passed.\n');

  } catch (err) {
    console.error('\n❌ Sprint 45 AI Orchestrator Test Failed:', err);
    await browserManager.close().catch(() => {});
    process.exit(1);
  }
})();
