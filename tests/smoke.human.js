'use strict';

/**
 * Smoke test for Sprint 4 — Human-in-the-Loop Engine.
 * Run with: npm run test:human
 *
 * Flow:
 *   goto → read → askHuman → resume → upload → download → browser close
 */

require('dotenv').config({ quiet: true });

const fs                = require('fs');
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
  console.log('--- Sprint 4: Human-in-the-Loop Engine smoke test ---\n');

  // ── 1. goto ──────────────────────────────────────────────────────────────────
  console.log('[1] goto() — Navigate to test fixture');
  await browserManager.goto(TEST_PAGE);
  assert('navigated to test page', browserManager.getState().currentUrl === TEST_PAGE);

  // ── 2. read ──────────────────────────────────────────────────────────────────
  console.log('\n[2] read() — Build snapshot and element map');
  const snap = await browserManager.read();
  assert('snapshot returned', snap !== null && typeof snap === 'object');
  assert('buttons found', snap.buttons.length >= 1);
  assert('inputs found', snap.inputs.length >= 1);
  assert('links found', snap.links.length >= 1);

  const btnId = snap.buttons[0].id;
  const fileInputId = snap.inputs.find(i => i.type === 'file')?.id;
  const downloadLinkId = snap.links.find(l => l.text.includes('Download Sample'))?.id;

  assert('btnId found', !!btnId);
  assert('fileInputId found', !!fileInputId);
  assert('downloadLinkId found', !!downloadLinkId);

  // ── 3. askHuman ─────────────────────────────────────────────────────────────
  console.log('\n[3] askHuman() — Pause workflow and prompt human intervention');
  const askRes = await browserManager.askHuman({
    reason: 'Captcha detected',
    question: 'Please solve the captcha and press Continue.',
  });

  assert('askHuman returned success', askRes.success === true);
  assert('askHuman returned paused=true', askRes.paused === true);
  assert('reason matches', askRes.reason === 'Captcha detected');
  assert('question matches', askRes.question === 'Please solve the captcha and press Continue.');
  assert('screenshotPath present', typeof askRes.screenshotPath === 'string' && fs.existsSync(askRes.screenshotPath));

  // Verify browser, state, Element Map, and Action History survive pause
  const pausedState = browserManager.getState();
  assert('browser survives pause (browserRunning=true)', pausedState.browserRunning === true);
  assert('state survives pause (paused=true)', pausedState.paused === true);
  assert('pauseReason retained', pausedState.pauseReason === 'Captcha detected');

  const elSurvived = await browserManager.find(btnId);
  assert('Element Map survives pause', elSurvived.id === btnId);

  const historyPaused = browserManager.getActionHistory();
  assert('Action History survives pause', historyPaused.length >= 1 && historyPaused.some(h => h.action === 'askHuman'));

  // ── 4. resume ────────────────────────────────────────────────────────────────
  console.log('\n[4] resume() — Resume workflow after human intervention');
  const resumeRes = await browserManager.resume();
  assert('resume returned success', resumeRes.success === true);
  assert('resume returned paused=false', resumeRes.paused === false);

  const resumedState = browserManager.getState();
  assert('resumedState.paused is false', resumedState.paused === false);

  // ── 5. upload ────────────────────────────────────────────────────────────────
  console.log('\n[5] upload() — Upload local file to file input element');
  // Create a temporary upload file for testing
  const tempUploadPath = path.resolve(__dirname, 'fixtures/sample_upload.txt');
  fs.writeFileSync(tempUploadPath, 'Sample file content for upload test');

  const uploadRes = await browserManager.upload(fileInputId, tempUploadPath);
  assert('upload returned success', uploadRes.success === true);
  assert('upload returned id', uploadRes.id === fileInputId);
  assert('upload returned filePath', uploadRes.filePath === tempUploadPath);

  // Clean up temp upload file
  if (fs.existsSync(tempUploadPath)) fs.unlinkSync(tempUploadPath);

  // ── 6. download ─────────────────────────────────────────────────────────────
  console.log('\n[6] download() — Trigger and wait for file download');
  const downloadRes = await browserManager.download(async () => {
    await browserManager.click(downloadLinkId);
  });

  assert('download returned filename', typeof downloadRes.filename === 'string' && downloadRes.filename.length > 0);
  assert('download returned path', typeof downloadRes.path === 'string' && fs.existsSync(downloadRes.path));
  assert('download returned size > 0', typeof downloadRes.size === 'number' && downloadRes.size > 0);

  // ── 7. browser close ─────────────────────────────────────────────────────────
  console.log('\n[7] close() — Close browser and reset state');
  await browserManager.close();
  assert('browserRunning is false after close', browserManager.getState().browserRunning === false);
  assert('Action History reset after close', browserManager.getActionHistory().length === 0);

  console.log('\n✅ All Sprint 4 Human-in-the-Loop assertions passed.');
}

run().catch((err) => {
  console.error('\n❌ Human-in-the-loop smoke test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
