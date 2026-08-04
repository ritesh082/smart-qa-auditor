'use strict';

require('dotenv').config({ quiet: true });

const { startServer } = require('./mcp-server/server');
const logger = require('./utils/logger');

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}\n${err.stack}`);
});

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled Rejection: ${reason}`);
});

async function main() {
  logger.info('Browser Agent starting...');
  await startServer();
}

main().catch((err) => {
  logger.error(`Fatal error: ${err.message}`);
  process.exit(1);
});
