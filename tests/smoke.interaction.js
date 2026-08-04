'use strict';

/**
 * Smoke test for Sprint 3B — Browser Interaction Engine.
 * Run with: npm run test:interaction
 *
 * Flow:
 *   goto → read → find → click → type → wait → state → action history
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
  console.log('--- Sprint 3B: Browser Interaction Engine smoke test ---\n');

  // ── 1. goto ──────────────────────────────────────────────────────────────────
  console.log('[1] goto() — Navigate to test fixture');
  await browserManager.goto(TEST_PAGE);
  assert('navigated to test page', browserManager.getState().currentUrl === TEST_PAGE);

  // ── 2. read ──────────────────────────────────────────────────────────────────
  console.log('\n[2] read() — Build snapshot and element map');
  const snap = await browserManager.read();
  assert('snapshot returned', snap !== null && typeof snap === 'object');
  assert('buttons found in snapshot', snap.buttons.length >= 1);
  assert('inputs found in snapshot', snap.inputs.length >= 1);

  const btnId = snap.buttons[0].id;
  const inputId = snap.inputs.find(i => i.type === 'text')?.id;
  assert('btnId exists', !!btnId);
  assert('inputId exists', !!inputId);

  // ── 3. find ──────────────────────────────────────────────────────────────────
  console.log('\n[3] find() — Lookup element by stable ID from Element Map');
  const el = await browserManager.find(btnId);
  assert(`find(${btnId}) returned id`, el.id === btnId);
  assert(`find(${btnId}) visible`, el.visible === true);
  assert(`find(${btnId}) enabled`, el.enabled === true);

  // ── 4. click ─────────────────────────────────────────────────────────────────
  console.log('\n[4] click() — Click button with auto-scroll and navigation wait');
  const clickRes = await browserManager.click(btnId);
  assert(`click(${btnId}) returned id`, clickRes.id === btnId);
  assert(`click(${btnId}) returned url`, typeof clickRes.url === 'string');

  // Snapshot cleared after click
  try {
    await browserManager.find(btnId);
    assert('find() after click throws snapshot error', false);
  } catch (err) {
    assert('find() after click threw snapshot error', err.message.includes('No snapshot available'));
  }

  // ── 5. type ──────────────────────────────────────────────────────────────────
  console.log('\n[5] type() — Re-read and type text into input');
  await browserManager.read(); // Refresh snapshot for type
  const typeRes = await browserManager.type(inputId, 'Hello World');
  assert(`type(${inputId}) returned id`, typeRes.id === inputId);
  assert(`type(${inputId}) returned text`, typeRes.text === 'Hello World');

  // Verify non-retriable validation error
  try {
    await browserManager.type(btnId, 'Invalid type target');
    assert('type on button should throw ValidationError', false);
  } catch (err) {
    assert('type on button threw non-retriable error', err instanceof browserManager.ValidationError || err.message.includes('not a typeable input'));
  }

  // ── 6. wait ──────────────────────────────────────────────────────────────────
  console.log('\n[6] wait() — Fixed ms, navigation, loadState');
  const waitMsRes = await browserManager.wait({ ms: 100 });
  assert('wait({ms:100}) completed', typeof waitMsRes.elapsed === 'number' && waitMsRes.elapsed >= 100);

  const waitLsRes = await browserManager.waitForLoadState('domcontentloaded');
  assert('waitForLoadState completed', typeof waitLsRes.elapsed === 'number');

  // ── 7. state ─────────────────────────────────────────────────────────────────
  console.log('\n[7] state — Check browser manager state');
  const state = browserManager.getState();
  assert('browserRunning is true', state.browserRunning === true);
  assert('pageOpen is true', state.pageOpen === true);
  assert('pageLoaded is true', state.pageLoaded === true);
  assert('currentUrl is valid', typeof state.currentUrl === 'string');

  // ── 8. action history ───────────────────────────────────────────────────────
  console.log('\n[8] action history — Inspect stored actions');
  const history = browserManager.getActionHistory();
  assert('history is array', Array.isArray(history));
  assert('history contains actions', history.length >= 3);

  const clickAction = history.find(h => h.action === 'click');
  const typeAction = history.find(h => h.action === 'type');
  const waitAction = history.find(h => h.action === 'wait');

  assert('click recorded in history', !!clickAction && clickAction.elementId === btnId && clickAction.result === 'success');
  assert('type recorded in history', !!typeAction && typeAction.elementId === inputId && typeAction.result === 'success');
  assert('wait recorded in history', !!waitAction && waitAction.result === 'success');
  assert('history entry contains timestamp', typeof clickAction.timestamp === 'string');
  assert('history entry contains duration', typeof clickAction.duration === 'number');

  // Buffer limit check (max 100)
  for (let i = 0; i < 110; i++) {
    await browserManager.wait({ ms: 1 });
  }
  const overflowHistory = browserManager.getActionHistory();
  assert('history auto-evicts oldest entries (max 100)', overflowHistory.length === 100);

  // Cleanup
  await browserManager.close();
  assert('history cleared after close()', browserManager.getActionHistory().length === 0);

  console.log('\n✅ All Sprint 3B interaction assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ Interaction smoke test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});

