/**
 * MCP server — creates the server, registers all tools, connects stdio transport.
 * No browser logic. No Playwright code. No business logic.
 */

'use strict';

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const registerTools = require('../tools/index');
const registerResources = require('./resources');
const browserManager = require('../browser/browserManager');
const logger = require('../utils/logger');

const SERVER_NAME = 'browser-agent';
const SERVER_VERSION = '1.0.0';

let isShuttingDown = false;

async function shutdown(reason) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info(`MCP Server shutting down cleanly (${reason})...`);
  try {
    await browserManager.close();
  } catch (err) {
    logger.error(`Error during browser cleanup on shutdown: ${err.message}`);
  }
  process.exit(0);
}

async function startServer() {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  registerTools(server);
  registerResources(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Attach graceful process signal traps
  process.on('SIGINT', () => shutdown('SIGINT received'));
  process.on('SIGTERM', () => shutdown('SIGTERM received'));
  process.on('SIGHUP', () => shutdown('SIGHUP received'));

  if (process.stdin) {
    process.stdin.on('close', () => shutdown('stdin closed'));
    process.stdin.on('end', () => shutdown('stdin ended'));
  }

  logger.info(`${SERVER_NAME} v${SERVER_VERSION} MCP server running on stdio`);
}

module.exports = { startServer, shutdown };
