'use strict';

require('dotenv').config();

const { startServer } = require('./mcp-server/server');
const logger = require('./utils/logger');

async function main() {
  logger.info('Browser Agent starting...');
  await startServer();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
