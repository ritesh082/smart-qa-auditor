'use strict';

/**
 * Smoke test for Sprint 3A — browser.find + snapshot cache + element map.
 * Run with: npm run test:find
 *
 * Flow: goto() → read() → find(BTN) → find(INPUT) → find(LINK) → find(INVALID)
 * Verifies snapshot cache, element map lookup, all error paths.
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
  console.log('--- Sprint 3A: browser.find smoke test ---\n');

  // ── Error path: find() before any read() ────────────────────────────────────
  console.log('[0] Pre-conditions');

  // Browser not even running — isRunning() is false, but find() checks snapshot first
  try {
    await browserManager.find('BTN_001');
    assert('find() without snapshot should throw', false);
  } catch (err) {
    assert('find() without snapshot throws "No snapshot available"',
      err.message.includes('No snapshot available'));
  }

  // ── Navigate ────────────────────────────────────────────────────────────────
  console.log('\n[1] goto() — navigate to test fixture');
  await browserManager.goto(TEST_PAGE);
  console.log(`  ✓ Navigated to ${TEST_PAGE}`);

  // Snapshot must be null after navigation (not yet read)
  try {
    await browserManager.find('BTN_001');
    assert('find() after goto() but before read() should throw', false);
  } catch (err) {
    assert('find() after goto() but before read() throws "No snapshot available"',
      err.message.includes('No snapshot available'));
  }

  // ── Snapshot cache: read() builds the map ───────────────────────────────────
  console.log('\n[2] read() — build snapshot and element map');
  const snap = await browserManager.read();

  assert('snapshot contains buttons',  snap.buttons.length >= 1);
  assert('snapshot contains inputs',   snap.inputs.length  >= 1);
  assert('snapshot contains links',    snap.links.length   >= 1);
  assert('snapshot contains forms',    snap.forms.length   >= 1);

  // Capture IDs from the snapshot
  const btnId   = snap.buttons.find(b => !b.disabled)?.id; // first enabled button
  const inputId = snap.inputs.find(i => i.type === 'text')?.id;
  const linkId  = snap.links[0]?.id;

  console.log(`  button IDs:  ${snap.buttons.map(b => b.id).join(', ')}`);
  console.log(`  input IDs:   ${snap.inputs.map(i => i.id).join(', ')}`);
  console.log(`  link IDs:    ${snap.links.map(l => l.id).join(', ')}`);

  assert('at least one enabled button found', !!btnId,   `id=${btnId}`);
  assert('text input found',                  !!inputId, `id=${inputId}`);
  assert('link found',                        !!linkId,  `id=${linkId}`);

  // ── find(BTN_NNN) ────────────────────────────────────────────────────────────
  console.log(`\n[3] find(${btnId}) — button`);
  const t0  = Date.now();
  const btn = await browserManager.find(btnId);
  const elapsed = Date.now() - t0;

  assert(`id matches`,       btn.id   === btnId,    `got "${btn.id}"`);
  assert(`type = button`,    btn.type === 'button',  `got "${btn.type}"`);
  assert(`text is string`,   typeof btn.text === 'string' && btn.text.length > 0,
    `text="${btn.text}"`);
  assert(`visible = true`,   btn.visible === true);
  assert(`enabled = true`,   btn.enabled === true);
  assert(`lookup was fast`,  elapsed < 2000,         `${elapsed}ms`);
  console.log(`  element: ${JSON.stringify(btn)}`);
  console.log(`  lookup time: ${elapsed}ms`);

  // ── find(INPUT_NNN) ──────────────────────────────────────────────────────────
  console.log(`\n[4] find(${inputId}) — input`);
  const inp = await browserManager.find(inputId);

  assert(`id matches`,     inp.id   === inputId,  `got "${inp.id}"`);
  assert(`type = input`,   inp.type === 'input',   `got "${inp.type}"`);
  assert(`visible = true`, inp.visible === true);
  assert(`enabled = true`, inp.enabled === true);
  console.log(`  element: ${JSON.stringify(inp)}`);

  // ── find(LINK_NNN) ───────────────────────────────────────────────────────────
  console.log(`\n[5] find(${linkId}) — link`);
  const lnk = await browserManager.find(linkId);

  assert(`id matches`,    lnk.id   === linkId, `got "${lnk.id}"`);
  assert(`type = link`,   lnk.type === 'link',  `got "${lnk.type}"`);
  assert(`has text`,      typeof lnk.text === 'string' && lnk.text.length > 0,
    `text="${lnk.text}"`);
  assert(`visible = true`, lnk.visible === true);
  console.log(`  element: ${JSON.stringify(lnk)}`);

  // ── find(INVALID_ID) — must return structured error ──────────────────────────
  console.log('\n[6] find("INVALID_999") — unknown ID');
  try {
    await browserManager.find('INVALID_999');
    assert('find(INVALID_999) should throw', false);
  } catch (err) {
    assert('throws error mentioning the bad ID', err.message.includes('INVALID_999'));
    assert('error mentions browser.read()',
      err.message.toLowerCase().includes('read') ||
      err.message.toLowerCase().includes('refresh') ||
      err.message.toLowerCase().includes('snapshot'));
    console.log(`  error: "${err.message}"`);
  }

  // ── Snapshot cache: second find() uses cached map (no DOM re-read) ───────────
  console.log('\n[7] Snapshot cache — find() reuses map without calling read() again');
  const t1    = Date.now();
  const btn2  = await browserManager.find(btnId);
  const elapsed2 = Date.now() - t1;

  assert('same result on second find()',  btn2.id === btn.id);
  assert('second lookup also fast',       elapsed2 < 2000, `${elapsed2}ms`);
  console.log(`  second lookup time: ${elapsed2}ms (no DOM re-read)`);

  // ── goto() invalidates the snapshot ─────────────────────────────────────────
  console.log('\n[8] goto() invalidates snapshot');
  await browserManager.goto(TEST_PAGE); // same page — but snapshot must clear
  try {
    await browserManager.find(btnId);
    assert('find() after second goto() should throw', false);
  } catch (err) {
    assert('snapshot cleared after goto()', err.message.includes('No snapshot available'));
  }

  // ── Cleanup ──────────────────────────────────────────────────────────────────
  await browserManager.close();
  assert('lastReadTime reset to null', browserManager.getState().lastReadTime === null);

  // After close, find() must fail immediately
  try {
    await browserManager.find(btnId);
    assert('find() after close should throw', false);
  } catch (err) {
    assert('find() after close throws "No snapshot"',
      err.message.includes('No snapshot available'));
  }

  console.log('\n✅ All Sprint 3A browser.find assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ find smoke test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
