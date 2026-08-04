/**
 * MCP server — creates the server, registers all tools, connects stdio transport.
 * No browser logic. No Playwright code. No business logic.
 */

'use strict';

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const registerTools = require('../tools/index');
const logger = require('../utils/logger');

const SERVER_NAME = 'browser-agent';
const SERVER_VERSION = '1.0.0';

async function startServer() {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  registerTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info(`${SERVER_NAME} v${SERVER_VERSION} MCP server running on stdio`);
}

module.exports = { startServer };
