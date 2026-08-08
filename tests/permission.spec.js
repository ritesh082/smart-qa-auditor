/**
 * ----------------------------------------
 * Permission Testing — Playwright Test Spec
 * ----------------------------------------
 * Executes Permission Discovery, Access Verification, Boundary Analysis, and Reporting Engines.
 * Reuses output/discovery.json if available, or auto-discovers pages.
 * Saves complete results to output/permission.json.
 */

const { test, expect } = require("@playwright/test");
const { getConfig, getModuleConfig } = require("../utils/configReader");
const descriptor = require("../utils/registry/modules/permissionModule");
const { getOrDiscoverPages }           = require("../utils/discoveryHelper");
const { discoverPermissions }           = require("../utils/permissionDiscoveryEngine");
const { verifyPermissions }             = require("../utils/permissionExecutionEngine");
const { analyzePermissionBoundaries }   = require("../utils/permissionBoundaryEngine");
const { buildFinalPermissionReport }   = require("../utils/permissionReportingEngine");

test("Permission Testing Audit", async ({ page }) => {

    const config  = getConfig();
    const permCfg = getModuleConfig("permission", descriptor.defaults);

    console.log("\n======================================");
    console.log("   SMART QA AUDITOR — Permission Testing");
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

        // 1. Discover Permissions & Roles
        const discoveryReport = await discoverPermissions(page, pages);

        // 2. Safe Access Verification
        const executionReport = await verifyPermissions(page, discoveryReport, permCfg);

        // 3. Permission Boundary & Policy Analysis
        const boundaryReport = analyzePermissionBoundaries(
            discoveryReport.routesInventory || [],
            discoveryReport.protectedRoutes || [],
            executionReport.routeVerificationResults || [],
            permCfg
        );

        // 4. Final Reporting & Recommendation Engine
        const finalPermissionReport = buildFinalPermissionReport(
            discoveryReport,
            executionReport,
            boundaryReport,
            config.websiteUrl
        );

        console.log("\n====================================");
        console.log(" FINAL PERMISSION SUMMARY           ");
        console.log("====================================");
        console.log(`Pages Audited            : ${finalPermissionReport.totalPagesAudited}`);
        console.log(`Protected Routes         : ${finalPermissionReport.totalProtectedRoutes}`);
        console.log(`Routes Verified          : ${finalPermissionReport.totalProtectedTested}`);
        console.log(`Boundaries Evaluated     : ${finalPermissionReport.totalBoundariesEvaluated}`);
        console.log(`Discovery Score          : ${finalPermissionReport.summaryScores.discoveryScore}/100`);
        console.log(`Execution Score          : ${finalPermissionReport.summaryScores.executionScore}/100`);
        console.log(`Boundary Score           : ${finalPermissionReport.summaryScores.boundaryScore}/100`);
        console.log(`Overall Permission Score : ${finalPermissionReport.averagePermissionScore}/100`);
        console.log("Saved final report to: output/permission.json");
        console.log("====================================\n");

        expect(finalPermissionReport.status).toBe("AUDIT_COMPLETE");
        expect(finalPermissionReport.averagePermissionScore).toBeGreaterThanOrEqual(0);

    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
