'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tools for Playwright CLI Storage State
 * - browser_save_storage_state: Saves current browser storage state (cookies, localStorage, sessionStorage)
 * - browser_load_storage_state: Restores browser storage state into active context
 */
module.exports = function registerBrowserStorage(server) {
  server.tool(
    'browser_save_storage_state',
    'Save current browser authentication & storage state (cookies, localStorage, sessionStorage) to file.',
    {
      name: z.string().optional().describe('State identifier name (default: default)'),
      path: z.string().optional().describe('Explicit output json filepath (optional)'),
      outputDir: z.string().optional().describe('Target storage directory (default: storage/)'),
    },
    async (options = {}) => {
      try {
        const data = await browserManager.saveStorageState(options);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'browser_load_storage_state',
    'Load and restore browser authentication & storage state (cookies, localStorage, sessionStorage) from file.',
    {
      path: z.string().optional().describe('Path or filename of storage state JSON file'),
      outputDir: z.string().optional().describe('Target storage directory if path is relative (default: storage/)'),
    },
    async (options = {}) => {
      try {
        const data = await browserManager.loadStorageState(options);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
