'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

const inputSchema = {
  url: z.string().url().refine(
    (u) => /^https?:\/\//i.test(u),
    { message: 'URL must use http:// or https://' }
  ),
};

/**
 * MCP tool: browser.goto
 * Navigates the active page to a URL. Launches browser/context/page if needed.
 */
module.exports = function registerBrowserGoto(server) {
  server.tool(
    'browser_goto',
    'Navigate to a URL. Launches the browser automatically if not already running.',
    inputSchema,
    async ({ url }) => {
      try {
        const { title, url: finalUrl } = await browserManager.goto(url);

        return successResult({
          success: true,
          title,
          url:     finalUrl,
          message: 'Navigation successful.',
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
