'use strict';

const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.launch
 * Launches Chromium. Safe to call multiple times — reuses existing instance.
 */
module.exports = function registerBrowserOpen(server) {
  server.tool(
    'browser_launch',
    'Launch the Chromium browser. Safe to call multiple times — reuses the existing instance.',
    async () => {
      try {
        if (browserManager.isRunning()) {
          return successResult({ success: true, message: 'Browser already running.' });
        }

        await browserManager.launch();
        return successResult({ success: true, message: 'Browser launched successfully.' });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};

