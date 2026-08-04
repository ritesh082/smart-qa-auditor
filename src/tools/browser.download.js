'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.download
 * Waits for file download and saves it inside downloads/ directory.
 */
module.exports = function registerBrowserDownload(server) {
  server.tool(
    'browser_download',
    'Wait for a browser file download and save it to the downloads directory.',
    {
      timeout: z.number().int().min(0).optional().describe('Download timeout in ms (default: 30000)'),
    },
    async (options) => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const data = await browserManager.download(options);
        return successResult({ success: true, ...data, message: 'File downloaded successfully.' });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
