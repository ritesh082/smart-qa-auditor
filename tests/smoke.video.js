'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 35: Playwright CLI Video Recording smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.videoRecordingActive, false);
    assert.strictEqual(initialState.currentVideo, null);
    assert.strictEqual(initialState.lastVideo, null);
    console.log('  ✓ Video recording initial state verified (active: false)');

    // 2. Graceful stop when inactive
    console.log('\n[2] Graceful stop when inactive');
    const inactiveStop = await browserManager.stopVideoRecording();
    assert.strictEqual(inactiveStop.success, false);
    assert.strictEqual(inactiveStop.recording, false);
    assert.strictEqual(inactiveStop.message, 'Video recording is not active.');
    console.log('  ✓ Inactive stop handled gracefully without error');

    // 3. Start Video Recording
    console.log('\n[3] Start Video Recording');
    const startRes = await browserManager.startVideoRecording({ name: 'smoke_video_test' });
    assert.strictEqual(startRes.success, true);
    assert.strictEqual(startRes.recording, true);
    assert.ok(startRes.video.filename.startsWith('video_smoke_video_test_'));
    assert.ok(startRes.video.filename.endsWith('.webm'));

    const stateWithVideo = browserManager.getState();
    assert.strictEqual(stateWithVideo.videoRecordingActive, true);
    assert.ok(stateWithVideo.currentVideo !== null);
    console.log(`  ✓ Video recording started (${startRes.video.backend}) — Target file: ${startRes.video.filename}`);

    // 4. Double-start handling
    console.log('\n[4] Double-start handling');
    const doubleStartRes = await browserManager.startVideoRecording({ name: 'ignored_second' });
    assert.strictEqual(doubleStartRes.success, true);
    assert.strictEqual(doubleStartRes.recording, true);
    assert.strictEqual(doubleStartRes.message, 'Video recording is already active.');
    assert.strictEqual(doubleStartRes.video.filename, startRes.video.filename);
    console.log('  ✓ Double start handled gracefully');

    // 5. Perform page actions during video recording
    console.log('\n[5] Perform page actions during recording');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    await browserManager.read();
    await browserManager.click('BTN_001');
    await browserManager.wait(300); // allow video frames to flush
    console.log('  ✓ Page actions (goto, read, click, wait) recorded in video session');

    // 6. Stop Video Recording & Verify Output File
    console.log('\n[6] Stop Video Recording & Verify output WebM file');
    const stopRes = await browserManager.stopVideoRecording();
    assert.strictEqual(stopRes.success, true);
    assert.strictEqual(stopRes.recording, false);
    assert.ok(fs.existsSync(stopRes.video.path), 'Video file must exist on disk');
    assert.ok(stopRes.video.sizeBytes > 0, `Expected video file size > 0, got ${stopRes.video.sizeBytes}`);

    const stateAfterStop = browserManager.getState();
    assert.strictEqual(stateAfterStop.videoRecordingActive, false);
    assert.strictEqual(stateAfterStop.currentVideo, null);
    assert.ok(stateAfterStop.lastVideo !== null);
    assert.strictEqual(stateAfterStop.lastVideo.filename, stopRes.video.filename);
    console.log(`  ✓ Video recording saved successfully (${stopRes.video.sizeBytes} bytes)`);

    // 7. Custom output directory
    console.log('\n[7] Custom output directory and custom name');
    const customDir = path.resolve(__dirname, '../scratch/custom_videos');
    const customStart = await browserManager.startVideoRecording({
      name: 'custom_video_flow',
      outputDir: customDir,
    });
    assert.ok(customStart.video.path.includes('custom_videos'));
    await browserManager.read();
    await browserManager.wait(200);
    const customStop = await browserManager.stopVideoRecording();
    assert.ok(fs.existsSync(customStop.video.path));
    assert.ok(customStop.video.sizeBytes > 0);
    console.log('  ✓ Custom output video directory verified');

    // 8. Workflow Report Integration
    console.log('\n[8] Workflow Engine Report Integration');
    await browserManager.startVideoRecording({ name: 'workflow_video' });
    const wfReport = await executeWorkflow('Video Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    await browserManager.stopVideoRecording();

    assert.ok(wfReport.video !== null, 'Workflow report must include video info');
    assert.ok(wfReport.video.filename.includes('workflow_video'), 'Workflow report video filename matches');
    console.log('  ✓ Workflow engine report includes video metadata');

    // 9. Safe cleanup on close()
    console.log('\n[9] Safe cleanup on close()');
    await browserManager.startVideoRecording({ name: 'close_video_test' });
    await browserManager.close();

    const closedState = browserManager.getState();
    assert.strictEqual(closedState.videoRecordingActive, false);
    assert.strictEqual(closedState.currentVideo, null);
    assert.strictEqual(closedState.lastVideo, null);
    console.log('  ✓ Active video recording auto-flushed and state cleaned up on browser close()');

    console.log('\n✅ All Sprint 35 Playwright CLI Video Recording assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 35 Video Recording Test Failed:', err);
    process.exit(1);
  }
})();
