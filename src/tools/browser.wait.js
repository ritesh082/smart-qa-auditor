'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.wait
 * Waits for a fixed duration, navigation, or a specific page load state.
 */
module.exports = function registerBrowserWait(server) {
  server.tool(
    'browser_wait',
    'Wait for a duration (ms), navigation completion, or a specific load state (load | domcontentloaded | networkidle).',
    {
      ms:         z.number().int().min(0).optional().describe('Milliseconds to wait'),
      loadState:  z.enum(['load', 'domcontentloaded', 'networkidle']).optional().describe('Wait for this load state'),
      navigation: z.boolean().optional().describe('Wait for navigation/load to complete'),
      timeout:    z.number().int().min(0).optional().describe('Max wait time in ms (default: 10000)'),
    },
    async (options) => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const data = await browserManager.wait(options);
        return successResult({ success: true, ...data, message: 'Wait complete.' });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};

