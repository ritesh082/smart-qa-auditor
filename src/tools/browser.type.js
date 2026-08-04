'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.type
 * Clears an input element and fills it with the supplied text.
 * Uses Playwright fill() which handles clearing automatically.
 */
module.exports = function registerBrowserType(server) {
  server.tool(
    'browser_type',
    'Type text into an input element by its stable ID. Clears existing content first.',
    {
      id:   z.string().min(1).describe('Stable element ID (INPUT_NNN) from the last browser.read() call'),
      text: z.string().describe('Text to type into the element'),
    },
    async ({ id, text }) => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const data = await browserManager.type(id, text);
        return successResult({ success: true, ...data, message: 'Text entered.' });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};

