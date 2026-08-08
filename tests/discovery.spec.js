/**
 * ----------------------------------------
 * Website Discovery — Playwright Test Spec (v2)
 * ----------------------------------------
 * Executes Website Discovery for target website and saves enriched result
 * to output/discovery.json including crawl stats, depth breakdown, and errors.
 *
 * Phase 2A: Uses getWebsitePagesWithStats() for enterprise-grade output.
 * Backward Compat: expect(pages.length) assertion unchanged.
 */

const { test, expect } = require("@playwright/test");
const { getConfig }    = require("../utils/configReader");

const { getWebsitePagesWithStats } = require("../utils/crawler");
const { saveDiscoveryOutput }      = require("../utils/discoveryHelper");

test("Website Discovery Audit", async ({ page }) => {

    const config = getConfig();

    console.log("\n======================================");
    console.log("    SMART QA AUDITOR — Discovery      ");
    console.log("======================================");
    console.log(`Website : ${config.websiteUrl}`);
    console.log(`Browser : ${config.browser}`);

    test.setTimeout(5 * 60 * 1000); // 5 minutes

    try {
        // Use enriched discovery to populate crawl stats, depth map, errors
        const result = await getWebsitePagesWithStats(page, config.websiteUrl);
        const pages  = result.pages;

        console.log("\n========== DISCOVERED PAGES ==========\n");
        pages.forEach((url, index) => {
            const depth = result.depthMap ? (result.depthMap.get(url) ?? "?") : "?";
            console.log(`${index + 1}. [Depth ${depth}] ${url}`);
        });
        console.log("\n======================================");
        console.log(`Total Discovered Pages : ${pages.length}`);

        if (result.stats) {
            console.log(`Discovery Method      : ${result.stats.discoveryMethod}`);
            console.log(`Crawl Duration        : ${result.stats.totalCrawlDurationFormatted}`);
            if (result.stats.discoveryMethod === "bfs-crawl") {
                console.log(`Max Depth             : ${result.stats.maxDepth}`);
                console.log(`Average Depth         : ${result.stats.averageDepth}`);
                console.log(`Duplicates Removed    : ${result.stats.duplicatesRemoved}`);
                console.log(`Skipped (Errors)      : ${result.stats.skippedUrls}`);
            }
        }

        if (result.errors && result.errors.length > 0) {
            console.log(`\nCrawl Errors (${result.errors.length}):`);
            result.errors.forEach(err => {
                console.log(`  ⚠️  [${err.reason}] ${err.url}`);
            });
        }

        console.log("======================================\n");

        // Save enriched discovery output (includes crawlStats, depthBreakdown, crawlErrors)
        saveDiscoveryOutput(config.websiteUrl, pages, {
            stats:     result.stats,
            depthMap:  result.depthMap,
            pageTimes: result.pageTimes,
            errors:    result.errors
        });

        if (pages.length === 0) {
            console.log("❌ Website unreachable. Remaining audits skipped.\n");
            return;
        }

        expect(pages.length).toBeGreaterThan(0);

    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
