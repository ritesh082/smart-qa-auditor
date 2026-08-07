'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tools for Playwright CLI Tracing
 * - browser_start_trace: Starts trace recording on active context
 * - browser_stop_trace: Stops trace recording and exports zip archive
 */
module.exports = function registerBrowserTracing(server) {
  server.tool(
    'browser_start_trace',
    'Start recording a Playwright execution trace (DOM snapshots, network, screenshots, timing).',
    {
      name: z.string().optional().describe('Trace identifier or workflow name'),
      outputDir: z.string().optional().describe('Directory path to store generated trace files (default: traces/)'),
      screenshots: z.boolean().optional().describe('Capture screenshots during trace (default: true)'),
      snapshots: z.boolean().optional().describe('Capture DOM snapshots during trace (default: true)'),
      sources: z.boolean().optional().describe('Include source files in trace (default: true)'),
    },
    async (options = {}) => {
      try {
        const data = await browserManager.startTrace(options);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'browser_stop_trace',
    'Stop recording Playwright trace and export the ZIP archive.',
    {
      path: z.string().optional().describe('Custom target zip file path (optional)'),
    },
    async (options = {}) => {
      try {
        const data = await browserManager.stopTrace(options);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
