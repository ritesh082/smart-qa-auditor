'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const browserManager = require('../src/browser/browserManager');
const diagnosticsManager = require('../src/diagnostics/diagnosticsManager');

async function runDiagnosticsSmokeTest() {
  console.log('--- Sprint V2.2: Diagnostics Layer smoke test ---\n');

  // [1] Health when browser is closed
  console.log('[1] getHealth() when browser is closed');
  const healthClosed = diagnosticsManager.getHealth();
  assert.strictEqual(typeof healthClosed.healthScore, 'number', 'healthScore should be a number');
  assert.ok(healthClosed.healthScore < 100, 'healthScore should be < 100 when browser is closed');
  assert.ok(['HEALTHY', 'DEGRADED', 'UNHEALTHY'].includes(healthClosed.status), 'valid status string');
  assert.strictEqual(healthClosed.browserState.browserRunning, false, 'browserRunning is false');
  assert.ok(Array.isArray(healthClosed.warnings), 'warnings is array');
  assert.ok(healthClosed.warnings.length > 0, 'warnings present when browser closed');
  console.log('  ✓ healthClosed score:', healthClosed.healthScore, 'status:', healthClosed.status);

  // [2] Health when browser is running & page loaded
  console.log('\n[2] getHealth() after launch & goto');
  await browserManager.goto('file:///' + __dirname.replace(/\\/g, '/') + '/fixtures/test-page.html');
  const healthActive = diagnosticsManager.getHealth();
  assert.strictEqual(healthActive.healthScore, 100, 'healthScore should be 100 when active & healthy');
  assert.strictEqual(healthActive.status, 'HEALTHY', 'status is HEALTHY');
  assert.strictEqual(healthActive.browserState.browserRunning, true, 'browserRunning is true');
  assert.strictEqual(healthActive.pageState.pageOpen, true, 'pageOpen is true');
  assert.strictEqual(healthActive.warnings.length, 0, 'zero warnings when healthy');
  console.log('  ✓ healthActive score:', healthActive.healthScore, 'status:', healthActive.status);

  // [3] Capabilities verification
  console.log('\n[3] getCapabilities()');
  const caps = diagnosticsManager.getCapabilities();
  assert.strictEqual(caps.agentVersion, '1.0.0', 'agentVersion is 1.0.0');
  assert.strictEqual(typeof caps.nodeVersion, 'string', 'nodeVersion is string');
  assert.strictEqual(caps.supportsVisibleMode, true, 'supportsVisibleMode is true');
  assert.strictEqual(caps.supportsHeadlessMode, true, 'supportsHeadlessMode is true');
  assert.strictEqual(typeof caps.currentBrowserMode, 'string', 'currentBrowserMode is string');
  assert.ok(['visible', 'headless'].includes(caps.currentBrowserMode), 'currentBrowserMode is valid mode');
  assert.ok(Array.isArray(caps.availableTools), 'availableTools is array');
  assert.ok(caps.availableTools.includes('browser_health'), 'includes browser_health tool');
  assert.ok(caps.availableTools.includes('browser_capabilities'), 'includes browser_capabilities tool');
  assert.ok(Array.isArray(caps.supportedResources), 'supportedResources is array');
  assert.ok(caps.supportedResources.includes('resource://state'), 'includes resource://state');
  console.log('  ✓ capabilities verified (mode:', caps.currentBrowserMode, '| tools count:', caps.availableTools.length, ')');

  // [4] Cleanup
  await browserManager.close();
  console.log('\n✅ All Sprint V2.2 Diagnostics assertions passed.');
}

runDiagnosticsSmokeTest().catch((err) => {
  console.error('❌ Diagnostics smoke test failed:', err);
  process.exit(1);
});
