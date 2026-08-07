'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 33: Playwright CLI Tracing smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.tracingActive, false);
    assert.strictEqual(initialState.currentTrace, null);
    assert.strictEqual(initialState.lastTrace, null);
    console.log('  ✓ Tracing initial state verified (active: false)');

    // 2. Graceful stop handling when tracing is not active
    console.log('\n[2] Graceful stop when inactive');
    const inactiveStop = await browserManager.stopTrace();
    assert.strictEqual(inactiveStop.success, false);
    assert.strictEqual(inactiveStop.active, false);
    assert.strictEqual(inactiveStop.message, 'Tracing is not active.');
    console.log('  ✓ Inactive stop handled gracefully without error');

    // 3. Start Trace on browser context
    console.log('\n[3] Start Tracing');
    const startRes = await browserManager.startTrace({ name: 'smoke_test' });
    assert.strictEqual(startRes.success, true);
    assert.strictEqual(startRes.active, true);
    assert.ok(startRes.trace.filename.startsWith('trace_smoke_test_'));
    assert.ok(startRes.trace.filename.endsWith('.zip'));

    const stateWithTrace = browserManager.getState();
    assert.strictEqual(stateWithTrace.tracingActive, true);
    assert.ok(stateWithTrace.currentTrace !== null);
    console.log(`  ✓ Tracing started — Target file: ${startRes.trace.filename}`);

    // 4. Graceful handling of double-start when already active
    console.log('\n[4] Double-start handling');
    const doubleStartRes = await browserManager.startTrace({ name: 'ignored_second' });
    assert.strictEqual(doubleStartRes.success, true);
    assert.strictEqual(doubleStartRes.active, true);
    assert.strictEqual(doubleStartRes.message, 'Tracing is already active.');
    assert.strictEqual(doubleStartRes.trace.filename, startRes.trace.filename);
    console.log('  ✓ Double start handled gracefully');

    // 5. Perform actions during active trace
    console.log('\n[5] Perform page actions during tracing');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    await browserManager.read();
    await browserManager.click('BTN_001');
    console.log('  ✓ Page actions (goto, read, click) recorded in trace');

    // 6. Stop Trace and verify output ZIP archive
    console.log('\n[6] Stop Tracing and verify output archive');
    const stopRes = await browserManager.stopTrace();
    assert.strictEqual(stopRes.success, true);
    assert.strictEqual(stopRes.active, false);
    assert.ok(stopRes.trace.sizeBytes > 0, `Expected zip file size > 0, got ${stopRes.trace.sizeBytes}`);
    assert.ok(fs.existsSync(stopRes.trace.path), 'Trace zip file must exist on disk');

    const stateAfterStop = browserManager.getState();
    assert.strictEqual(stateAfterStop.tracingActive, false);
    assert.strictEqual(stateAfterStop.currentTrace, null);
    assert.ok(stateAfterStop.lastTrace !== null);
    assert.strictEqual(stateAfterStop.lastTrace.filename, stopRes.trace.filename);
    console.log(`  ✓ Trace saved successfully (${stopRes.trace.sizeBytes} bytes)`);

    // 7. Custom output directory and custom name
    console.log('\n[7] Custom output directory and custom name');
    const customDir = path.resolve(__dirname, '../scratch/custom_traces');
    const customStart = await browserManager.startTrace({
      name: 'custom_flow',
      outputDir: customDir,
    });
    assert.ok(customStart.trace.path.includes('custom_traces'));
    await browserManager.read();
    const customStop = await browserManager.stopTrace();
    assert.ok(fs.existsSync(customStop.trace.path));
    assert.ok(customStop.trace.sizeBytes > 0);
    console.log('  ✓ Custom output directory and filename verified');

    // 8. Workflow Engine Report Integration
    console.log('\n[8] Workflow Report Integration');
    await browserManager.startTrace({ name: 'workflow_trace' });
    const wfReport = await executeWorkflow('Tracing Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    await browserManager.stopTrace();

    assert.ok(wfReport.trace !== null, 'Workflow report must include trace info');
    assert.ok(wfReport.trace.filename.includes('workflow_trace'), 'Workflow report trace filename matches');
    console.log('  ✓ Workflow engine report includes trace metadata');

    // 9. Safe cleanup on close()
    console.log('\n[9] Safe cleanup on close()');
    await browserManager.startTrace({ name: 'close_test' });
    await browserManager.close();

    const closedState = browserManager.getState();
    assert.strictEqual(closedState.tracingActive, false);
    assert.strictEqual(closedState.currentTrace, null);
    assert.strictEqual(closedState.lastTrace, null);
    console.log('  ✓ Active trace auto-flushed and state cleaned up on browser close()');

    console.log('\n✅ All Sprint 33 Playwright CLI Tracing assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 33 Tracing Test Failed:', err);
    process.exit(1);
  }
})();
