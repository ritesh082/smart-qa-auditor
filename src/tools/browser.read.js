'use strict';

const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.read
 * Returns structured page content for AI reasoning.
 * No parameters required.
 */
module.exports = function registerBrowserRead(server) {
  server.tool(
    'browser_read',
    'Read the current page. Returns a full Browser Snapshot: page info, browser state, headings, buttons (with stable IDs), inputs, links, forms, and visible deduplicated page text.',
    async () => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }

      try {
        const data = await browserManager.read();
        return successResult({ success: true, data });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
