'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.askHuman
 * Pauses current browser workflow and prompts human user.
 * Captures state, URL, title, snapshot, and screenshot.
 */
module.exports = function registerBrowserAskHuman(server) {
  server.tool(
    'browser_askHuman',
    'Pause browser workflow and prompt human user for assistance.',
    {
      reason: z.string().min(1).describe('Reason for human intervention'),
      question: z.string().min(1).describe('Question or instructions for human user'),
    },
    async ({ reason, question }) => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const data = await browserManager.askHuman({ reason, question });
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};

