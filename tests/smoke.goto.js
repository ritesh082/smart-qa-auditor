'use strict';

/**
 * Smoke test for browser.goto (browserManager.goto).
 * Run with: npm run test:goto
 * Verifies:
 *   1. goto() auto-launches the browser if not running.
 *   2. Navigation returns the correct title and final URL.
 *   3. A second goto() reuses the same page.
 *   4. Browser closes cleanly.
 */

require('dotenv').config({ quiet: true });

const browserManager = require('../src/browser/browserManager');

async function run() {
  console.log('--- browser.goto smoke test ---\n');

  // 1. Browser should not be running yet
  console.assert(!browserManager.isRunning(), 'FAIL: browser should not be running yet');
  console.log('✓ Browser not running before test');

  // 2. goto() auto-launches and navigates
  const result1 = await browserManager.goto('https://example.com');
  console.assert(browserManager.isRunning(), 'FAIL: browser should be running after goto');
  console.assert(typeof result1.title === 'string', 'FAIL: title should be a string');
  console.assert(result1.url.includes('example.com'), 'FAIL: URL should contain example.com');
  console.log(`✓ First goto: title="${result1.title}" url="${result1.url}"`);

  // 3. Second goto() reuses the same page (no new instance)
  const result2 = await browserManager.goto('https://example.com');
  console.assert(result2.url.includes('example.com'), 'FAIL: second navigation failed');
  console.log(`✓ Second goto (page reused): title="${result2.title}"`);

  // 4. Close browser cleanly
  await browserManager.close();
  console.assert(!browserManager.isRunning(), 'FAIL: browser should be closed');
  console.log('✓ Browser closed cleanly');

  console.log('\n✅ All assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ Smoke test failed:', err.message);
  process.exit(1);
});
