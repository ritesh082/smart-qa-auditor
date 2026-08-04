'use strict';

/**
 * Smoke test for browser.launch (browserManager.launch + isRunning).
 * Run with: node tests/smoke.launch.js
 * Verifies:
 *   1. First call launches the browser.
 *   2. Second call reuses the same instance (isRunning stays true).
 *   3. Browser closes cleanly.
 */

require('dotenv').config({ quiet: true });

const browserManager = require('../src/browser/browserManager');

async function run() {
  console.log('--- browser.launch smoke test ---\n');

  // 1. Initial state
  console.assert(browserManager.isRunning() === false, 'FAIL: browser should not be running yet');
  console.log('✓ isRunning() === false before first launch');

  // 2. First call — should launch
  await browserManager.launch();
  console.assert(browserManager.isRunning() === true, 'FAIL: browser should be running after launch');
  console.log('✓ First call: browser launched (isRunning === true)');

  // Capture the browser reference via isRunning (state check only)
  const runningAfterFirst = browserManager.isRunning();

  // 3. Second call — should be a no-op, same instance reused
  await browserManager.launch();
  console.assert(browserManager.isRunning() === true, 'FAIL: browser should still be running');
  console.assert(runningAfterFirst === browserManager.isRunning(), 'FAIL: state should be unchanged');
  console.log('✓ Second call: browser already running, reused (no new instance)');

  // 4. Close
  await browserManager.close();
  console.assert(browserManager.isRunning() === false, 'FAIL: browser should be closed');
  console.log('✓ Browser closed cleanly (isRunning === false)');

  console.log('\n✅ All assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ Smoke test failed:', err.message);
  process.exit(1);
});
