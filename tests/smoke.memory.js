'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const browserManager = require('../src/browser/browserManager');
const memoryManager = require('../src/memory/memoryManager');

async function runMemorySmokeTest() {
  console.log('--- Sprint V2.2: Memory Layer smoke test ---\n');

  // [1] Verify getMemoryState() schema and read-only safety
  console.log('[1] Verify getMemoryState() aggregation');
  const memoryBefore = memoryManager.getMemoryState();
  assert.ok(memoryBefore.state, 'state exists');
  assert.ok(Array.isArray(memoryBefore.history), 'history is array');
  assert.strictEqual(memoryBefore.state.browserRunning, false, 'browser is not running');
  console.log('  ✓ memory state aggregated when closed');

  // [2] Open browser and check memory updating dynamically without duplication
  console.log('\n[2] Open browser & inspect live memory');
  await browserManager.goto('file:///' + __dirname.replace(/\\/g, '/') + '/fixtures/test-page.html');
  const memoryAfter = memoryManager.getMemoryState();
  assert.strictEqual(memoryAfter.state.browserRunning, true, 'browserRunning is true');
  assert.strictEqual(memoryAfter.state.pageLoaded, true, 'pageLoaded is true');
  assert.ok(typeof memoryAfter.timestamp === 'string', 'timestamp present');
  console.log('  ✓ memory state reflects live browser state dynamically');

  // [3] Assert zero Playwright internal object leakage
  console.log('\n[3] Verify zero Playwright object leakage');
  assert.strictEqual(memoryAfter.browser, undefined, 'no browser object leaked');
  assert.strictEqual(memoryAfter.context, undefined, 'no context object leaked');
  assert.strictEqual(memoryAfter.page, undefined, 'no page object leaked');
  assert.strictEqual(memoryAfter.locator, undefined, 'no locator object leaked');
  console.log('  ✓ zero Playwright objects leaked');

  // [4] Cleanup
  await browserManager.close();
  console.log('\n✅ All Sprint V2.2 Memory assertions passed.');
}

runMemorySmokeTest().catch((err) => {
  console.error('❌ Memory smoke test failed:', err);
  process.exit(1);
});
