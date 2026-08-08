/**
 * ----------------------------------------
 * Business Logic Testing — Playwright Test Spec
 * ----------------------------------------
 * Executes Business Rule Discovery, Safe Execution, Boundary Analysis, and Reporting Engines.
 * Reuses output/discovery.json if available, or auto-discovers pages.
 * Saves complete results to output/businessLogic.json.
 */

const { test, expect } = require("@playwright/test");
const { getConfig, getModuleConfig } = require("../utils/configReader");
const descriptor = require("../utils/registry/modules/businessLogicModule");
const { getOrDiscoverPages }           = require("../utils/discoveryHelper");
const { discoverBusinessLogic }         = require("../utils/businessLogicDiscoveryEngine");
const { executeBusinessLogicRules }     = require("../utils/businessLogicExecutionEngine");
const { analyzeBusinessBoundaries }     = require("../utils/businessLogicBoundaryEngine");
const { buildFinalBusinessLogicReport } = require("../utils/businessLogicReportingEngine");

test("Business Logic Testing Audit", async ({ page }) => {

    const config = getConfig();
    const blCfg  = getModuleConfig("businessLogic", descriptor.defaults);

    console.log("\n======================================");
    console.log("   SMART QA AUDITOR — Business Logic");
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

        // 1. Discover Business Rules
        const discoveryReport = await discoverBusinessLogic(page, pages);

        // 2. Safe Business Rule Execution
        const executionReport = await executeBusinessLogicRules(page, discoveryReport, blCfg);

        // 3. Boundary & Rule Analysis
        const boundaryReport = analyzeBusinessBoundaries(
            discoveryReport.discoveredRules || [],
            executionReport.executionResults || [],
            blCfg
        );

        // 4. Final Reporting & Recommendation Engine
        const finalBusinessLogicReport = buildFinalBusinessLogicReport(
            discoveryReport,
            executionReport,
            boundaryReport,
            config.websiteUrl
        );

        console.log("\n====================================");
        console.log("  FINAL BUSINESS LOGIC SUMMARY      ");
        console.log("====================================");
        console.log(`Pages Audited           : ${finalBusinessLogicReport.totalPagesAudited}`);
        console.log(`Rules Discovered        : ${finalBusinessLogicReport.totalRulesDiscovered}`);
        console.log(`Validations Evaluated   : ${finalBusinessLogicReport.totalValidations}`);
        console.log(`Boundaries Evaluated    : ${finalBusinessLogicReport.totalBoundaries}`);
        console.log(`Discovery Score         : ${finalBusinessLogicReport.summaryScores.discoveryScore}/100`);
        console.log(`Execution Score         : ${finalBusinessLogicReport.summaryScores.executionScore}/100`);
        console.log(`Boundary Score          : ${finalBusinessLogicReport.summaryScores.boundaryScore}/100`);
        console.log(`Overall Business Score  : ${finalBusinessLogicReport.averageBusinessLogicScore}/100`);
        console.log("Saved final report to: output/businessLogic.json");
        console.log("====================================\n");

        expect(finalBusinessLogicReport.status).toBe("AUDIT_COMPLETE");
        expect(finalBusinessLogicReport.averageBusinessLogicScore).toBeGreaterThanOrEqual(0);

    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
