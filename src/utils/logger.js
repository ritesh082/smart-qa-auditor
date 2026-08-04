/**
 * Logger utility.
 * Writes timestamped messages to stderr and to logs/agent.log.
 * process.stdout is strictly reserved for MCP JSON-RPC transport messages.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const LOG_DIR = path.resolve(__dirname, '../../logs');
const LOG_FILE = path.join(LOG_DIR, 'agent.log');

// Ensure the logs directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

function timestamp() {
  return new Date().toISOString();
}

function write(level, message) {
  const line = `[${timestamp()}] [${level}] ${message}\n`;
  try {
    fs.appendFileSync(LOG_FILE, line);
  } catch (_) {}

  // In stdio transport mode, process.stdout is strictly reserved for MCP JSON-RPC messages.
  // ALL application log levels (INFO, WARN, DEBUG, ERROR) are written exclusively to process.stderr.
  process.stderr.write(line);
}

const logger = {
  info:  (msg) => write('INFO',  msg),
  warn:  (msg) => write('WARN',  msg),
  error: (msg) => write('ERROR', msg),
  debug: (msg) => write('DEBUG', msg),
};

module.exports = logger;
