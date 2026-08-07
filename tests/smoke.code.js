'use strict';

const assert = require('assert');
const path = require('path');
const browserManager = require('../src/browser/browserManager');
const { executeWorkflow } = require('../src/workflows/workflow.engine');

(async () => {
  console.log('\n--- Sprint 37: Native Playwright Code Execution Engine smoke test ---\n');

  try {
    // 1. Initial State Check
    console.log('[1] Initial State');
    const initialState = browserManager.getState();
    assert.strictEqual(initialState.lastCodeExecution, null);
    console.log('  ✓ Initial lastCodeExecution state is null');

    // 2. Open test fixture page
    console.log('\n[2] Open test fixture page');
    const testPageUrl = `file:///${path.resolve(__dirname, 'fixtures/test-page.html').replace(/\\/g, '/')}`;
    await browserManager.goto(testPageUrl);
    console.log('  ✓ Navigated to test fixture');

    // 3. Test page.title() execution
    console.log('\n[3] Execute snippet: page.title()');
    const titleRes = await browserManager.executePlaywrightCode('async ({ page }) => await page.title()');
    assert.strictEqual(titleRes.success, true);
    assert.strictEqual(titleRes.result, 'Interaction Test Page');
    assert.strictEqual(titleRes.error, null);
    assert.ok(typeof titleRes.executionTimeMs === 'number');
    console.log(`  ✓ page.title() executed successfully (result: "${titleRes.result}")`);

    // 4. Test page.url() execution
    console.log('\n[4] Execute snippet: page.url()');
    const urlRes = await browserManager.executePlaywrightCode('async ({ page }) => page.url()');
    assert.strictEqual(urlRes.success, true);
    assert.ok(urlRes.result.includes('test-page.html'));
    console.log(`  ✓ page.url() executed successfully (result: "${urlRes.result}")`);

    // 5. Test DOM query via Playwright page API
    console.log('\n[5] Execute DOM query snippet');
    const domRes = await browserManager.executePlaywrightCode('async ({ page }) => await page.locator("h1").textContent()');
    assert.strictEqual(domRes.success, true);
    assert.strictEqual(domRes.result, 'Interaction Test');
    console.log(`  ✓ DOM query executed successfully (result: "${domRes.result}")`);

    // 6. Test async function execution
    console.log('\n[6] Execute async function snippet');
    const asyncRes = await browserManager.executePlaywrightCode(async ({ page }) => {
      const text = await page.locator('h2').textContent();
      return text.toUpperCase();
    });
    assert.strictEqual(asyncRes.success, true);
    assert.strictEqual(asyncRes.result, 'FORM SECTION');
    console.log(`  ✓ Async function snippet executed successfully (result: "${asyncRes.result}")`);

    // 7. Test thrown runtime exception
    console.log('\n[7] Thrown runtime exception handling');
    const errorRes = await browserManager.executePlaywrightCode('async ({ page }) => { throw new Error("Custom execution failure"); }');
    assert.strictEqual(errorRes.success, false);
    assert.strictEqual(errorRes.result, null);
    assert.ok(errorRes.error.includes('Custom execution failure'));
    console.log('  ✓ Runtime exception caught gracefully without breaking agent');

    // 8. Test timeout handling
    console.log('\n[8] Timeout handling');
    const timeoutRes = await browserManager.executePlaywrightCode(
      'async ({ page }) => { await new Promise(r => setTimeout(r, 2000)); return "done"; }',
      { timeoutMs: 300 }
    );
    assert.strictEqual(timeoutRes.success, false);
    assert.strictEqual(timeoutRes.result, null);
    assert.ok(timeoutRes.error.includes('timed out'));
    console.log('  ✓ Timeout triggered and handled gracefully');

    // 9. Test invalid syntax error handling
    console.log('\n[9] Invalid syntax error handling');
    const syntaxRes = await browserManager.executePlaywrightCode('async ({ page }) => { const x = ; }');
    assert.strictEqual(syntaxRes.success, false);
    assert.strictEqual(syntaxRes.result, null);
    assert.ok(syntaxRes.error.includes('SyntaxError'));
    console.log('  ✓ Syntax error caught cleanly');

    // 10. Check getState() tracking
    console.log('\n[10] State tracking verification');
    const stateWithCode = browserManager.getState();
    assert.ok(stateWithCode.lastCodeExecution !== null);
    assert.strictEqual(stateWithCode.lastCodeExecution.success, false);
    assert.ok(stateWithCode.lastCodeExecution.error.includes('SyntaxError'));
    console.log('  ✓ getState() includes lastCodeExecution metadata');

    // 11. Workflow Engine Report Integration
    console.log('\n[11] Workflow Engine Report Integration');
    await browserManager.executePlaywrightCode('async ({ page }) => await page.title()');
    const wfReport = await executeWorkflow('Code Execution Workflow', [
      { name: 'Navigate', action: 'goto', params: { url: testPageUrl } },
      { name: 'Read State', action: 'read' },
    ]);
    assert.ok(wfReport.codeExecution !== null, 'Workflow report must include codeExecution info');
    assert.strictEqual(wfReport.codeExecution.result, 'Interaction Test Page');
    console.log('  ✓ Workflow engine report includes codeExecution metadata');

    // 12. Cleanup
    console.log('\n[12] Cleanup on close()');
    await browserManager.close();
    const finalState = browserManager.getState();
    assert.strictEqual(finalState.lastCodeExecution, null);
    console.log('  ✓ State reset on browser close()');

    console.log('\n✅ All Sprint 37 Native Playwright Code Execution Engine assertions passed.\n');
  } catch (err) {
    console.error('\n❌ Sprint 37 Code Execution Engine Test Failed:', err);
    process.exit(1);
  }
})();
