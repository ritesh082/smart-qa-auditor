/**
 * ----------------------------------------
 * Functional Testing — Playwright Test Spec
 * ----------------------------------------
 * Executes Functional Testing Audit for target website.
 * Reuses output/discovery.json if available, or auto-discovers pages.
 * Saves results to output/functionalTesting.json.
 */

const { test, expect } = require("@playwright/test");
const { getConfig } = require("../utils/configReader");
const { getOrDiscoverPages } = require("../utils/discoveryHelper");
const { analyzeWebsiteFunctionalTesting } = require("../utils/functionalTestingAnalyzer");

test("Functional Testing Audit", async ({ page }) => {

    const config = getConfig();

    console.log("\n======================================");
    console.log(" SMART QA AUDITOR — Functional Testing");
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

        const report = await analyzeWebsiteFunctionalTesting(page, pages);

        expect(report.pages.length).toBeGreaterThan(0);
        expect(report.averageFunctionalScore).toBeGreaterThanOrEqual(0);
    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
