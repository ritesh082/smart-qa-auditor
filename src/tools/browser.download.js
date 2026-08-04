'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');

/**
 * MCP tool: browser.download
 * Waits for file download and saves it inside downloads/ directory.
 */
module.exports = function registerBrowserDownload(server) {
  server.tool(
    'browser.download',
    'Wait for a browser file download and save it to the downloads directory.',
    {
      timeout: z.number().int().min(0).optional().describe('Download timeout in ms (default: 30000)'),
    },
    async (options) => {
      if (!browserManager.isRunning()) {
        return result({ success: false, message: 'Browser is not running.' });
      }
      try {
        const data = await browserManager.download(options);
        return result({ success: true, ...data, message: 'File downloaded successfully.' });
      } catch (err) {
        return result({ success: false, message: err.message });
      }
    }
  );
};

function result(payload) {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}
