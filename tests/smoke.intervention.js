'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const interventionDetector = require('../src/browser/interventionDetector');

async function runInterventionSmokeTest() {
  console.log('--- Sprint V2.3A: Intervention Detector smoke test ---\n');

  // [1] Normal page without intervention
  console.log('[1] Normal page verification');
  await browserManager.goto('file:///' + __dirname.replace(/\\/g, '/') + '/fixtures/test-page.html');
  const page = browserManager.getPage();
  const normalResult = await interventionDetector.detect(page);
  assert.strictEqual(normalResult.interventionDetected, false, 'no intervention on normal page');
  assert.strictEqual(normalResult.category, null, 'category is null');
  assert.strictEqual(normalResult.requiresHuman, false, 'requiresHuman is false');
  console.log('  ✓ Normal page requires no intervention');

  // [2] Login Page detection
  console.log('\n[2] Login Page detection');
  await browserManager.goto('file:///' + __dirname.replace(/\\/g, '/') + '/fixtures/login-page.html');
  const loginPage = browserManager.getPage();
  const loginResult = await interventionDetector.detect(loginPage);
  assert.strictEqual(loginResult.interventionDetected, true, 'intervention detected on login page');
  assert.strictEqual(loginResult.category, 'LOGIN_REQUIRED', 'category is LOGIN_REQUIRED');
  assert.ok(loginResult.confidence >= 0.8, 'confidence is high');
  assert.strictEqual(loginResult.requiresHuman, true, 'requiresHuman is true');
  assert.strictEqual(loginResult.canResume, true, 'canResume is true');
  console.log('  ✓ Login detected correctly (category:', loginResult.category, '| confidence:', loginResult.confidence, ')');

  // [3] CAPTCHA Page detection
  console.log('\n[3] CAPTCHA Page detection');
  await browserManager.goto('file:///' + __dirname.replace(/\\/g, '/') + '/fixtures/captcha-page.html');
  const captchaPage = browserManager.getPage();
  const captchaResult = await interventionDetector.detect(captchaPage);
  assert.strictEqual(captchaResult.interventionDetected, true, 'intervention detected on captcha page');
  assert.strictEqual(captchaResult.category, 'CAPTCHA', 'category is CAPTCHA');
  assert.ok(captchaResult.confidence >= 0.9, 'confidence is high');
  assert.strictEqual(captchaResult.requiresHuman, true, 'requiresHuman is true');
  console.log('  ✓ CAPTCHA detected correctly (category:', captchaResult.category, '| confidence:', captchaResult.confidence, ')');

  // [4] Cleanup
  await browserManager.close();
  console.log('\n✅ All Sprint V2.3A Intervention assertions passed.');
}

runInterventionSmokeTest().catch((err) => {
  console.error('❌ Intervention smoke test failed:', err);
  process.exit(1);
});
