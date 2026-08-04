'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');

/**
 * MCP tool: browser.click
 * Clicks an element by stable ID. Validates visibility and enabled state.
 * Automatically scrolls into view and waits for any triggered navigation.
 */
module.exports = function registerBrowserClick(server) {
  server.tool(
    'browser.click',
    'Click an element by its stable ID (e.g. BTN_001). Validates visible + enabled. Waits for navigation if triggered.',
    { id: z.string().min(1).describe('Stable element ID from the last browser.read() call') },
    async ({ id }) => {
      if (!browserManager.isRunning()) {
        return result({ success: false, message: 'Browser is not running.' });
      }
      try {
        const data = await browserManager.click(id);
        return result({ success: true, ...data, message: 'Click successful.' });
      } catch (err) {
        return result({ success: false, message: err.message });
      }
    }
  );
};

function result(payload) {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}

