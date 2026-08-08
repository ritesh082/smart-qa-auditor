/**
 * ----------------------------------------
 * CLI Orchestrator
 * ----------------------------------------
 * Master controller for the Smart QA Auditor interactive CLI.
 *
 * Implements the complete FCA (Feature Configuration Architecture) flow:
 *
 *   1.  Banner
 *   2.  Website URL prompt
 *   3.  Previous configuration check & reuse decision
 *   4.  Audit selection (1–6, or 7 for Full Audit)
 *   5.  Discovery prerequisite guard
 *   6.  Per-module interactive configuration
 *   7.  Configuration summary display
 *   8.  Final confirmation
 *   9.  config.json save (flat + moduleConfig — backward compat)
 *   10. Playwright audit sequence execution
 *
 * Single Responsibility (SRP):
 *   - Orchestrate the user flow
 *   - Delegate every discrete concern to a specialist module
 *   - No audit logic, no browser automation, no report generation
 *
 * Backward Compatibility:
 *   - Flat fields (websiteUrl, browser, maxDepth, maxPages,
 *     enableKeyboardNavigation, selectedKeys, selectedAudits)
 *     are always written to config.json so all existing Playwright
 *     specs continue working without modification.
 *
 * Public API:
 *   start() → void  (called from audit.js entry point)
 */

"use strict";

const fs       = require("fs");
const path     = require("path");
const readline = require("readline");

const { askWebsiteUrl }      = require("./urlPrompt");
const { askConfirm, askChoice } = require("./confirmPrompt");
const { configureModule }    = require("./moduleConfigurator");
const { renderConfigSummary } = require("./configSummary");

const registry               = require("../registry/moduleRegistry");
const { runPlaywrightSequence } = require("../playwrightRunner");
const { isSameDomain }       = require("../urlFilter");

const CONFIG_PATH    = path.join(__dirname, "..", "..", "config", "config.json");
const DISCOVERY_PATH = path.join(__dirname, "..", "..", "output", "discovery.json");

// ─────────────────────────────────────────────
// Config I/O helpers
// ─────────────────────────────────────────────

function loadSavedConfig() {
    if (!fs.existsSync(CONFIG_PATH)) return null;
    try {
        return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    } catch {
        return null;
    }
}

function persistConfig(configObj) {
    const dir = path.dirname(CONFIG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(configObj, null, 2), "utf8");
}

// ─────────────────────────────────────────────
// Audit selection helpers
// ─────────────────────────────────────────────

/**
 * Parses and validates a raw user selection string.
 *
 * @param {string} raw         - Raw input, e.g. "1,2,5" or "7" or "all"
 * @param {Object} auditMap    - Registry AUDIT_MAP for key validation
 * @returns {string[]|null}    - Ordered array of valid keys, or null on error
 */
function parseSelections(raw, auditMap) {
    if (!raw || typeof raw !== "string") {
        console.log("\n❌ Input cannot be empty.\n");
        return null;
    }

    const tokens = raw.split(",").map(t => t.trim().toLowerCase()).filter(Boolean);
    if (tokens.length === 0) {
        console.log("\n❌ Input cannot be empty.\n");
        return null;
    }

    const allKeys = Object.keys(auditMap);

    if (tokens.includes("all") || tokens.includes("full")) {
        console.log(`\nℹ️  Full Audit Shortcut Selected — Executing all ${allKeys.length} registered modules.`);
        return [...allKeys];
    }

    const validKeys = [];
    for (const token of tokens) {
        if (token === "0") {                        // Auth — valid pre-audit module (key "0")
            if (!validKeys.includes("0")) validKeys.push("0");
            continue;
        }
        if (!auditMap[token]) {
            console.log(`\n❌ Invalid selection: "${token}". Valid choices are module keys (1–${allKeys.length}), 0 for Auth, or "all" / "full" for Full Audit.\n`);
            return null;
        }
        if (!validKeys.includes(token)) validKeys.push(token);
    }
    return validKeys;
}

/**
 * Interactively prompts the user to select audit modules.
 *
 * @param {import('readline').Interface} rl
 * @param {Object} auditMap
 * @returns {Promise<string[]>}
 */
