'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');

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
    'browser.goto',
    'Navigate to a URL. Launches the browser automatically if not already running.',
    inputSchema,
    async ({ url }) => {
      try {
        const { title, url: finalUrl } = await browserManager.goto(url);

        return result({
          success: true,
          title,
          url:     finalUrl,
          message: 'Navigation successful.',
        });
      } catch (err) {
        return result({ success: false, message: err.message });
      }
    }
  );
};

/** Wraps a JSON payload in the MCP content envelope. */
function result(payload) {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}
