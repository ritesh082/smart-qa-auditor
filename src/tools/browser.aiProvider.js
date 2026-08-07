'use strict';

const { z } = require('zod');
const providerManager = require('../providers/providerManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tools for AI Provider Layer
 * - browser_select_provider: Select active AI provider (local, openai, claude, gemini)
 */
module.exports = function registerBrowserAiProvider(server) {
  server.tool(
    'browser_select_provider',
    'Select the active AI provider for browser agent capabilities (supported providers: local, openai, claude, gemini).',
    {
      provider: z.string().describe('Target provider name (e.g. local, openai, claude, gemini)'),
    },
    async ({ provider }) => {
      try {
        providerManager.setActiveProvider(provider);
        const activeName = providerManager.getActiveProviderName();
        const health = await providerManager.healthCheck(activeName);
        return successResult({
          activeProvider: activeName,
          health,
          registeredProviders: providerManager.getRegisteredProviders(),
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
