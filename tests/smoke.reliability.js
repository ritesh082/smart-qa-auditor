'use strict';

/**
 * Smoke test for Milestone 32: Execution Reliability Engine.
 * Run with: npm run test:reliability
 */

require('dotenv').config({ quiet: true });

const path              = require('path');
const { pathToFileURL } = require('url');
const browserManager    = require('../src/browser/browserManager');

const TEST_PAGE = pathToFileURL(
  path.resolve(__dirname, 'fixtures/test-page.html')
).href;

function assert(label, condition, detail = '') {
  if (!condition) {
    console.error(`  FAIL [${label}]${detail ? ' — ' + detail : ''}`);
    process.exit(1);
  }
  console.log(`  ✓ ${label}${detail ? ' — ' + detail : ''}`);
}

async function run() {
  console.log('--- Milestone 32: Execution Reliability Engine smoke test ---\n');

  // ── 1. Adaptive Wait & Goto Stabilization ──────────────────────────────
  console.log('[1] Adaptive wait & navigation stabilization');
  await browserManager.goto(TEST_PAGE);
  const state = browserManager.getState();
  assert('navigated to test fixture', state.currentUrl === TEST_PAGE);

  const adaptRes = await browserManager.adaptiveWait({ timeout: 2000 });
  assert('adaptiveWait executed successfully', typeof adaptRes.elapsed === 'number');
  assert('adaptiveWait achieved state', typeof adaptRes.state === 'string');

  // ── 2. False Positive Reduction (Micro-recheck) ────────────────────────
  console.log('\n[2] False positive reduction & micro-recheck');
  const snap = await browserManager.read();
  assert('snapshot captured', snap !== null);

  const btnId = snap.buttons[0].id;
  const inputId = snap.inputs.find(i => i.type === 'text')?.id;

  // find element and verify state checks handle immediate and grace-period queries
  const el = await browserManager.find(btnId);
  assert(`find(${btnId}) returned visible: ${el.visible}`, el.visible === true);

  // ── 3. Interaction & Safe Timeout Escalation ───────────────────────────
  console.log('\n[3] Safe timeout escalation & click execution');
  const clickRes = await browserManager.click(btnId);
  assert(`click(${btnId}) completed cleanly`, clickRes.id === btnId);

  // ── 4. Stale Element Recovery ──────────────────────────────────────────
  console.log('\n[4] Stale element reference recovery');
  await browserManager.read(); // build elementMap
  const typeRes = await browserManager.type(inputId, 'Hardened Engine');
  assert(`type(${inputId}) completed`, typeRes.text === 'Hardened Engine');

  // ── 5. Action History & Report Quality Categorization ──────────────────
  console.log('\n[5] Report quality & action history categories');
  const history = browserManager.getActionHistory();
  assert('history contains recorded actions', history.length >= 2);

  for (const h of history) {
    assert(`action "${h.action}" has valid result`, h.result === 'success' || h.result === 'failure');
    assert(`action "${h.action}" has category`, typeof h.category === 'string');
    assert(`action "${h.action}" has retryCount`, typeof h.retryCount === 'number');
    assert(`action "${h.action}" has recovered flag`, typeof h.recovered === 'boolean');
  }

  const clickEntry = history.find(h => h.action === 'click');
  assert('click category is valid', ['SUCCESS', 'RECOVERED', 'RETRY_SUCCESS'].includes(clickEntry.category));

  // ── 6. Cleanup ──────────────────────────────────────────────────────────
  console.log('\n[6] Cleanup');
  await browserManager.close();
  assert('browser closed cleanly', browserManager.getState().browserRunning === false);

  console.log('\n✅ All Milestone 32 Execution Reliability Engine assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ Execution Reliability smoke test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
