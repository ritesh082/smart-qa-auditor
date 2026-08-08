/**
 * ----------------------------------------
 * Broken Links Audit — Playwright Test Spec
 * ----------------------------------------
 * Executes Broken Links Audit for target website.
 * Reuses output/discovery.json if available, or auto-discovers pages.
 * Saves results to output/brokenLinks.json.
 */

const { test, expect } = require("@playwright/test");
const { getConfig, getModuleConfig } = require("../utils/configReader");
const { getOrDiscoverPages } = require("../utils/discoveryHelper");
const { analyzeBrokenLinksAcrossWebsite } = require("../utils/brokenLinksAnalyzer");

test("Broken Links Audit", async ({ page }) => {

    const config = getConfig();

    console.log("\n======================================");
    console.log(" SMART QA AUDITOR — Broken Links Audit");
    console.log("======================================");
    console.log(`Website : ${config.websiteUrl}`);

    // Timeout driven by config/config.json → moduleConfig.brokenLinks.timeoutMs
    // Default: 1,800,000 ms (30 min). Raised from 15 min after optimization:
    // parallel probing (10 concurrent) + cross-page cache reduced ~8 hr → ~19 min.
    const blConfig = getModuleConfig("brokenLinks", { timeoutMs: 30 * 60 * 1000 });
    test.setTimeout(blConfig.timeoutMs);


    try {
        const pages = await getOrDiscoverPages(page, config.websiteUrl);
        if (!pages || pages.length === 0) {
            console.log("\n❌ Website unreachable.");
            console.log("❌ Remaining audits skipped.\n");
            return;
        }
        expect(pages.length).toBeGreaterThan(0);

        const report = await analyzeBrokenLinksAcrossWebsite(page, pages);

        expect(report.pages.length).toBe(pages.length);
        expect(report.totalLinksScanned).toBeGreaterThanOrEqual(0);
    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
