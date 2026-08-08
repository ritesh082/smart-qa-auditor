/**
 * ----------------------------------------
 * Configuration Summary Renderer
 * ----------------------------------------
 * Single Responsibility: Renders a formatted pre-audit configuration
 * summary table to the console before the user gives final confirmation.
 *
 * Uses pure ASCII box drawing for maximum terminal compatibility.
 * No external dependencies — only accepts plain data objects.
 *
 * Public API:
 *   renderConfigSummary(websiteUrl, browser, selectedModules,
 *                       moduleConfigs, reportingConfig)
 */

"use strict";

// ─────────────────────────────────────────────
// Internal display helpers
// ─────────────────────────────────────────────

const TOTAL_WIDTH = 68; // total inner width (between side borders)

/** Formats a config value for display. */
function fmtVal(value, type) {
    if (value === undefined || value === null) return "(not set)";
    if (type === "boolean") return value ? "Yes" : "No";
    return String(value);
}

/** Pads or truncates a string to exactly `len` characters. */
function pad(str, len) {
    const s = String(str || "");
    if (s.length >= len) return s.slice(0, len);
    return s + " ".repeat(len - s.length);
}

/** Renders a full-width horizontal rule with optional label. */
function rule(label) {
    if (!label) return `+${"-".repeat(TOTAL_WIDTH)}+`;
    const inner = `  ${label}  `;
    const remaining = TOTAL_WIDTH - inner.length;
    const left  = Math.floor(remaining / 2);
    const right = remaining - left;
    return `+${"-".repeat(left)}${inner}${"-".repeat(right)}+`;
}

/** Renders a two-column data row. */
function row(label, value) {
    const LBL = 36;
    const VAL = TOTAL_WIDTH - LBL - 5; // 5 = "  │ " + trailing " "
    const l = pad(label, LBL);
    const v = pad(value, VAL);
    return `|  ${l}  |  ${v}|`;
}

/** Renders a section header row (single column spanning full width). */
function sectionHeader(title) {
    const t = `  ▸ ${title}`;
    return `|${pad(t, TOTAL_WIDTH)}|`;
}

/** Renders a blank spacer row. */
function spacer() {
    return `|${" ".repeat(TOTAL_WIDTH)}|`;
}

// ─────────────────────────────────────────────
// Public renderer
// ─────────────────────────────────────────────

/**
 * Renders the complete pre-audit configuration summary.
 *
 * @param {string}   websiteUrl      - Target website URL
 * @param {string}   browser         - Browser name (e.g. "chromium")
 * @param {Object[]} selectedModules - Array of module descriptors (from registry)
 * @param {Object}   moduleConfigs   - Map of configKey → config object
 * @param {Object}   reportingConfig - Reporting module config object
 */
function renderConfigSummary(websiteUrl, browser, selectedModules, moduleConfigs, reportingConfig) {
    const reportingModule = require("../registry/modules/reportingModule");

    const lines = [];

    lines.push(rule("SMART QA AUDITOR — CONFIGURATION SUMMARY"));
    lines.push(spacer());
    lines.push(row("Target Website", websiteUrl.slice(0, 28)));
    lines.push(row("Browser", browser));
    lines.push(row("Selected Audits", selectedModules.map(m => m.name).join(", ").slice(0, 28)));
    lines.push(spacer());

    // ── Per-module settings ───────────────────────────────────────
    for (const mod of selectedModules) {
        const cfg = { ...mod.defaults, ...(moduleConfigs[mod.configKey] || {}) };

        lines.push(rule(mod.name.toUpperCase()));
        for (const opt of mod.options) {
            const val = opt.sensitive ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" : fmtVal(cfg[opt.key], opt.type);
            lines.push(row(opt.label, val));
        }
        lines.push(spacer());
    }

    // ── Reporting settings ────────────────────────────────────────
    const repCfg = { ...reportingModule.defaults, ...(reportingConfig || {}) };
    lines.push(rule("REPORTING"));
    for (const opt of reportingModule.options) {
        lines.push(row(opt.label, fmtVal(repCfg[opt.key], opt.type)));
    }
    lines.push(spacer());
    lines.push(rule());

    console.log("\n" + lines.join("\n"));
}

module.exports = { renderConfigSummary };
