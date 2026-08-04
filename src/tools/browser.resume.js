'use strict';

const browserManager = require('../browser/browserManager');

/**
 * MCP tool: browser.resume
 * Resumes agent execution after a human-in-the-loop pause.
 */
module.exports = function registerBrowserResume(server) {
  server.tool(
    'browser.resume',
    'Resume browser workflow after human intervention.',
    {},
    async () => {
      if (!browserManager.isRunning()) {
        return result({ success: false, message: 'Browser is not running.' });
      }
      try {
        const data = await browserManager.resume();
        return result(data);
      } catch (err) {
        return result({ success: false, message: err.message });
      }
    }
  );
};

function result(payload) {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}

