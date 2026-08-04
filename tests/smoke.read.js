'use strict';

/**
 * Smoke test for Browser Intelligence Sprint — browser.read (snapshot).
 * Run with: npm run test:read
 *
 * Flow: goto("https://example.com") → read() → verify full snapshot structure
 */

require('dotenv').config({ quiet: true });

const browserManager = require('../src/browser/browserManager');

function assert(label, condition, extra = '') {
  if (!condition) {
    console.error(`  FAIL [${label}]${extra ? ' — ' + extra : ''}`);
    process.exit(1);
  }
  console.log(`  ✓ ${label}`);
}

async function run() {
  console.log('--- browser.read (Browser Snapshot) smoke test ---\n');

  // ── Error path: read() before any navigation ────────────────────────────────
  try {
    await browserManager.read();
    assert('should have thrown', false);
  } catch (err) {
    assert('read() throws "No page available." before goto', err.message === 'No page available.');
  }

  // ── Navigate ────────────────────────────────────────────────────────────────
  await browserManager.goto('https://example.com');
  console.log('\n✓ Navigated to https://example.com');

  // ── Read — capture snapshot ─────────────────────────────────────────────────
  const snap = await browserManager.read();
  console.log('\n[Snapshot structure]');

  // ── page ────────────────────────────────────────────────────────────────────
  assert('snap.page exists',              snap.page !== null && typeof snap.page === 'object');
  assert('snap.page.title is string',     typeof snap.page.title === 'string' && snap.page.title.length > 0,
    `got "${snap.page.title}"`);
  assert('snap.page.url contains example.com', snap.page.url.includes('example.com'),
    `got "${snap.page.url}"`);
  console.log(`    title: "${snap.page.title}"  url: "${snap.page.url}"`);

  // ── state ───────────────────────────────────────────────────────────────────
  assert('snap.state exists',                    typeof snap.state === 'object');
  assert('snap.state.browserRunning is true',    snap.state.browserRunning === true);
  assert('snap.state.pageOpen is true',          snap.state.pageOpen === true);
  assert('snap.state.pageLoaded is true',        snap.state.pageLoaded === true);
  assert('snap.state.lastReadTime is ISO string',
    snap.state.lastReadTime !== null && !isNaN(Date.parse(snap.state.lastReadTime)));
  console.log(`    lastReadTime: "${snap.state.lastReadTime}"`);

  // Internal state should also reflect lastReadTime
  const liveState = browserManager.getState();
  assert('getState().lastReadTime updated',
    liveState.lastReadTime === snap.state.lastReadTime);

  // ── headings ────────────────────────────────────────────────────────────────
  assert('snap.headings is array',       Array.isArray(snap.headings));
  assert('at least one heading',         snap.headings.length > 0);
  assert('heading has level + text',     'level' in snap.headings[0] && 'text' in snap.headings[0]);
  console.log(`    headings (${snap.headings.length}):`, JSON.stringify(snap.headings));

  // ── buttons — IDs ───────────────────────────────────────────────────────────
  assert('snap.buttons is array', Array.isArray(snap.buttons));
  if (snap.buttons.length > 0) {
    assert('button has id/text/disabled',
      'id' in snap.buttons[0] && 'text' in snap.buttons[0] && 'disabled' in snap.buttons[0]);
    assert('button id format BTN_NNN',
      /^BTN_\d{3}$/.test(snap.buttons[0].id));
    console.log(`    buttons (${snap.buttons.length}):`, JSON.stringify(snap.buttons.slice(0, 2)));
  } else {
    console.log(`    buttons: 0 (example.com has none — OK)`);
  }

  // ── inputs — IDs ────────────────────────────────────────────────────────────
  assert('snap.inputs is array', Array.isArray(snap.inputs));
  if (snap.inputs.length > 0) {
    assert('input id format INPUT_NNN', /^INPUT_\d{3}$/.test(snap.inputs[0].id));
    console.log(`    inputs (${snap.inputs.length}):`, JSON.stringify(snap.inputs.slice(0, 2)));
  } else {
    console.log(`    inputs: 0 (example.com has none — OK)`);
  }

  // ── links — IDs ─────────────────────────────────────────────────────────────
  assert('snap.links is array',          Array.isArray(snap.links));
  assert('links count ≤ 50',             snap.links.length <= 50);
  if (snap.links.length > 0) {
    assert('link has id/text/href',
      'id' in snap.links[0] && 'text' in snap.links[0] && 'href' in snap.links[0]);
    assert('link id format LINK_NNN',    /^LINK_\d{3}$/.test(snap.links[0].id));
    console.log(`    links (${snap.links.length}):`, JSON.stringify(snap.links.slice(0, 2)));
  }

  // ── forms — IDs ─────────────────────────────────────────────────────────────
  assert('snap.forms is array', Array.isArray(snap.forms));
  if (snap.forms.length > 0) {
    assert('form id format FORM_NNN', /^FORM_\d{3}$/.test(snap.forms[0].id));
    console.log(`    forms (${snap.forms.length}):`, JSON.stringify(snap.forms));
  } else {
    console.log(`    forms: 0 (example.com has none — OK)`);
  }

  // ── pageText ────────────────────────────────────────────────────────────────
  assert('snap.pageText is string',       typeof snap.pageText === 'string' && snap.pageText.length > 0);
  assert('pageText ≤ 5000 chars',         snap.pageText.length <= 5000);
  assert('pageText whitespace normalised', !/\s{2,}/.test(snap.pageText)); // no double spaces
  console.log(`    pageText (${snap.pageText.length} chars): "${snap.pageText.slice(0, 80)}..."`);

  // ── timestamp ───────────────────────────────────────────────────────────────
  assert('snap.timestamp is ISO string',
    typeof snap.timestamp === 'string' && !isNaN(Date.parse(snap.timestamp)));
  console.log(`    timestamp: "${snap.timestamp}"`);

  // ── getState() copy safety ──────────────────────────────────────────────────
  const copy = browserManager.getState();
  copy.lastReadTime = 'mutated';
  assert('getState() returns a safe copy',
    browserManager.getState().lastReadTime !== 'mutated');

  // ── Cleanup ─────────────────────────────────────────────────────────────────
  await browserManager.close();
  assert('lastReadTime reset after close',
    browserManager.getState().lastReadTime === null);

  console.log('\n✅ All Browser Snapshot assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ Smoke test failed:', err.message);
  process.exit(1);
});
