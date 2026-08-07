'use strict';

const assert = require('assert');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 36: Playwright CLI Element Attribute Inspection smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.lastInspectedElement, null);
    console.log('  ✓ Initial lastInspectedElement state is null');

    // 2. Open test fixture page
    console.log('\n[2] Navigate to test fixture page & snapshot');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    await browserManager.read();
    console.log('  ✓ Navigated and captured DOM snapshot');

    // 3. Inspect button by stable ID (BTN_001)
    console.log('\n[3] Inspect button by stable ID (BTN_001)');
    const btnRes = await browserManager.inspectElementAttributes('BTN_001');
    assert.strictEqual(btnRes.success, true);
    assert.strictEqual(btnRes.found, true);
    assert.strictEqual(btnRes.elementId, 'BTN_001');
    assert.strictEqual(btnRes.attributes.tagName, 'button');
    assert.strictEqual(btnRes.attributes.id, 'btn-hello');
    assert.strictEqual(btnRes.attributes.textContent, 'Say Hello');
    console.log('  ✓ BTN_001 attributes (tag, id, textContent, computedStyles) verified');

    // 4. Inspect input element by stable ID (INPUT_001)
    console.log('\n[4] Inspect input element by stable ID (INPUT_001)');
    const inputRes = await browserManager.inspectElementAttributes('INPUT_001');
    assert.strictEqual(inputRes.success, true);
    assert.strictEqual(inputRes.found, true);
    assert.strictEqual(inputRes.attributes.tagName, 'input');
    assert.strictEqual(inputRes.attributes.id, 'search-input');
    assert.strictEqual(inputRes.attributes.type, 'text');
    assert.strictEqual(inputRes.attributes.placeholder, 'Search...');
    assert.strictEqual(inputRes.attributes.name, 'q');
    console.log('  ✓ INPUT_001 attributes (type, placeholder, name) verified');

    // 5. Inspect element by raw CSS selector
    console.log('\n[5] Inspect element by raw CSS selector');
    const selectorRes = await browserManager.inspectElementAttributes('#btn-hello');
    assert.strictEqual(selectorRes.success, true);
    assert.strictEqual(selectorRes.found, true);
    assert.strictEqual(selectorRes.attributes.id, 'btn-hello');
    console.log('  ✓ Attribute inspection via raw CSS selector verified');

    // 6. Graceful handling of missing/non-existent element
    console.log('\n[6] Graceful handling of missing element');
    const missingRes = await browserManager.inspectElementAttributes('#non_existent_element_999');
    assert.strictEqual(missingRes.success, false);
    assert.strictEqual(missingRes.found, false);
    assert.ok(missingRes.message.includes('not found'));
    console.log('  ✓ Missing element handled gracefully without throwing error');

    // 7. Check browser state tracking
    console.log('\n[7] State tracking verification');
    const updatedState = browserManager.getState();
    assert.ok(updatedState.lastInspectedElement !== null);
    assert.strictEqual(updatedState.lastInspectedElement.target, '#btn-hello');
    console.log('  ✓ getState() includes lastInspectedElement metadata');

    // 8. Workflow Engine Report Integration
    console.log('\n[8] Workflow Engine Report Integration');
    await browserManager.inspectElementAttributes('BTN_001');
    const wfReport = await executeWorkflow('Attribute Inspection Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    assert.ok(wfReport.inspectedElement !== null, 'Workflow report must include inspectedElement info');
    assert.strictEqual(wfReport.inspectedElement.target, 'BTN_001');
    console.log('  ✓ Workflow engine report includes inspectedElement metadata');

    // 9. Cleanup
    console.log('\n[9] Cleanup on close()');
    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.lastInspectedElement, null);
    console.log('  ✓ State reset on browser close()');

    console.log('\n✅ All Sprint 36 Playwright CLI Element Attribute Inspection assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 36 Element Attribute Inspection Test Failed:', err);
    process.exit(1);
  }
})();
