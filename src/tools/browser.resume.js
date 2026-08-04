'use strict';

const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.resume
 * Resumes agent execution after a human-in-the-loop pause.
 */
module.exports = function registerBrowserResume(server) {
  server.tool(
    'browser_resume',
    'Resume browser workflow after human intervention.',
    {},
    async () => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }
      try {
        const data = await browserManager.resume();
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};

