'use strict';

const browserManager = require('../browser/browserManager');

/**
 * MCP tool: browser.launch
 * Launches Chromium. Safe to call multiple times — reuses existing instance.
 */
module.exports = function registerBrowserOpen(server) {
  server.tool(
    'browser.launch',
    'Launch the Chromium browser. Safe to call multiple times — reuses the existing instance.',
    async () => {
      try {
        if (browserManager.isRunning()) {
          return result({ success: true, message: 'Browser already running.' });
        }

        await browserManager.launch();
        return result({ success: true, message: 'Browser launched successfully.' });
      } catch (err) {
        return result({ success: false, message: err.message });
      }
    }
  );
};

/** Wraps a JSON payload in the MCP content envelope. */
function result(payload) {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}

