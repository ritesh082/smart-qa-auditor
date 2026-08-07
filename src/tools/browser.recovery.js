'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool for Self-Healing Locator Engine
 * - browser_recover_locator: Performs single-pass deterministic self-healing recovery for a failed/broken locator
 */
module.exports = function registerBrowserRecovery(server) {
  server.tool(
    'browser_recover_locator',
    'Perform single-pass deterministic self-healing recovery for a failed or broken element locator.',
    {
      originalLocator: z.string().min(1).describe('Failed stable element ID (e.g. BTN_001) or broken CSS selector'),
      dataTestid: z.string().optional().describe('Expected data-testid hint (optional)'),
      id: z.string().optional().describe('Expected id hint (optional)'),
      name: z.string().optional().describe('Expected name hint (optional)'),
      ariaLabel: z.string().optional().describe('Expected aria-label hint (optional)'),
      labelText: z.string().optional().describe('Expected label text hint (optional)'),
      placeholder: z.string().optional().describe('Expected placeholder hint (optional)'),
      role: z.string().optional().describe('Expected ARIA role hint (optional)'),
      visibleText: z.string().optional().describe('Expected visible text hint (optional)'),
    },
    async ({ originalLocator, ...expectedHints }) => {
      try {
        const data = await browserManager.recoverLocator(originalLocator, expectedHints);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
