'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

const launchSchema = {
  browser:       z.string().optional().describe('Target browser (chrome | edge | brave | firefox | default)'),
  profile:       z.string().optional().describe('User profile name (e.g. Default, Profile 1)'),
  headless:      z.boolean().optional().describe('Run in headless mode (default: false)'),
  reuseExisting: z.boolean().optional().describe('Reuse running instance if available (default: true)'),
};

/**
 * MCP tool: browser_launch
 * Launches requested browser and profile. Safe to call multiple times — reuses existing instance by default.
 */
module.exports = function registerBrowserOpen(server) {
  server.tool(
    'browser_launch',
    'Launch browser (Chrome, Edge, Brave, Firefox). Supports explicit browser selection, user profiles, and persistent sessions.',
    launchSchema,
    async (options = {}) => {
      try {
        if (browserManager.isRunning() && options.reuseExisting !== false) {
          const currentBrowser = browserManager.getCurrentBrowser();
          const currentProfile = browserManager.getCurrentProfile();
          return successResult({
            success: true,
            reused: true,
            browser: currentBrowser.id,
            profile: currentProfile,
            message: `Browser (${currentBrowser.name}) already running. Reused existing session.`,
          });
        }

        await browserManager.launch(options);
        const currentBrowser = browserManager.getCurrentBrowser();
        const currentProfile = browserManager.getCurrentProfile();

        return successResult({
          success: true,
          reused: false,
          browser: currentBrowser.id,
          profile: currentProfile,
          message: `${currentBrowser.name} (profile: ${currentProfile}) launched successfully.`,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};


