'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const browserManager = require('../src/browser/browserManager');
const browserProvider = require('../src/browser/browserProvider');
const browserProfiles = require('../src/browser/browserProfiles');

async function runProviderSmokeTest() {
  console.log('--- Sprint V2.3A: Browser Provider & Profiles smoke test ---\n');

  // [1] Installed Browser Detection
  console.log('[1] detectInstalledBrowsers()');
  const installed = browserProvider.detectInstalledBrowsers();
  assert.ok(Array.isArray(installed), 'installed is array');
  assert.strictEqual(installed.length, 4, 'supports 4 browsers (chrome, edge, brave, firefox)');
  console.log('  ✓ Installed browsers detected:', installed.map((b) => `${b.name} (${b.installed ? 'installed' : 'not found'})`).join(', '));

  // [2] Supported & Default Browsers
  console.log('\n[2] getSupportedBrowsers() & getDefaultBrowser()');
  const supported = browserProvider.getSupportedBrowsers();
  assert.deepStrictEqual(supported, ['chrome', 'edge', 'brave', 'firefox']);
  const defaultBrowser = browserProvider.getDefaultBrowser();
  assert.ok(defaultBrowser.id, 'defaultBrowser has id');
  console.log('  ✓ Default browser resolved:', defaultBrowser.name);

  // [3] Invalid Browser Handling
  console.log('\n[3] getProvider("invalid_name") validation');
  assert.throws(
    () => browserProvider.getProvider('invalid_name'),
    /Unsupported browser "invalid_name"/,
    'throws on unsupported browser'
  );
  console.log('  ✓ Throws descriptive error on invalid browser name');

  // [4] Profile Discovery
  console.log('\n[4] discoverProfiles() & isProfileLocked()');
  const chromeProfiles = browserProfiles.discoverProfiles('chrome');
  assert.ok(Array.isArray(chromeProfiles), 'profiles is array');
  const lockStatus = browserProfiles.isProfileLocked(null);
  assert.strictEqual(lockStatus.isLocked, false, 'null path is not locked');
  console.log('  ✓ Profiles discovered (count:', chromeProfiles.length, ')');

  // [5] Browser Launch & Reuse Verification
  console.log('\n[5] browserManager.launch() with provider & reuse');
  await browserManager.launch({ browser: 'default', profile: 'TestProfile', reuseExisting: true });
  const cb = browserManager.getCurrentBrowser();
  assert.ok(cb.id, 'currentBrowser has id');
  assert.strictEqual(browserManager.isRunning(), true, 'browser is running');

  // Consecutive call with reuseExisting: true
  await browserManager.launch({ browser: 'default', profile: 'TestProfile', reuseExisting: true });
  assert.strictEqual(browserManager.getCurrentBrowser().id, cb.id, 'browser instance reused');
  console.log('  ✓ Browser launched and reused cleanly:', cb.name);

  // [6] Cleanup
  await browserManager.close();
  assert.strictEqual(browserManager.isRunning(), false, 'browser closed');
  console.log('\n✅ All Sprint V2.3A Browser Provider assertions passed.');
}

runProviderSmokeTest().catch((err) => {
  console.error('❌ Browser Provider smoke test failed:', err);
  process.exit(1);
});
