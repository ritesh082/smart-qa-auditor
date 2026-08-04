'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');

/**
 * MCP tool: browser.askHuman
 * Pauses current browser workflow and prompts human user.
 * Captures state, URL, title, snapshot, and screenshot.
 */
module.exports = function registerBrowserAskHuman(server) {
  server.tool(
    'browser.askHuman',
    'Pause browser workflow and prompt human user for assistance.',
    {
      reason: z.string().min(1).describe('Reason for human intervention'),
      question: z.string().min(1).describe('Question or instructions for human user'),
    },
    async ({ reason, question }) => {
      if (!browserManager.isRunning()) {
        return result({ success: false, message: 'Browser is not running.' });
      }
      try {
        const data = await browserManager.askHuman({ reason, question });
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

