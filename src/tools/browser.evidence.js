'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool for Test Evidence Engine
 * - browser_collect_evidence: Manually or programmatically triggers evidence collection
 */
module.exports = function registerBrowserEvidence(server) {
  server.tool(
    'browser_collect_evidence',
    'Collect complete failure/debugging evidence (screenshot.png, dom.html, metadata.json containing console errors, network failures, trace/video references, and assertion info).',
    {
      workflowStep: z.string().optional().describe('Associated workflow step name if applicable'),
      outputDir: z.string().optional().describe('Custom output evidence directory path'),
    },
    async ({ workflowStep, outputDir }) => {
      try {
        const data = await browserManager.collectEvidence({ workflowStep, outputDir, trigger: 'manual' });
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
