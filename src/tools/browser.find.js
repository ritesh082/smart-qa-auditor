'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.find
 * Looks up an element by its stable ID from the latest browser.read() snapshot.
 * Does NOT re-read the DOM — uses the cached element map.
 */
module.exports = function registerBrowserFind(server) {
  server.tool(
    'browser_find',
    'Find an element by its stable ID (e.g. BTN_001) from the latest browser.read() snapshot. Does not re-read the DOM.',
    { id: z.string().min(1).describe('Stable element ID from the last browser.read() call') },
    async ({ id }) => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const element = await browserManager.find(id);
        return successResult({ success: true, element });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
