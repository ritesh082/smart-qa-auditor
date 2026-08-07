'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool for Smart Assertion Engine
 * - browser_assert: Asserts a condition against active page or DOM element
 */
module.exports = function registerBrowserAssert(server) {
  server.tool(
    'browser_assert',
    'Assert a condition against the active browser page or DOM element (types: text, visible, hidden, enabled, disabled, checked, unchecked, value, url, title, count, attribute, css).',
    {
      type: z.string().describe('Assertion type (e.g. text, visible, hidden, enabled, disabled, checked, unchecked, value, url, title, count, attribute, css)'),
      target: z.string().optional().describe('Target stable element ID (e.g. BTN_001) or CSS selector'),
      expected: z.any().optional().describe('Expected value or count'),
      name: z.string().optional().describe('Attribute or CSS property name (required for attribute and css assertion types)'),
      timeoutMs: z.number().optional().describe('Retry timeout in ms for dynamic assertions (default: 2000)'),
    },
    async ({ type, target, expected, name, timeoutMs }) => {
      try {
        const data = await browserManager.assert({ type, target, expected, name }, { timeoutMs });
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
