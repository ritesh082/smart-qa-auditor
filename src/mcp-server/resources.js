'use strict';

const fs = require('fs');
const path = require('path');
const browserManager = require('../browser/browserManager');
const memoryManager = require('../memory/memoryManager');

const LOG_FILE = path.resolve(__dirname, '../../logs/agent.log');
const SCREENSHOTS_DIR = path.resolve(__dirname, '../../screenshots');
const DOWNLOADS_DIR = path.resolve(__dirname, '../../downloads');
const WORKFLOW_REPORT_FILE = path.resolve(__dirname, '../../workflowReport.json');

/**
 * MCP Resources Registry
 * Registers read-only resource endpoints conforming to MCP spec:
 * resource://state
 * resource://history
 * resource://logs
 * resource://screenshots/latest
 * resource://downloads/latest
 * resource://report/latest
 */
module.exports = function registerResources(server) {
  // 1. resource://state
  server.resource(
    'browser-state',
    'resource://state',
    async (uri) => {
      const state = browserManager.getState();
      return {
        contents: [
          {
            uri: uri.href,
            text: JSON.stringify(state, null, 2),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );

  // 2. resource://history
  server.resource(
    'action-history',
    'resource://history',
    async (uri) => {
      const history = browserManager.getActionHistory();
      return {
        contents: [
          {
            uri: uri.href,
            text: JSON.stringify(history, null, 2),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );

  // 3. resource://logs
  server.resource(
    'agent-logs',
    'resource://logs',
    async (uri) => {
      let logsText = 'No logs available.';
      if (fs.existsSync(LOG_FILE)) {
        try {
          const lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split('\n');
          logsText = lines.slice(-100).join('\n');
        } catch (err) {
          logsText = `Error reading logs: ${err.message}`;
        }
      }
      return {
        contents: [
          {
            uri: uri.href,
            text: logsText,
            mimeType: 'text/plain',
          },
        ],
      };
    }
  );

  // 4. resource://screenshots/latest
  server.resource(
    'latest-screenshot',
    'resource://screenshots/latest',
    async (uri) => {
      let result = { exists: false, message: 'No screenshot captured yet.' };
      if (fs.existsSync(SCREENSHOTS_DIR)) {
        try {
          const files = fs.readdirSync(SCREENSHOTS_DIR)
            .filter((f) => f.endsWith('.png'))
            .map((f) => {
              const fullPath = path.join(SCREENSHOTS_DIR, f);
              return { name: f, fullPath, stat: fs.statSync(fullPath) };
            })
            .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);

          if (files.length > 0) {
            const latest = files[0];
            result = {
              exists: true,
              filename: latest.name,
              fullPath: latest.fullPath,
              sizeBytes: latest.stat.size,
              timestamp: latest.stat.mtime.toISOString(),
            };
          }
        } catch (err) {
          result = { exists: false, error: err.message };
        }
      }
      return {
        contents: [
          {
            uri: uri.href,
            text: JSON.stringify(result, null, 2),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );

  // 5. resource://downloads/latest
  server.resource(
    'latest-download',
    'resource://downloads/latest',
    async (uri) => {
      let result = { exists: false, message: 'No file downloaded yet.' };
      if (fs.existsSync(DOWNLOADS_DIR)) {
        try {
          const files = fs.readdirSync(DOWNLOADS_DIR)
            .map((f) => {
              const fullPath = path.join(DOWNLOADS_DIR, f);
              return { name: f, fullPath, stat: fs.statSync(fullPath) };
            })
            .filter((f) => f.stat.isFile())
            .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);

          if (files.length > 0) {
            const latest = files[0];
            result = {
              exists: true,
              filename: latest.name,
              fullPath: latest.fullPath,
              sizeBytes: latest.stat.size,
              timestamp: latest.stat.mtime.toISOString(),
            };
          }
        } catch (err) {
          result = { exists: false, error: err.message };
        }
      }
      return {
        contents: [
          {
            uri: uri.href,
            text: JSON.stringify(result, null, 2),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );

  // 6. resource://report/latest
  server.resource(
    'latest-workflow-report',
    'resource://report/latest',
    async (uri) => {
      let reportData = { exists: false, message: 'No workflow report generated yet.' };
      if (fs.existsSync(WORKFLOW_REPORT_FILE)) {
        try {
          const raw = fs.readFileSync(WORKFLOW_REPORT_FILE, 'utf8');
          reportData = JSON.parse(raw);
        } catch (err) {
          reportData = { exists: false, error: err.message };
        }
      }
      return {
        contents: [
          {
            uri: uri.href,
            text: JSON.stringify(reportData, null, 2),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );
};
