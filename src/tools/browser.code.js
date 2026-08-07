'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool for Playwright CLI Native Code Execution Engine
 * - browser_execute_code: Executes async Playwright code snippet with { browser, context, page } scope
 */
module.exports = function registerBrowserCode(server) {
  server.tool(
    'browser_execute_code',
    'Execute custom async Playwright code snippet against active browser/context/page instances.',
    {
      code: z.string().min(1).describe('Async Playwright code snippet e.g. "async ({ page }) => await page.title()"'),
      timeoutMs: z.number().optional().describe('Execution timeout in ms (default: 5000)'),
    },
    async ({ code, timeoutMs }) => {
      try {
        const data = await browserManager.executePlaywrightCode(code, { timeoutMs });
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
