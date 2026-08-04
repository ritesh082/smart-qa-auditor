'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.upload
 * Uploads a file to an <input type="file"> element by stable ID.
 */
module.exports = function registerBrowserUpload(server) {
  server.tool(
    'browser_upload',
    'Upload a local file to a file input element by its stable ID (e.g. INPUT_001).',
    {
      id: z.string().min(1).describe('Stable element ID of file input'),
      filePath: z.string().min(1).describe('Absolute local path to file'),
    },
    async ({ id, filePath }) => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const data = await browserManager.upload(id, filePath);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
