/**
 * ----------------------------------------
 * Discovery Helper Module
 * ----------------------------------------
 * Lightweight coordinator for the discovery pipeline.
 *
 * Single Responsibility (SRP):
 * - Check for and reuse existing discovery.json for the same domain
 * - Invoke the Discovery Engine (crawler.js) when a fresh crawl is needed
 * - Delegate report writing to discoveryWriter.js
 * - Return the discovered pages array to callers
 *
 * No business logic lives here. No JSON assembly. No stats computation.
 * No URL normalization. This file only coordinates the above modules.
 *
 * Backward Compatibility:
 * - saveDiscoveryOutput() is re-exported from discoveryWriter.js for callers
 *   such as discovery.spec.js that import it directly from discoveryHelper
 * - getOrDiscoverPages() return type: string[] (unchanged)
 * - discoveryFilePath export: unchanged
 * - ensureOutputDir export: unchanged
 */

const fs   = require("fs");

const { getWebsitePagesWithStats }                          = require("./crawler");
const { isSameDomain }                                      = require("./urlFilter");
const { saveDiscoveryOutput, ensureOutputDir, discoveryFilePath } = require("./discoveryWriter");

// ─────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────

/**
 * Gets discovered pages array. Reuses output/discovery.json if the file exists
 * and was generated for the same target domain. Otherwise runs the full discovery
 * engine and delegates report persistence to discoveryWriter.js.
 *
 * @param {import('@playwright/test').Page} page - Playwright page instance.
 * @param {string} websiteUrl - Target website URL.
 * @returns {Promise<string[]>} Array of discovered page URLs.
 */
async function getOrDiscoverPages(page, websiteUrl) {

    ensureOutputDir();

    // ── Reuse existing discovery data when available and domain matches ────
    if (fs.existsSync(discoveryFilePath)) {
        try {
            const raw  = fs.readFileSync(discoveryFilePath, "utf8");
            const data = JSON.parse(raw);

            if (data && data.unreachable) {
                console.log(`\n❌ Existing Discovery data indicates website is unreachable.`);
                console.log(`❌ Remaining audits skipped.\n`);
                return [];
            }

            if (data && Array.isArray(data.pages) && data.pages.length > 0) {
                const sampleUrl = data.websiteUrl || data.pages[0];
                if (isSameDomain(sampleUrl, websiteUrl)) {
                    console.log(`\n📁 Reusing existing Discovery data from output/discovery.json (${data.pages.length} pages)`);
                    return data.pages;
                }
            }
        } catch {
            // Ignore parse errors — fall through to fresh discovery
        }
    }

    // ── Fresh discovery: run crawler and persist enriched result ──────────
    console.log("\n🔍 Discovery output missing or different domain — Running Website Discovery...");

    const result = await getWebsitePagesWithStats(page, websiteUrl);

    // Delegate all JSON assembly and file writing to discoveryWriter
    saveDiscoveryOutput(websiteUrl, result.pages, {
        stats:     result.stats,
        depthMap:  result.depthMap,
        pageTimes: result.pageTimes,
        errors:    result.errors
    });

    return result.pages;

}

// ─────────────────────────────────────────────
// MODULE EXPORTS
// ─────────────────────────────────────────────

module.exports = {
    // Re-exported from discoveryWriter — backward compat for existing callers
    ensureOutputDir,
    saveDiscoveryOutput,
    discoveryFilePath,
    // Coordinator
    getOrDiscoverPages
};
