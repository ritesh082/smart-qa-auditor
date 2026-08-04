'use strict';

const diagnosticsManager = require('../diagnostics/diagnosticsManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser.capabilities
 * Returns agent version, SDK versions, Node/OS metadata, available tools, supported features, and resource URIs.
 */
module.exports = function registerBrowserCapabilities(server) {
  server.tool(
    'browser_capabilities',
    'Get agent capabilities, version info, environment platform metadata, and supported resources.',
    {},
    async () => {
      try {
        const capabilities = diagnosticsManager.getCapabilities();
        return successResult(capabilities);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
