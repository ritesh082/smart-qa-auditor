/**
 * Browser Profiles Subsystem
 * Automatically discovers user profile directories for Chrome, Edge, Brave, and Firefox,
 * resolves profile paths, and checks for profile lock files to prevent session corruption.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

const USER_DATA_ROOTS = {
  chrome: path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\User Data'),
  edge: path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\User Data'),
  brave: path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware\\Brave-Browser\\User Data'),
  firefox: path.join(process.env.APPDATA || '', 'Mozilla\\Firefox\\Profiles'),
};

/**
 * Returns the root user data directory for a given browser ID.
 * @param {string} browserId
 * @returns {string|null}
 */
function getUserDataRoot(browserId) {
  const root = USER_DATA_ROOTS[browserId?.toLowerCase()];
  return root && fs.existsSync(root) ? root : null;
}

/**
 * Discovers user profiles for a given browser ID.
 * @param {string} browserId
 * @returns {Array<{ profileName: string, profilePath: string, browser: string, isDefault: boolean }>}
 */
function discoverProfiles(browserId) {
  const id = (browserId || 'chrome').toLowerCase();
  const root = getUserDataRoot(id);

  if (!root) {
    return [];
  }

  const profiles = [];

  if (id === 'firefox') {
    try {
      const entries = fs.readdirSync(root, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          profiles.push({
            profileName: entry.name,
            profilePath: path.join(root, entry.name),
            browser: id,
            isDefault: entry.name.includes('default'),
          });
        }
      }
    } catch (err) {
      logger.error(`Error reading Firefox profiles from ${root}: ${err.message}`);
    }
    return profiles;
  }

  // Chromium-based browsers (Chrome, Edge, Brave)
  try {
    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const name = entry.name;
        if (name === 'Default' || /^Profile \d+$/i.test(name)) {
          profiles.push({
            profileName: name,
            profilePath: path.join(root, name),
            browser: id,
            isDefault: name === 'Default',
          });
        }
      }
    }
  } catch (err) {
    logger.error(`Error reading profiles from ${root}: ${err.message}`);
  }

  return profiles;
}

/**
 * Resolves the absolute path for a user data directory & profile directory.
 * Returns a dedicated agent profile directory per browser and profile to comply with
 * Chromium's DevTools remote debugging data directory security requirements.
 * @param {string} browserId
 * @param {string} [profileName='Default']
 * @returns {{ userDataDir: string, profileDir: profileName }}
 */
function getProfilePath(browserId, profileName = 'Default') {
  const id = (browserId || 'chrome').toLowerCase();
  const safeProfile = (profileName || 'Default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const agentProfileDir = path.resolve(__dirname, `../../profiles/${id}/${safeProfile}`);

  if (!fs.existsSync(agentProfileDir)) {
    fs.mkdirSync(agentProfileDir, { recursive: true });
  }

  return {
    userDataDir: agentProfileDir,
    profileDir: safeProfile,
  };
}

/**
 * Checks if a profile directory has an active lock file (e.g. in use by another browser process).
 * @param {string} profilePath - Path to profile or user data directory
 * @returns {{ isLocked: boolean, lockFile: string|null }}
 */
function isProfileLocked(profilePath) {
  if (!profilePath || !fs.existsSync(profilePath)) {
    return { isLocked: false, lockFile: null };
  }

  const potentialLocks = [
    path.join(profilePath, 'SingletonLock'),
    path.join(profilePath, 'lockfile'),
    path.join(profilePath, 'parent.lock'),
    path.join(profilePath, '.parentlock'),
  ];

  for (const lockFile of potentialLocks) {
    if (fs.existsSync(lockFile)) {
      // On Windows, SingletonLock is a symlink or lockfile. Try reading/checking if file is locked or exists.
      try {
        const stat = fs.statSync(lockFile);
        if (stat) {
          return { isLocked: true, lockFile };
        }
      } catch (_) {
        return { isLocked: true, lockFile };
      }
    }
  }

  return { isLocked: false, lockFile: null };
}

module.exports = {
  getUserDataRoot,
  discoverProfiles,
  getProfilePath,
  isProfileLocked,
};
