/**
 * ----------------------------------------
 * Module Registry — Central Plugin Registry
 * ----------------------------------------
 * The single source of truth for all Smart QA Auditor modules.
 *
 * Plug-and-Play Auto-Discovery:
 * Scans utils/registry/modules/*.js automatically at startup.
 * Adding a new module requires ONLY adding its descriptor file to modules/.
 * NO manual imports, NO registry array edits, NO CLI changes.
 *
 * Public API:
 *   getAllAuditModules()    → ModuleDescriptor[]
 *   getReportingModule()   → ModuleDescriptor
 *   getByKey(key)          → ModuleDescriptor | null
 *   getByConfigKey(key)    → ModuleDescriptor | null
 *   getAuditMap()          → { [key]: AuditMapEntry } (backward compat)
 */

"use strict";

const fs   = require("fs");
const path = require("path");

const modulesDir = path.join(__dirname, "modules");

const AUDIT_MODULES = [];
let reportingModule  = null;

// ─────────────────────────────────────────────
// Plug-and-Play Directory Auto-Discovery
// ─────────────────────────────────────────────

if (fs.existsSync(modulesDir)) {
    const files = fs.readdirSync(modulesDir).filter(f => f.endsWith(".js"));
    for (const file of files) {
        try {
            const mod = require(path.join(modulesDir, file));
            if (mod.configKey === "reporting" || mod.key === "reporting") {
                reportingModule = mod;
            } else if (mod.key && mod.name) {
                AUDIT_MODULES.push(mod);
            }
        } catch (err) {
            console.error(`⚠️ Failed to load module descriptor '${file}':`, err.message);
        }
    }
}

// Sort modules by numeric key if applicable, preserving custom order
AUDIT_MODULES.sort((a, b) => {
    const numA = parseInt(a.key, 10);
    const numB = parseInt(b.key, 10);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return a.key.localeCompare(b.key);
});

// Fallback in case reporting module wasn't found
if (!reportingModule) {
    reportingModule = require("./modules/reportingModule");
}

// ─────────────────────────────────────────────
// Internal lookup maps
// ─────────────────────────────────────────────

/** Map keyed by audit selection key ("1", "2", ...) */
const BY_KEY = Object.fromEntries(AUDIT_MODULES.map(m => [m.key, m]));

/** Map keyed by configKey ("discovery", "seo", ...) */
const BY_CONFIG_KEY = Object.fromEntries(
    [...AUDIT_MODULES, reportingModule].map(m => [m.configKey, m])
);

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

/**
 * Returns the ordered list of all registered audit modules
 * (excludes special system modules like Reporting).
 *
 * @returns {Object[]}
 */
function getAllAuditModules() {
    return AUDIT_MODULES;
}

/**
 * Returns the special Reporting module descriptor.
 *
 * @returns {Object}
 */
function getReportingModule() {
    return reportingModule;
}

/**
 * Looks up a module descriptor by its audit selection key.
 *
 * @param {string} key - e.g. "1", "2", "3"
 * @returns {Object|null}
 */
function getByKey(key) {
    return BY_KEY[key] || null;
}

/**
 * Looks up a module descriptor by its moduleConfig key.
 *
 * @param {string} configKey - e.g. "discovery", "seo", "reporting"
 * @returns {Object|null}
 */
function getByConfigKey(configKey) {
    return BY_CONFIG_KEY[configKey] || null;
}

/**
 * Returns a backward-compatible AUDIT_MAP object matching the format
 * previously defined inline in audit.js and playwrightRunner.js.
 *
 * Shape: { "1": { key, name, spec, reportFile }, ... }
 *
 * @returns {Object}
 */
function getAuditMap() {
    const map = {};
    // Filter to positive-integer keys only — excludes auth (key "0") and any
    // future pre-audit gate modules so they never appear in the numbered
    // selection list or the Full Audit shortcut.
    AUDIT_MODULES.filter(m => parseInt(m.key, 10) > 0).forEach(m => {
        map[m.key] = {
            key:        m.key,
            name:       m.name,
            spec:       m.spec,
            reportFile: m.reportFile,
            category:   m.category || "General"
        };
    });
    return map;
}

module.exports = {
    AUDIT_MODULES,
    reportingModule,
    getAllAuditModules,
    getReportingModule,
    getByKey,
    getByConfigKey,
    getAuditMap
};
