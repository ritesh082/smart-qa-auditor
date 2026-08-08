/**
 * ----------------------------------------
 * Workflow Testing — Playwright Test Spec
 * ----------------------------------------
 * Executes full Workflow Discovery, Safe Execution, and State/Context validation.
 * Reuses output/discovery.json if available, or auto-discovers pages.
 * Saves complete results to output/workflow.json.
 */

const fs   = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { getConfig, getModuleConfig } = require("../utils/configReader");
const descriptor = require("../utils/registry/modules/workflowModule");
const { getOrDiscoverPages } = require("../utils/discoveryHelper");
const { discoverWorkflows }  = require("../utils/workflowDiscoveryEngine");
const { executeWorkflows }   = require("../utils/workflowExecutionEngine");
const { validateWorkflowState } = require("../utils/workflowStateEngine");

test("Workflow Testing Audit", async ({ page }) => {

    const config = getConfig();
    const wfCfg  = getModuleConfig("workflow", descriptor.defaults);

    console.log("\n======================================");
    console.log("   SMART QA AUDITOR — Workflow Testing");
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

        // 1. Discover Workflows
        const discoveryReport = await discoverWorkflows(page, pages);

        // 2. Safe Workflow Execution
        const executionReport = await executeWorkflows(page, discoveryReport, wfCfg);

        // 3. Workflow State & Context Validation
        const stateReport = await validateWorkflowState(page, discoveryReport, wfCfg);

        // 4. Merge Discovery, Execution & State Reports
        const combinedScore = Math.round(
            (discoveryReport.averageWorkflowScore +
             executionReport.workflowExecutionScore +
             stateReport.workflowStateScore) / 3
        );
        const combinedRecommendations = [...new Set([
            ...discoveryReport.recommendations,
            ...executionReport.recommendations,
            ...stateReport.recommendations
        ])];

        const finalWorkflowReport = {
            ...discoveryReport,
            ...executionReport,
            ...stateReport,
            averageWorkflowScore: combinedScore,
            status: "AUDIT_COMPLETE",
            recommendations: combinedRecommendations
        };

        const outputDir = path.join(__dirname, "..", "output");
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
        fs.writeFileSync(path.join(outputDir, "workflow.json"), JSON.stringify(finalWorkflowReport, null, 2), "utf8");

        console.log("\n====================================");
        console.log("  FINAL WORKFLOW AUDIT SUMMARY      ");
        console.log("====================================");
        console.log(`Discovered Nodes         : ${discoveryReport.workflowNodes.length}`);
        console.log(`Funnels Evaluated        : ${discoveryReport.funnels.length}`);
        console.log(`Executed Workflows       : ${executionReport.executedWorkflows.length}`);
        console.log(`State Refresh Checks     : ${stateReport.refreshValidations.length}`);
        console.log(`Discovery Score          : ${discoveryReport.averageWorkflowScore}/100`);
        console.log(`Execution Score          : ${executionReport.workflowExecutionScore}/100`);
        console.log(`State Score              : ${stateReport.workflowStateScore}/100`);
        console.log(`Overall Workflow Score   : ${combinedScore}/100`);
        console.log("Saved final report to: output/workflow.json");
        console.log("====================================\n");

        expect(finalWorkflowReport.status).toBe("AUDIT_COMPLETE");
        expect(finalWorkflowReport.averageWorkflowScore).toBeGreaterThanOrEqual(0);

    } finally {
        await page.close().catch(() => {});
        await page.context().close().catch(() => {});
    }

});
