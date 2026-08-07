'use strict';

const assert = require('assert');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 38: Self-Healing Locator Engine smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.lastRecoveredLocator, null);
    console.log('  ✓ Initial lastRecoveredLocator state is null');

    // 2. Open test fixture page
    console.log('\n[2] Open test fixture page');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    await browserManager.read();
    console.log('  ✓ Navigated to test fixture');

    // 3. Changed ID recovery (recover button by visible text 'Say Hello')
    console.log('\n[3] Changed ID recovery (via visible text)');
    const changedIdRes = await browserManager.recoverLocator('#old_broken_id', { visibleText: 'Say Hello' });
    assert.strictEqual(changedIdRes.success, true);
    assert.strictEqual(changedIdRes.confidence, 0.80);
    assert.strictEqual(changedIdRes.strategyUsed, 'visible-text');
    assert.ok(changedIdRes.recoveredLocator.includes('#btn-hello') || changedIdRes.recoveredLocator.includes('button'));
    console.log(`  ✓ Recovered broken ID locator -> "${changedIdRes.recoveredLocator}" (${changedIdRes.recoveryReason})`);

    // 4. Changed Class recovery (recover input by placeholder 'Search...')
    console.log('\n[4] Changed Class / CSS recovery (via placeholder)');
    const changedClassRes = await browserManager.recoverLocator('.old-broken-class-name', { placeholder: 'Search...' });
    assert.strictEqual(changedClassRes.success, true);
    assert.strictEqual(changedClassRes.confidence, 0.82);
    assert.strictEqual(changedClassRes.strategyUsed, 'placeholder');
    assert.strictEqual(changedClassRes.recoveredLocator, '#search-input');
    console.log(`  ✓ Recovered broken class locator -> "${changedClassRes.recoveredLocator}" (${changedClassRes.recoveryReason})`);

    // 5. High-priority ID recovery (score 0.95)
    console.log('\n[5] High-priority ID recovery (score 0.95)');
    const idRes = await browserManager.recoverLocator('.broken-class', { id: 'btn-hello', visibleText: 'Say Hello' });
    assert.strictEqual(idRes.success, true);
    assert.strictEqual(idRes.confidence, 0.95);
    assert.strictEqual(idRes.strategyUsed, 'id');
    console.log(`  ✓ High priority id strategy used (confidence: ${idRes.confidence})`);

    // 6. Missing / Non-existent locator handling (fails when confidence < 0.80)
    console.log('\n[6] Missing locator handling (fails when confidence < 0.80)');
    const missingRes = await browserManager.recoverLocator('#non_existent_element', { visibleText: 'Unmatched Text 99999' });
    assert.strictEqual(missingRes.success, false);
    assert.strictEqual(missingRes.recoveredLocator, null);
    assert.ok(missingRes.confidence < 0.80);
    assert.ok(missingRes.recoveryReason.includes('confidence >= 0.80'));
    console.log(`  ✓ Failed recovery handled cleanly (confidence: ${missingRes.confidence} < 0.80)`);

    // 7. Check getState() tracking
    console.log('\n[7] State tracking verification');
    const stateWithRecovery = browserManager.getState();
    assert.ok(stateWithRecovery.lastRecoveredLocator !== null);
    assert.strictEqual(stateWithRecovery.lastRecoveredLocator.originalLocator, '#non_existent_element');
    console.log('  ✓ getState() includes lastRecoveredLocator metadata');

    // 8. Workflow Engine Report Integration
    console.log('\n[8] Workflow Engine Report Integration');
    await browserManager.recoverLocator('#old_broken_id', { placeholder: 'Search...' });
    const wfReport = await executeWorkflow('Self Healing Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    assert.ok(wfReport.selfHealingLocator !== null, 'Workflow report must include selfHealingLocator info');
    assert.strictEqual(wfReport.selfHealingLocator.strategyUsed, 'placeholder');
    console.log('  ✓ Workflow engine report includes selfHealingLocator metadata');

    // 9. Cleanup
    console.log('\n[9] Cleanup on close()');
    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.lastRecoveredLocator, null);
    console.log('  ✓ State reset on browser close()');

    console.log('\n✅ All Sprint 38 Self-Healing Locator Engine assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 38 Self-Healing Locator Engine Test Failed:', err);
    process.exit(1);
  }
})();
