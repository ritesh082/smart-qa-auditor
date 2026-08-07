'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 34: Playwright CLI Storage State smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.lastStorageState, null);
    console.log('  ✓ Storage state initial state verified (lastStorageState: null)');

    // 2. Graceful missing-file handling on loadStorageState
    console.log('\n[2] Graceful missing-file handling');
    const missingLoad = await browserManager.loadStorageState({ path: 'non_existent_state_999.json' });
    assert.strictEqual(missingLoad.success, false);
    assert.strictEqual(missingLoad.loaded, false);
    assert.ok(missingLoad.message.includes('not found'));
    console.log('  ✓ Missing storage state file handled gracefully without error');

    // 3. Open test fixture and populate storage state (cookies, localStorage, sessionStorage)
    console.log('\n[3] Navigate to page and seed storage');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);

    const page = browserManager.getPage();
    const ctx = await browserManager.getContext();

    // Set cookie
    await ctx.addCookies([
      { name: 'qa_session_token', value: 'secret_token_123', domain: 'localhost', path: '/' },
    ]);

    // Set localStorage and sessionStorage
    await page.evaluate(() => {
      localStorage.setItem('qa_user_role', 'admin');
      sessionStorage.setItem('qa_temp_step', 'step_2');
    });
    console.log('  ✓ Cookie, localStorage, and sessionStorage set on page');

    // 4. Save storage state
    console.log('\n[4] Save Storage State');
    const saveRes = await browserManager.saveStorageState({ name: 'auth_session' });
    assert.strictEqual(saveRes.success, true);
    assert.ok(saveRes.filename.startsWith('storage_state_auth_session_'));
    assert.ok(fs.existsSync(saveRes.path));
    assert.ok(saveRes.sizeBytes > 0);
    assert.ok(saveRes.cookiesCount >= 1);

    const stateAfterSave = browserManager.getState();
    assert.ok(stateAfterSave.lastStorageState !== null);
    assert.strictEqual(stateAfterSave.lastStorageState.filename, saveRes.filename);
    console.log(`  ✓ Storage state saved — Target file: ${saveRes.filename} (${saveRes.sizeBytes} bytes)`);

    // 5. Close browser to clear in-memory state
    console.log('\n[5] Close browser to wipe active session');
    await browserManager.close();
    assert.strictEqual(browserManager.isRunning(), false);
    console.log('  ✓ Browser closed cleanly');

    // 6. Launch new browser and load saved storage state
    console.log('\n[6] Launch fresh session & Load Storage State');
    await browserManager.goto(testPageUrl);
    const loadRes = await browserManager.loadStorageState({ path: saveRes.path });
    assert.strictEqual(loadRes.success, true);
    assert.strictEqual(loadRes.loaded, true);
    assert.strictEqual(loadRes.filename, saveRes.filename);

    // Verify restored cookie
    const freshCtx = await browserManager.getContext();
    const restoredCookies = await freshCtx.cookies();
    const tokenCookie = restoredCookies.find(c => c.name === 'qa_session_token');
    assert.ok(tokenCookie !== undefined, 'Restored cookies must contain qa_session_token');
    assert.strictEqual(tokenCookie.value, 'secret_token_123');

    // Verify restored localStorage & sessionStorage
    const freshPage = browserManager.getPage();
    const restoredStorage = await freshPage.evaluate(() => ({
      role: localStorage.getItem('qa_user_role'),
      step: sessionStorage.getItem('qa_temp_step'),
    }));
    assert.strictEqual(restoredStorage.role, 'admin');
    assert.strictEqual(restoredStorage.step, 'step_2');
    console.log('  ✓ Cookies, localStorage, and sessionStorage restored successfully');

    // 7. Custom directory test
    console.log('\n[7] Custom storage directory');
    const customDir = path.resolve(__dirname, '../scratch/custom_storage');
    const customSave = await browserManager.saveStorageState({
      name: 'custom_qa_state',
      outputDir: customDir,
    });
    assert.ok(customSave.path.includes('custom_storage'));
    assert.ok(fs.existsSync(customSave.path));
    console.log('  ✓ Custom output storage directory verified');

    // 8. Workflow Report Integration
    console.log('\n[8] Workflow Engine Report Integration');
    const wfReport = await executeWorkflow('Storage State Integration Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    assert.ok(wfReport.storageState !== null, 'Workflow report must include storageState info');
    assert.strictEqual(wfReport.storageState.filename, customSave.filename);
    console.log('  ✓ Workflow engine report includes storageState metadata');

    // 9. Cleanup
    console.log('\n[9] Cleanup on close()');
    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.lastStorageState, null);
    console.log('  ✓ Storage state metadata reset on browser close()');

    console.log('\n✅ All Sprint 34 Playwright CLI Storage State assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 34 Storage State Test Failed:', err);
    process.exit(1);
  }
})();
