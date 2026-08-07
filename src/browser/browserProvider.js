/**
 * Browser Provider Subsystem
 * Automatically detects installed system browsers (Chrome, Edge, Brave, Firefox),
 * resolves executable paths, and prepares Playwright launch configurations.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

// Standard Windows executable search paths
const WINDOWS_SEARCH_PATHS = {
  chrome: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  ],
  edge: [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
  ],
  brave: [
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'),
  ],
  firefox: [
    'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
    'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Mozilla Firefox\\firefox.exe'),
  ],
};

const BROWSER_DEFS = {
  chrome: {
    id: 'chrome',
    name: 'Google Chrome',
    engine: 'chromium',
    channel: 'chrome',
    paths: WINDOWS_SEARCH_PATHS.chrome,
  },
  edge: {
    id: 'edge',
    name: 'Microsoft Edge',
    engine: 'chromium',
    channel: 'msedge',
    paths: WINDOWS_SEARCH_PATHS.edge,
  },
  brave: {
    id: 'brave',
    name: 'Brave Browser',
    engine: 'chromium',
    channel: null,
    paths: WINDOWS_SEARCH_PATHS.brave,
  },
  firefox: {
    id: 'firefox',
    name: 'Mozilla Firefox',
    engine: 'firefox',
    channel: null,
    paths: WINDOWS_SEARCH_PATHS.firefox,
  },
};

/**
 * Detects installed browsers on the host system.
 * @returns {Array<{ id: string, name: string, engine: string, executablePath: string|null, installed: boolean }>}
 */
function detectInstalledBrowsers() {
  const results = [];

  for (const [id, def] of Object.entries(BROWSER_DEFS)) {
    let detectedPath = null;

    for (const exePath of def.paths) {
      if (exePath && fs.existsSync(exePath)) {
        detectedPath = exePath;
        break;
      }
    }

    results.push({
      id,
      name: def.name,
      engine: def.engine,
      executablePath: detectedPath,
      installed: detectedPath !== null,
    });
  }

  return results;
}

/**
 * Returns supported browser identifiers.
 * @returns {string[]}
 */
function getSupportedBrowsers() {
  return Object.keys(BROWSER_DEFS);
}

/**
 * Resolves the system default browser or fallback installed browser.
 * @returns {{ id: string, name: string, engine: string, executablePath: string|null }}
 */
function getDefaultBrowser() {
  const installed = detectInstalledBrowsers().filter((b) => b.installed);
  if (installed.length > 0) {
    return installed[0];
  }
  // Fallback to bundled Playwright Chromium
  return {
    id: 'default',
    name: 'Playwright Bundled Chromium',
    engine: 'chromium',
    executablePath: null,
    installed: true,
  };
}

/**
 * Resolves configuration for a requested browser name.
 * Throws error if requested browser is unavailable.
 * @param {string} [browserName='default']
 * @returns {{ id: string, name: string, engine: string, executablePath: string|null, channel: string|null }}
 */
function getProvider(browserName = 'default') {
  const normalized = (browserName || 'default').toLowerCase().trim();

  if (normalized === 'default' || normalized === 'chromium') {
    const defBrowser = getDefaultBrowser();
    return {
      id: defBrowser.id,
      name: defBrowser.name,
      engine: defBrowser.engine,
      executablePath: defBrowser.executablePath,
      channel: BROWSER_DEFS[defBrowser.id]?.channel || null,
    };
  }

  const def = BROWSER_DEFS[normalized];
  if (!def) {
    throw new Error(`Unsupported browser "${browserName}". Supported browsers: ${getSupportedBrowsers().join(', ')}, default`);
  }

  const installed = detectInstalledBrowsers().find((b) => b.id === normalized);
  if (!installed || !installed.installed) {
    throw new Error(`Requested browser "${def.name}" (${normalized}) is not installed on this system.`);
  }

  return {
    id: def.id,
    name: def.name,
    engine: def.engine,
    executablePath: installed.executablePath,
    channel: def.channel,
  };
}

module.exports = {
  detectInstalledBrowsers,
  getSupportedBrowsers,
  getDefaultBrowser,
  getProvider,
};
