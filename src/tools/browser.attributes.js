'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool for Playwright CLI Element Attribute Inspection
 * - browser_inspect_attributes: Inspects read-only DOM attributes, ARIA properties, data-* attributes, and computed styles
 */
module.exports = function registerBrowserAttributes(server) {
  server.tool(
    'browser_inspect_attributes',
    'Inspect read-only DOM attributes, ARIA properties, data-* attributes, and computed styles of an element by stable ID (e.g. BTN_001) or CSS selector.',
    {
      id: z.string().min(1).describe('Stable element ID (e.g. BTN_001, INPUT_001) or CSS selector'),
    },
    async ({ id }) => {
      try {
        const data = await browserManager.inspectElementAttributes(id);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
