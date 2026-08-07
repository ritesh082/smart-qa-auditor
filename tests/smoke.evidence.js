'use strict';

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 40: Test Evidence Engine smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.lastEvidence, null);
    assert.strictEqual(initialState.evidenceCount, 0);
    console.log('  ✓ Initial evidence state is clean');

    // 2. Open test fixture & start tracing and video
    console.log('\n[2] Open test fixture page & start tracing + video');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    await browserManager.read();
    await browserManager.startTrace({ name: 'evidence_trace' });
    await browserManager.startVideoRecording({ name: 'evidence_video' });
    console.log('  ✓ Tracing and video active');

    // 3. Trigger Console Error & Network Error via evaluate
    console.log('\n[3] Trigger Console & Network errors');
    const page = browserManager.getPage();
    await page.evaluate(() => {
      console.error('Test console error output');
      console.warn('Test console warning output');
      console.log('Ignored console log output');
      fetch('/non_existent_api_404_endpoint_12345').catch(() => {});
    });
    await new Promise(r => setTimeout(r, 200));
    console.log('  ✓ Errors generated');

    // 4. Manual collectEvidence call
    console.log('\n[4] Execute collectEvidence()');
    const evidence = await browserManager.collectEvidence({ workflowStep: 'Smoke Step Test' });
    assert.ok(evidence !== null, 'Evidence object must be returned');
    assert.ok(fs.existsSync(evidence.metadataFile), 'metadata.json must exist on disk');
    assert.ok(fs.existsSync(evidence.screenshotFile), 'screenshot.png must exist on disk');
    assert.ok(fs.existsSync(evidence.domSnapshotFile), 'dom.html must exist on disk');
    console.log('  ✓ Evidence artifacts created on disk');

    // 5. Verify metadata.json details
    console.log('\n[5] Verify metadata.json content');
    const metadata = JSON.parse(fs.readFileSync(evidence.metadataFile, 'utf8'));
    assert.strictEqual(metadata.workflowStep, 'Smoke Step Test');
    assert.ok(metadata.url.includes('test-page.html'));
    assert.strictEqual(metadata.title, 'Interaction Test Page');
    assert.ok(metadata.screenshot.endsWith('.png'));
    assert.ok(metadata.domSnapshot.endsWith('.html'));
    assert.ok(metadata.consoleErrors.some(c => c.text.includes('Test console error output')));
    assert.ok(metadata.consoleErrors.some(c => c.text.includes('Test console warning output')));
    assert.ok(!metadata.consoleErrors.some(c => c.text.includes('Ignored console log output')));
    assert.ok(metadata.traceFile !== null, 'Trace link must be attached');
    assert.ok(metadata.videoFile !== null, 'Video link must be attached');
    console.log('  ✓ Metadata verification passed');

    // 6. Automatic Evidence capture on Assertion Failure
    console.log('\n[6] Automatic evidence capture on Assertion Failure');
    const prevCount = browserManager.getState().evidenceCount;
    await browserManager.assert({ type: 'text', target: 'BTN_001', expected: 'WILL_FAIL_TEXT_999' }, { timeoutMs: 100 });
    const postAssertState = browserManager.getState();
    assert.ok(postAssertState.evidenceCount > prevCount, 'Evidence count should increment on assertion failure');
    assert.strictEqual(postAssertState.lastEvidence.metadata.assertion.success, false);
    console.log('  ✓ Assertion failure automatically captured evidence');

    // 7. Automatic Evidence capture on Workflow Step Failure
    console.log('\n[7] Automatic evidence capture on Workflow Failure');
    const wfRes = await executeWorkflow('Failing Workflow Test', [
      { name: 'Invalid Action Step', action: 'type', params: { target: '#non_existent_element_999', text: 'fail' } }
    ]);
    assert.strictEqual(wfRes.status, 'FAILED');
    assert.ok(wfRes.evidence !== null, 'Workflow report must include evidence info');
    console.log('  ✓ Workflow failure automatically captured evidence');

    // 8. Diagnostics integration
    console.log('\n[8] Diagnostics Integration');
    const state = browserManager.getState();
    assert.ok(state.evidenceCount >= 3);
    assert.ok(state.lastEvidence !== null);
    console.log('  ✓ Diagnostics state verification passed');

    // 9. Cleanup on close()
    console.log('\n[9] Cleanup on close()');
    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.lastEvidence, null);
    assert.strictEqual(finalState.evidenceCount, 0);
    console.log('  ✓ Evidence state reset cleanly on browser close()');

    console.log('\n✅ All Sprint 40 Test Evidence Engine assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 40 Test Evidence Engine Test Failed:', err);
    process.exit(1);
  }
})();