async function promptAuditSelection(rl, auditMap) {
    const allModules = Object.values(auditMap);
    const authMod = registry.getByKey("0");

    console.log("\n==================================");
    console.log("  Select Audits to Run");
    console.log("==================================");
    if (authMod) console.log(`  0. ${authMod.name}  ← select this to audit a secured app`);
    allModules.forEach(m => console.log(`  ${m.key}. ${m.name}`));
    console.log(`  all / full. Full Enterprise Audit (Run All ${allModules.length} Modules)`);
    console.log("----------------------------------");
    console.log("  Enter numbers separated by commas e.g. 0,1,2,5 or 'all' / 'full'");
    console.log("----------------------------------");

    return new Promise((resolve) => {
        function ask() {
            rl.question("\nChoice:\n> ", (raw) => {
                const keys = parseSelections(raw, auditMap);
                if (!keys) return ask();
                resolve(keys);
            });
        }
        ask();
    });
}

// ─────────────────────────────────────────────
// Discovery prerequisite guard
// ─────────────────────────────────────────────

/**
 * Checks whether discovery data exists for the target domain.
 * If not, offers to prepend Discovery (key "1") to the selection.
 * Returns null if the user declines, signalling the caller to
 * re-show the audit selection menu.
 *
 * @param {import('readline').Interface} rl
 * @param {string}   websiteUrl
 * @param {string[]} selectedKeys
 * @returns {Promise<string[]|null>}
 */
async function guardDiscoveryPrereq(rl, websiteUrl, selectedKeys) {
    if (selectedKeys.includes("1")) return selectedKeys; // discovery already selected

    let hasData = false;
    if (fs.existsSync(DISCOVERY_PATH)) {
        try {
            const data = JSON.parse(fs.readFileSync(DISCOVERY_PATH, "utf8"));
            if (data && Array.isArray(data.pages) && data.pages.length > 0) {
                const sample = data.websiteUrl || data.pages[0];
                try { hasData = isSameDomain(sample, websiteUrl); } catch { /* ignore */ }
            }
        } catch { /* ignore */ }
    }

    if (hasData) return selectedKeys; // existing data is valid for this domain

    console.log("\n⚠️  No discovery data found for this website.");
    const addDiscovery = await askConfirm(rl, "Run Website Discovery first?", true);
    if (addDiscovery) {
        console.log("✅ Discovery (1) added to execution list.");
        return ["1", ...selectedKeys];
    }

    console.log("❌ Cannot run audits without discovery data. Returning to audit selection…");
    return null; // caller will re-show menu
}

// ─────────────────────────────────────────────
// Previous-config reuse
// ─────────────────────────────────────────────

/**
 * REUSE_CHOICE constants for clarity.
 *
 * REUSE    → keep everything from previous run, skip configuration
 * MODIFY   → pre-fill with previous values, walk through all options
 * FRESH    → ignore previous values, use module defaults
 */
const REUSE  = 0;
const MODIFY = 1;
const FRESH  = 2;

/**
 * Checks whether a saved config exists for the same domain and
 * asks how the user wants to proceed.
 *
 * @param {import('readline').Interface} rl
 * @param {string} websiteUrl
 * @param {Object|null} saved
 * @returns {Promise<number|null>}   REUSE | MODIFY | FRESH | null (no saved config)
 */
async function askPreviousConfigAction(rl, websiteUrl, saved) {
    if (!saved) return null;

    // Domain must match
    const sameDomain = (() => {
        try {
            return saved.websiteUrl && isSameDomain(saved.websiteUrl, websiteUrl);
        } catch { return false; }
    })();
    if (!sameDomain) return null;

    // There must be meaningful moduleConfig saved
    const hasMC = saved.moduleConfig && Object.keys(saved.moduleConfig).length > 0;
    if (!hasMC) return null;

    const prevAudits = (saved.selectedAudits || []).join(", ") || "unknown";
    console.log(`\n✅ Previous configuration found.`);
    console.log(`   Website    : ${saved.websiteUrl}`);
    console.log(`   Last Audits: ${prevAudits}`);

    return await askChoice(rl, "What would you like to do?", [
        "Reuse previous configuration (skip setup)",
        "Modify previous configuration",
        "Start fresh with default settings"
    ], REUSE);
}

// ─────────────────────────────────────────────
// Config persistence builder
// ─────────────────────────────────────────────

/**
 * Purges JSON report files from output/ directory if they belong to a different domain.
 *
 * @param {string} targetWebsiteUrl
 */
