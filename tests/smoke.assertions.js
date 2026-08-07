'use strict';

const assert = require('assert');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 39: Smart Assertion Engine smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.lastAssertion, null);
    assert.strictEqual(initialState.assertionHistory.length, 0);
    assert.strictEqual(initialState.assertionStatistics.totalAssertions, 0);
    console.log('  ✓ Initial assertion state is clean');

    // 2. Open test fixture page
    console.log('\n[2] Open test fixture page');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    await browserManager.read();
    console.log('  ✓ Navigated to test fixture');

    // 3. Text Assertion
    console.log('\n[3] Text assertion');
    const textRes = await browserManager.assert({ type: 'text', target: 'BTN_001', expected: 'Say Hello' });
    assert.strictEqual(textRes.success, true);
    assert.strictEqual(textRes.actual, 'Say Hello');
    console.log('  ✓ Text assertion passed');

    // 4. Visibility Assertion
    console.log('\n[4] Visibility assertion');
    const visRes = await browserManager.assert({ type: 'visible', target: 'BTN_001' });
    assert.strictEqual(visRes.success, true);
    assert.strictEqual(visRes.actual, 'visible');
    console.log('  ✓ Visibility assertion passed');

    // 5. Hidden Assertion
    console.log('\n[5] Hidden assertion');
    const hiddenRes = await browserManager.assert({ type: 'hidden', target: '#non_existent_elem' });
    assert.strictEqual(hiddenRes.success, true);
    assert.strictEqual(hiddenRes.actual, 'hidden');
    console.log('  ✓ Hidden assertion passed');

    // 6. Enabled Assertion
    console.log('\n[6] Enabled assertion');
    const enRes = await browserManager.assert({ type: 'enabled', target: 'BTN_001' });
    assert.strictEqual(enRes.success, true);
    assert.strictEqual(enRes.actual, 'enabled');
    console.log('  ✓ Enabled assertion passed');

    // 7. Disabled Assertion
    console.log('\n[7] Disabled assertion');
    const disRes = await browserManager.assert({ type: 'disabled', target: '#btn-disabled' });
    assert.strictEqual(disRes.success, true);
    assert.strictEqual(disRes.actual, 'disabled');
    console.log('  ✓ Disabled assertion passed');

    // 8. Input Value Assertion
    console.log('\n[8] Input value assertion');
    await browserManager.type('INPUT_001', 'hello world');
    const valRes = await browserManager.assert({ type: 'value', target: 'INPUT_001', expected: 'hello world' });
    assert.strictEqual(valRes.success, true);
    assert.strictEqual(valRes.actual, 'hello world');
    console.log('  ✓ Input value assertion passed');

    // 9. URL Assertion
    console.log('\n[9] URL assertion');
    const urlRes = await browserManager.assert({ type: 'url', expected: 'test-page.html' });
    assert.strictEqual(urlRes.success, true);
    console.log('  ✓ URL assertion passed');

    // 10. Title Assertion
    console.log('\n[10] Title assertion');
    const titleRes = await browserManager.assert({ type: 'title', expected: 'Interaction Test Page' });
    assert.strictEqual(titleRes.success, true);
    console.log('  ✓ Title assertion passed');

    // 11. Count Assertion
    console.log('\n[11] Count assertion');
    const countRes = await browserManager.assert({ type: 'count', target: 'button', expected: 2 });
    assert.strictEqual(countRes.success, true);
    assert.strictEqual(countRes.actual, 2);
    console.log('  ✓ Count assertion passed');

    // 12. Attribute Assertion
    console.log('\n[12] Attribute assertion');
    const attrRes = await browserManager.assert({ type: 'attribute', target: 'INPUT_001', name: 'placeholder', expected: 'Search...' });
    assert.strictEqual(attrRes.success, true);
    assert.strictEqual(attrRes.actual, 'Search...');
    console.log('  ✓ Attribute assertion passed');

    // 13. CSS Property Assertion
    console.log('\n[13] CSS property assertion');
    const cssRes = await browserManager.assert({ type: 'css', target: 'BTN_001', name: 'display', expected: 'inline-block' });
    assert.strictEqual(cssRes.success, true);
    console.log('  ✓ CSS property assertion passed');

    // 14. Checked & Unchecked Assertions
    console.log('\n[14] Checked & Unchecked assertions');
    // Using un-checked button / element check
    const unchkRes = await browserManager.assert({ type: 'unchecked', target: '#btn-disabled' });
    assert.strictEqual(unchkRes.success, true);
    console.log('  ✓ Unchecked assertion passed');

    // 15. Retry Timeout handling on non-matching dynamic assertion
    console.log('\n[15] Retry Timeout handling');
    const timeoutRes = await browserManager.assert(
      { type: 'text', target: 'BTN_001', expected: 'Non Existent Text 12345' },
      { timeoutMs: 300, pollIntervalMs: 50 }
    );
    assert.strictEqual(timeoutRes.success, false);
    assert.ok(timeoutRes.executionTimeMs >= 250);
    console.log(`  ✓ Retry timeout handled cleanly after ${timeoutRes.executionTimeMs}ms`);

    // 16. Invalid Locator handling (never crashes BrowserManager)
    console.log('\n[16] Invalid locator handling');
    const invalidLocRes = await browserManager.assert({ type: 'text', target: '#invalid_selector_999', expected: 'test' }, { timeoutMs: 100 });
    assert.strictEqual(invalidLocRes.success, false);
    assert.strictEqual(invalidLocRes.actual, 'not_found');
    console.log('  ✓ Invalid locator handled gracefully without crashing');

    // 17. Invalid Assertion Type handling
    console.log('\n[17] Invalid assertion type handling');
    const invalidTypeRes = await browserManager.assert({ type: 'invalid_type_xyz', target: 'BTN_001' });
    assert.strictEqual(invalidTypeRes.success, false);
    assert.ok(invalidTypeRes.message.includes('Invalid assertion type'));
    console.log('  ✓ Invalid assertion type handled cleanly');

    // 18. Statistics & State tracking
    console.log('\n[18] Statistics & State tracking');
    const stateWithAsserts = browserManager.getState();
    assert.ok(stateWithAsserts.lastAssertion !== null);
    assert.ok(stateWithAsserts.assertionHistory.length > 0);
    assert.ok(stateWithAsserts.assertionStatistics.totalAssertions > 10);
    assert.ok(stateWithAsserts.assertionStatistics.passedAssertions > 0);
    assert.ok(stateWithAsserts.assertionStatistics.failedAssertions > 0);
    console.log(`  ✓ State tracking verified (${stateWithAsserts.assertionStatistics.passedAssertions} passed, ${stateWithAsserts.assertionStatistics.failedAssertions} failed)`);

    // 19. Workflow Report Integration
    console.log('\n[19] Workflow Engine Report Integration');
    await browserManager.assert({ type: 'title', expected: 'Interaction Test Page' });
    const wfReport = await executeWorkflow('Assertion Engine Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    assert.ok(wfReport.assertions !== null, 'Workflow report must include assertions info');
    assert.ok(wfReport.assertions.statistics.totalAssertions > 0);
    console.log('  ✓ Workflow engine report includes assertions metadata');

    // 20. Cleanup
    console.log('\n[20] Cleanup on close()');
    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.lastAssertion, null);
    assert.strictEqual(finalState.assertionHistory.length, 0);
    assert.strictEqual(finalState.assertionStatistics.totalAssertions, 0);
    console.log('  ✓ Assertion state reset cleanly on browser close()');

    console.log('\n✅ All Sprint 39 Smart Assertion Engine assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 39 Smart Assertion Engine Test Failed:', err);
    process.exit(1);
  }
})();
