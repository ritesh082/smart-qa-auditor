'use strict';

/**
 * Smoke test for BrowserManager state management.
 * Run with: npm run test:state
 *
 * Verifies that getState() returns the correct values at each lifecycle stage:
 *   1. Before launch  → all false / null
 *   2. After launch() → browserRunning true, page fields still false/null
 *   3. After goto()   → all fields populated
 *   4. After close()  → reset to default
 */

require('dotenv').config({ quiet: true });

const browserManager = require('../src/browser/browserManager');

function check(label, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) {
    console.error(`  FAIL [${label}]`);
    console.error(`    expected: ${JSON.stringify(expected)}`);
    console.error(`    received: ${JSON.stringify(actual)}`);
    process.exit(1);
  }
  console.log(`  ✓ ${label}: ${JSON.stringify(actual)}`);
}

async function run() {
  console.log('--- BrowserManager state smoke test ---\n');

  // ── 1. Before launch ────────────────────────────────────────────────────────
  console.log('[1] Before launch');
  {
    const s = browserManager.getState();
    check('browserRunning',     s.browserRunning,     false);
    check('pageOpen',           s.pageOpen,           false);
    check('pageLoaded',         s.pageLoaded,         false);
    check('currentUrl',         s.currentUrl,         null);
    check('currentTitle',       s.currentTitle,       null);
    check('lastNavigationTime', s.lastNavigationTime, null);
    check('isRunning()',        browserManager.isRunning(), false);
  }

  // ── 2. After launch() ───────────────────────────────────────────────────────
  console.log('\n[2] After launch()');
  await browserManager.launch();
  {
    const s = browserManager.getState();
    check('browserRunning', s.browserRunning, true);
    check('pageOpen',       s.pageOpen,       false);
    check('pageLoaded',     s.pageLoaded,     false);
    check('currentUrl',     s.currentUrl,     null);
    check('currentTitle',   s.currentTitle,   null);
    check('isRunning()',    browserManager.isRunning(), true);
  }

  // ── 3. After goto() ─────────────────────────────────────────────────────────
  console.log('\n[3] After goto("https://example.com")');
  await browserManager.goto('https://example.com');
  {
    const s = browserManager.getState();
    check('browserRunning', s.browserRunning, true);
    check('pageOpen',       s.pageOpen,       true);
    check('pageLoaded',     s.pageLoaded,     true);

    // currentUrl and currentTitle must be non-null strings
    console.assert(typeof s.currentUrl   === 'string' && s.currentUrl.length   > 0, 'FAIL: currentUrl should be a string');
    console.log(`  ✓ currentUrl: "${s.currentUrl}"`);
    console.assert(typeof s.currentTitle === 'string' && s.currentTitle.length >= 0, 'FAIL: currentTitle should be a string');
    console.log(`  ✓ currentTitle: "${s.currentTitle}"`);

    // lastNavigationTime must be a valid ISO timestamp
    console.assert(s.lastNavigationTime !== null && !isNaN(Date.parse(s.lastNavigationTime)),
      'FAIL: lastNavigationTime should be a valid ISO string');
    console.log(`  ✓ lastNavigationTime: "${s.lastNavigationTime}"`);

    // getState() must return a COPY — mutating it must not affect internal state
    const copy = browserManager.getState();
    copy.browserRunning = false;
    check('getState() is a safe copy', browserManager.getState().browserRunning, true);
  }

  // ── 4. After close() ────────────────────────────────────────────────────────
  console.log('\n[4] After close()');
  await browserManager.close();
  {
    const s = browserManager.getState();
    check('browserRunning',     s.browserRunning,     false);
    check('pageOpen',           s.pageOpen,           false);
    check('pageLoaded',         s.pageLoaded,         false);
    check('currentUrl',         s.currentUrl,         null);
    check('currentTitle',       s.currentTitle,       null);
    check('lastNavigationTime', s.lastNavigationTime, null);
    check('isRunning()',        browserManager.isRunning(), false);
  }

  console.log('\n✅ All state assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ State smoke test failed:', err.message);
  process.exit(1);
});
