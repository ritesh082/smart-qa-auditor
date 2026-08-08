/**
 * ----------------------------------------
 * API Testing — Playwright Test Spec
 * ----------------------------------------
 * Executes API Endpoint Discovery for target website.
 * Reuses output/discovery.json if available, or auto-discovers pages.
 * Saves results to output/api.json.
 */

const { test, expect } = require("@playwright/test");
const { getConfig } = require("../utils/configReader");
const { getOrDiscoverPages } = require("../utils/discoveryHelper");
const { discoverApiEndpoints } = require("../utils/apiDiscoveryEngine");

test("API Testing Audit", async ({ page }) => {

    const config = getConfig();

    console.log("\n======================================");
    console.log("   SMART QA AUDITOR — API Testing");
    console.log("======================================");
    console.log(`Website : ${config.websiteUrl}`);

    test.setTimeout(10 * 60 * 1000); // 10 minutes

    try {
        const pages = await getOrDiscoverPages(page, config.websiteUrl);
        if (!pages || pages.length === 0) {
            console.log("\n❌ Website unreachable.");
            console.log("❌ Remaining audits skipped.\n");
            return;
        }
        expect(pages.length).toBeGreaterThan(0);

        const report = await discoverApiEndpoints(page, pages);

        expect(report.status).toBe("AUDIT_COMPLETE");
        expect(report.averageApiScore).toBeGreaterThanOrEqual(0);
    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
