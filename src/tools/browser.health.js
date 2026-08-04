'use strict';

const diagnosticsManager = require('../diagnostics/diagnosticsManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.health
 * Returns system health score (0-100), status, state, memory usage, warnings, and recommendations.
 */
module.exports = function registerBrowserHealth(server) {
  server.tool(
    'browser_health',
    'Get system health score, status, memory usage, warnings, and recommendations.',
    {},
    async () => {
      try {
        const health = diagnosticsManager.getHealth();
        return successResult(health);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