function purgeStaleReportsForDifferentDomain(targetWebsiteUrl) {
    const outputDir = path.join(__dirname, "..", "..", "output");
    if (!fs.existsSync(outputDir)) return;

    try {
        const files = fs.readdirSync(outputDir).filter(f => f.endsWith(".json"));
        for (const file of files) {
            const filePath = path.join(outputDir, file);
            try {
                const raw = fs.readFileSync(filePath, "utf8");
                const data = JSON.parse(raw);
                const reportUrl = data.websiteUrl || (Array.isArray(data.pages) && data.pages[0]) || data.loginUrl;
                if (reportUrl && !isSameDomain(reportUrl, targetWebsiteUrl)) {
                    console.log(`🧹 Purged stale report from previous domain (${file})`);
                    fs.unlinkSync(filePath);
                    // Auth session is tied to the same login domain — purge together
                    if (file === "auth.json") require("../auth/authStateManager").clearAuthState();
                }
            } catch {
                // Ignore parse error
            }
        }
    } catch {
        // Ignore folder read error
    }
}

/**
 * Builds and writes config.json.
 *
 * Writes BOTH:
 *   - Flat fields (for backward compat with existing Playwright specs)
 *   - moduleConfig (for FCA per-module settings)
 *
 * @param {string}   websiteUrl
 * @param {string[]} selectedKeys
 * @param {Object[]} selectedModules
 * @param {Object}   moduleConfigs   - Map configKey → config object
 */
function buildAndPersistConfig(websiteUrl, selectedKeys, selectedModules, moduleConfigs) {
    // Clean stale outputs from previous target domains before saving new config
    purgeStaleReportsForDifferentDomain(websiteUrl);

    const discoveryCfg    = moduleConfigs.discovery    || registry.getByConfigKey("discovery").defaults;
    const accessibilityCfg = moduleConfigs.accessibility || registry.getByConfigKey("accessibility").defaults;

    const config = {
        // ── Flat fields (backward compat) ─────────────────────────
        websiteUrl,
        browser:                  "chromium",
        sitemapUrl:               null,
        maxDepth:                 discoveryCfg.maxDepth  ?? 5,
        maxPages:                 discoveryCfg.maxPages  ?? 300,
        enableKeyboardNavigation: accessibilityCfg.enableKeyboardNavigation ?? false,
        selectedKeys,
        selectedAudits:           selectedModules.map(m => m.name),
        // ── Per-module config (FCA) ───────────────────────────────
        moduleConfig:             moduleConfigs
    };

    persistConfig(config);
    return config;
}

// ─────────────────────────────────────────────
// MAIN FLOW
// ─────────────────────────────────────────────

