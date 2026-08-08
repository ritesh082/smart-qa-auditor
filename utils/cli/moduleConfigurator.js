/**
 * ----------------------------------------
 * Module Configurator
 * ----------------------------------------
 * Single Responsibility: Guides the user through configuring a single
 * module's options interactively via the CLI.
 *
 * Supports three option types:
 *   boolean  → Y/N prompt with default shown
 *   number   → Numeric input with range validation
 *   enum     → Numbered list selection
 *
 * The user can accept all current/default values by answering "N"
 * to "Customize these settings?" — making fast runs effortless.
 *
 * Public API:
 *   configureModule(rl, descriptor, existingConfig)  → Promise<Object>
 *   formatValue(value, type)                         → string  (display helper)
 */

"use strict";

const { askConfirm, askChoice } = require("./confirmPrompt");

// ─────────────────────────────────────────────
// Display Helper
// ─────────────────────────────────────────────

/**
 * Formats a config value for human-readable display.
 *
 * @param {*}      value
 * @param {string} type  - "boolean" | "number" | "enum" | other
 * @returns {string}
 */
function formatValue(value, type) {
    if (value === undefined || value === null) return "(not set)";
    if (type === "boolean") return value ? "Yes  ✓" : "No   ✗";
    return String(value);
}

// ─────────────────────────────────────────────
// Per-option Interactive Prompts
// ─────────────────────────────────────────────

/**
 * Interactively prompts for a single option value.
 *
 * @param {import('readline').Interface} rl
 * @param {Object} option        - Option descriptor from module registry
 * @param {*}      currentValue  - Current (default or previously saved) value
 * @returns {Promise<*>} Validated new value (or currentValue if user pressed Enter)
 */
async function promptOption(rl, option, currentValue) {
    const hintPart = option.hint ? `\n     ℹ  ${option.hint}` : "";

    if (option.type === "boolean") {
        const result = await askConfirm(
            rl,
            `  → ${option.label}${hintPart}`,
            Boolean(currentValue)
        );
        return result;
    }

    if (option.type === "number") {
        const rangePart = (option.min !== undefined && option.max !== undefined)
            ? ` [${option.min}–${option.max}]`
            : "";

        return new Promise((resolve) => {
            function ask() {
                rl.question(
                    `  → ${option.label}${rangePart}${hintPart}\n     Current: ${currentValue}\n     New value (Enter to keep): `,
                    (input) => {
                        const val = (input || "").trim();
                        if (val === "") return resolve(currentValue);

                        const num = parseInt(val, 10);
                        if (isNaN(num)) {
                            console.log("     ❌ Please enter a valid integer.");
                            return ask();
                        }
                        if (option.min !== undefined && num < option.min) {
                            console.log(`     ❌ Minimum allowed value is ${option.min}.`);
                            return ask();
                        }
                        if (option.max !== undefined && num > option.max) {
                            console.log(`     ❌ Maximum allowed value is ${option.max}.`);
                            return ask();
                        }
                        resolve(num);
                    }
                );
            }
            ask();
        });
    }

    if (option.type === "enum") {
        const choices = option.choices || [];
        const currentIdx = Math.max(0, choices.indexOf(currentValue));
        const hintLabel = option.hint ? ` (${option.hint})` : "";
        const idx = await askChoice(
            rl,
            `  → ${option.label}${hintLabel}`,
            choices,
            currentIdx
        );
        return choices[idx];
    }

    if (option.type === "string") {
        const hintLine = option.hint ? `\n     \u2139  ${option.hint}` : "";
        return new Promise((resolve) => {
            rl.question(
                `  \u2192 ${option.label}${hintLine}\n     Current: ${currentValue || "(empty)"}\n     New value (Enter to keep): `,
                (input) => {
                    const val = (input || "").trim();
                    resolve(val === "" ? currentValue : val);
                }
            );
        });
    }

    // Fallback: unknown type — keep current value
    return currentValue;
}

// ─────────────────────────────────────────────
// Module-level Configurator
// ─────────────────────────────────────────────

/**
 * Walks the user through configuring all options for a single module.
 *
 * Shows the current values table first, then asks if the user wants
 * to customize. If not, current values are returned immediately.
 *
 * @param {import('readline').Interface} rl
 * @param {Object} descriptor    - Module descriptor from moduleRegistry
 * @param {Object} existingConfig - Previously saved config values for this module
 *                                  (empty object for fresh start)
 * @returns {Promise<Object>} New configuration object for this module
 */
async function configureModule(rl, descriptor, existingConfig) {
    const { name, defaults, options } = descriptor;

    // Merge: defaults ← existingConfig (saved values always win over hardcoded defaults)
    const currentConfig = { ...defaults, ...existingConfig };

    // ── Section header ────────────────────────────────────────────
    const bar = "─".repeat(56);
    console.log(`\n┌${bar}┐`);
    console.log(`│  ⚙  ${name.toUpperCase().padEnd(50)} │`);
    console.log(`└${bar}┘`);

    // ── Current-value table ───────────────────────────────────────
    console.log("\n  Current Settings:");
    const COL_LABEL = 46;
    const COL_VALUE = 10;
    options.forEach(opt => {
        const val   = currentConfig[opt.key];
        const label = opt.label.slice(0, COL_LABEL).padEnd(COL_LABEL);
        const disp  = formatValue(val, opt.type).padEnd(COL_VALUE);
        console.log(`    ${label}  ${disp}`);
    });

    // ── Ask to customize ──────────────────────────────────────────
    const customize = await askConfirm(rl, "\n  Customize these settings?", false);

    if (!customize) {
        console.log("  ✓ Keeping current settings.\n");
        return { ...currentConfig };
    }

    // ── Interactive option-by-option configuration ─────────────────
    console.log("\n  Configure each option (press Enter to keep the current value):\n");
    const newConfig = {};

    for (const opt of options) {
        const current = currentConfig[opt.key];
        newConfig[opt.key] = await promptOption(rl, opt, current);
    }

    console.log("\n  ✓ Module settings updated.\n");
    return newConfig;
}

module.exports = { configureModule, formatValue };
