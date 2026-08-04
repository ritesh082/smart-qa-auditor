'use strict';

const browserManager = require('../browser/browserManager');

/**
 * MCP tool: browser.read
 * Returns structured page content for AI reasoning.
 * No parameters required.
 */
module.exports = function registerBrowserRead(server) {
  server.tool(
    'browser.read',
    'Read the current page. Returns a full Browser Snapshot: page info, browser state, headings, buttons (with stable IDs), inputs, links, forms, and visible deduplicated page text.',
    async () => {
      if (!browserManager.isRunning()) {
        return result({ success: false, message: 'Browser is not running.' });
      }

      try {
        const data = await browserManager.read();
        return result({ success: true, data });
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
