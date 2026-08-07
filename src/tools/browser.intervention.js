'use strict';

const fs = require('fs');
const path = require('path');
const browserManager = require('../browser/browserManager');
const interventionDetector = require('../browser/interventionDetector');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tool: browser_intervention
 * Inspects active page for human intervention triggers (Login, CAPTCHA, OTP, Cloudflare, OAuth).
 * Captures screenshot and automatically pauses workflow if human intervention is required.
 */
module.exports = function registerBrowserIntervention(server) {
  server.tool(
    'browser_intervention',
    'Detect if human intervention (Login, CAPTCHA, OTP, 2FA, Cloudflare, OAuth) is required on the current page.',
    {},
    async () => {
      if (!browserManager.isRunning()) {
        return errorResult('Browser is not running.');
      }

      try {
        const page = await browserManager.getPage();
        if (!page || page.isClosed()) {
          return errorResult('No active page available.');
        }

        const analysis = await interventionDetector.detect(page);

        if (analysis.interventionDetected) {
          // Play system buzzer alert
          try {
            process.stderr.write('\x07');
          } catch (_) {}

          // Ensure screenshots directory exists
          const screenshotsDir = path.resolve(__dirname, '../../screenshots');
          if (!fs.existsSync(screenshotsDir)) {
            fs.mkdirSync(screenshotsDir, { recursive: true });
          }

          const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotFilename = `intervention_${timestampStr}.png`;
          const screenshotPath = path.join(screenshotsDir, screenshotFilename);

          await page.screenshot({ path: screenshotPath, fullPage: true });

          // Pause state via browserManager
          await browserManager.setPaused(true, analysis.reason);

          return successResult({
            ...analysis,
            screenshotPath,
          });
        }

        return successResult({
          ...analysis,
          screenshotPath: null,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
