/**
 * ----------------------------------------
 * Config Reader Module
 * ----------------------------------------
 * Reads and exposes config/config.json to all modules.
 *
 * Public API:
 *   getConfig()                        → Full config object (backward compat)
 *   getModuleConfig(key, defaults)     → Per-module config with fallback to defaults
 */

"use strict";

const fs   = require("fs");
const path = require("path");

const configPath = path.join(__dirname, "..", "config", "config.json");

// ─────────────────────────────────────────────
// Core config reader (unchanged — backward compat)
// ─────────────────────────────────────────────

/**
 * Reads and returns the full config.json object.
 * Throws if file does not exist.
 *
 * @returns {Object}
 */
function getConfig() {
    if (!fs.existsSync(configPath)) {
        throw new Error("config.json not found. Run 'node audit.js' to set up configuration.");
    }
    const raw = fs.readFileSync(configPath, "utf8");
    return JSON.parse(raw);
}

// ─────────────────────────────────────────────
// Per-module config accessor (new — FCA)
// ─────────────────────────────────────────────

/**
 * Returns the module-specific configuration for the given configKey.
 *
 * Merge order (later values win):
 *   moduleDefaults → config.moduleConfig[moduleKey]
 *
 * Never throws — always returns an object with at least the defaults.
 *
 * @param {string} moduleKey   - Module configKey, e.g. "discovery", "accessibility"
 * @param {Object} [moduleDefaults={}] - The module's default values (from its descriptor)
 * @returns {Object} Merged module configuration
 */
function getModuleConfig(moduleKey, moduleDefaults = {}) {
    try {
        const config = getConfig();
        const saved = (config.moduleConfig && config.moduleConfig[moduleKey]) || {};
        return { ...moduleDefaults, ...saved };
    } catch {
        // Config file missing or malformed — return pure defaults
        return { ...moduleDefaults };
    }
}

module.exports = { getConfig, getModuleConfig };