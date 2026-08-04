'use strict';

require('dotenv').config({ quiet: true });
const assert = require('assert');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const registerResources = require('../src/mcp-server/resources');
const browserManager = require('../src/browser/browserManager');

async function runResourcesSmokeTest() {
  console.log('--- Sprint V2.2: MCP Resources smoke test ---\n');

  const server = new McpServer(
    { name: 'test-server', version: '1.0.0' },
    { capabilities: { resources: {} } }
  );

  registerResources(server);

  // Read resource handlers directly from server internal registry
  const registered = server._registeredResources;
  assert.ok(registered['resource://state'], 'resource://state registered');
  assert.ok(registered['resource://history'], 'resource://history registered');
  assert.ok(registered['resource://logs'], 'resource://logs registered');
  assert.ok(registered['resource://screenshots/latest'], 'resource://screenshots/latest registered');
  assert.ok(registered['resource://downloads/latest'], 'resource://downloads/latest registered');
  assert.ok(registered['resource://report/latest'], 'resource://report/latest registered');
  console.log('  ✓ All 6 MCP resources registered successfully');

  // [1] Test resource://state
  console.log('\n[1] Read resource://state');
  const resState = await registered['resource://state'].readCallback(new URL('resource://state'));
  assert.ok(resState.contents && resState.contents.length > 0, 'contents returned');
  assert.strictEqual(resState.contents[0].mimeType, 'application/json', 'mimeType is application/json');
  const parsedState = JSON.parse(resState.contents[0].text);
  assert.strictEqual(parsedState.browserRunning, false, 'browserRunning is false');
  console.log('  ✓ resource://state read successfully');

  // [2] Test resource://history
  console.log('\n[2] Read resource://history');
  const resHistory = await registered['resource://history'].readCallback(new URL('resource://history'));
  assert.strictEqual(resHistory.contents[0].mimeType, 'application/json', 'mimeType is application/json');
  const parsedHistory = JSON.parse(resHistory.contents[0].text);
  assert.ok(Array.isArray(parsedHistory), 'history is array');
  console.log('  ✓ resource://history read successfully');

  // [3] Test resource://logs
  console.log('\n[3] Read resource://logs');
  const resLogs = await registered['resource://logs'].readCallback(new URL('resource://logs'));
  assert.strictEqual(resLogs.contents[0].mimeType, 'text/plain', 'mimeType is text/plain');
  assert.ok(typeof resLogs.contents[0].text === 'string', 'logs text returned');
  console.log('  ✓ resource://logs read successfully');

  console.log('\n✅ All Sprint V2.2 MCP Resources assertions passed.');
}

runResourcesSmokeTest().catch((err) => {
  console.error('❌ Resources smoke test failed:', err);
  process.exit(1);
});