async function start() {
    const rl = readline.createInterface({
        input:  process.stdin,
        output: process.stdout
    });

    console.clear();
    console.log("╔══════════════════════════════════════╗");
    console.log("║   SMART QA AUDITOR  —  v3.0          ║");
    console.log("║   Interactive Enterprise Platform     ║");
    console.log("╚══════════════════════════════════════╝");

    const auditMap       = registry.getAuditMap();
    const reportingMod   = registry.getReportingModule();

    try {
        // ── Step 1: Website URL ───────────────────────────────────
        const websiteUrl = await askWebsiteUrl(rl);

        // ── Step 2: Previous config check ────────────────────────
        const saved          = loadSavedConfig();
        const previousAction = await askPreviousConfigAction(rl, websiteUrl, saved);

        // ── Step 3: Audit selection ───────────────────────────────
        let selectedKeys;
        if (previousAction === REUSE && saved.selectedKeys) {
            selectedKeys = saved.selectedKeys;
            console.log(`\n✓ Reusing previous audit selection: ${selectedKeys.join(", ")}`);
        } else {
            selectedKeys = await promptAuditSelection(rl, auditMap);
        }

        // ── Step 4: Discovery prerequisite guard (retry loop) ────
        while (true) {
            const guarded = await guardDiscoveryPrereq(rl, websiteUrl, selectedKeys);
            if (guarded !== null) {
                selectedKeys = guarded;
                break;
            }
            // User declined discovery — re-show audit selection
            selectedKeys = await promptAuditSelection(rl, auditMap);
        }

        // ── Step 5: Resolve selected module descriptors ───────────
        const selectedModules = selectedKeys
            .map(k => registry.getByKey(k))
            .filter(Boolean);

        // ── Step 6: Per-module configuration ─────────────────────
        const moduleConfigs = {};

        if (previousAction === REUSE) {
            // No interactive configuration — clone previous values
            console.log("\n✓ Reusing all previous module configurations.");
            [...selectedModules, reportingMod].forEach(mod => {
                moduleConfigs[mod.configKey] = {
                    ...mod.defaults,
                    ...((saved.moduleConfig || {})[mod.configKey] || {})
                };
            });
        } else {
            // MODIFY: pre-fill with saved values
            // FRESH or null: start from module defaults
            const isMODIFY = previousAction === MODIFY;
            if (isMODIFY) {
                console.log("\n📝 Modifying previous configuration.");
                console.log("   Press Enter on any option to keep the existing value.\n");
            } else {
                console.log("\n🆕 Starting fresh — module defaults are shown.");
                console.log("   Press Enter on any option to accept the default.\n");
            }

            const base = isMODIFY ? (saved?.moduleConfig || {}) : {};

            for (const mod of selectedModules) {
                moduleConfigs[mod.configKey] = await configureModule(
                    rl, mod, base[mod.configKey] || {}
                );
            }

            // Always configure Reporting
            moduleConfigs[reportingMod.configKey] = await configureModule(
                rl, reportingMod, base[reportingMod.configKey] || {}
            );
        }

        // ── Step 7: Configuration summary ────────────────────────
        renderConfigSummary(
            websiteUrl,
            "chromium",
            selectedModules,
            moduleConfigs,
            moduleConfigs[reportingMod.configKey]
        );

        // ── Step 8: Final confirmation ────────────────────────────
        const proceed = await askConfirm(rl, "\n🚀 Start audit with this configuration?", true);
        if (!proceed) {
            console.log("\n❌ Audit cancelled. Run 'node audit.js' to start again.\n");
            rl.close();
            return;
        }

        // ── Step 9: Persist config ────────────────────────────────
        const finalConfig = buildAndPersistConfig(
            websiteUrl, selectedKeys, selectedModules, moduleConfigs
        );

        console.log("\n===========================================");
        console.log(`✅ Configuration saved.`);
        console.log(`✅ Website  : ${websiteUrl}`);
        console.log(`✅ Audits   : ${selectedModules.map(m => m.name).join(", ")}`);
        console.log("===========================================\n");

        rl.close();

        // ── Step 9.5: Authentication [if selected] ────────────────
        // Browser lifecycle is intentionally centralized here in the platform orchestrator.
        // Extract to a BrowserManager only if future modules require direct browser ownership.
        const authCfg = (finalConfig.moduleConfig || {}).authentication || {};
        if (authCfg.enabled) {
            if (!authCfg.loginUrl) {
                console.log("\n⚠️  Authentication enabled but loginUrl is empty — skipping.\n");
            } else {
                const { chromium }                      = require("@playwright/test");
                const { runAuth }                       = require("../auth/authOrchestrator");
                const { saveAuthState, saveAuthReport } = require("../auth/authStateManager");

                console.log("\n==========================================");
                console.log("  🔐 AUTHENTICATION");
                console.log("==========================================");
                console.log(`  Login URL : ${authCfg.loginUrl}\n`);

                const browser = await chromium.launch({ headless: false });
                const context = await browser.newContext();
                const page    = await context.newPage();

                const result  = await runAuth(page, authCfg);

                if (result.status === "success") await saveAuthState(context);
                await saveAuthReport(result.status, result.method, authCfg.loginUrl);
                await browser.close().catch(() => {});

                if (result.status === "aborted") {
                    console.log("\n❌ Audit aborted by user.\n");
                    process.exit(1);
                }
                if (result.status !== "success") {
                    console.log("\n⚠️  Proceeding without authentication.\n");
                }
            }
        }

        // ── Step 10: Execute Playwright sequence ──────────────────
        const auditItems = selectedKeys.map(k => {
            const mod = registry.getByKey(k);
            return { key: mod.key, name: mod.name, spec: mod.spec, reportFile: mod.reportFile };
        }).filter(item => item.spec !== null); // Exclude pre-audit gates (auth has spec: null)

        await runPlaywrightSequence(finalConfig.browser, auditItems);

    } catch (err) {
        console.error("\n❌ Unexpected error in CLI orchestrator:", err.message);
        if (process.env.DEBUG) console.error(err.stack);
        rl.close();
        process.exit(1);
    }
}

module.exports = { start, parseSelections };
