/**
 * ----------------------------------------
 * Workflow Discovery Engine
 * ----------------------------------------
 * Single Responsibility: Analyzes discovered URLs and path hierarchies to build an
 * internal navigation graph, detect multi-step user funnels, entry/exit points,
 * orphan pages, and dead ends without performing DOM mutations or extra crawling.
 *
 * Capabilities:
 * 1. Internal Navigation Graph Construction (Nodes & Directed Edges)
 * 2. Multi-Step Form & Wizard Flow Detection
 * 3. Authentication & Registration Flow Detection
 * 4. Checkout & E-Commerce Funnel Detection
 * 5. Entry Points, Exit Points, Orphan Pages & Dead End Identification
 * 6. Workflow Quality Scoring & Recommendation Generation
 * 7. Persistence to output/workflow.json
 */

"use strict";

const fs   = require("fs");
const path = require("path");
const { getModuleConfig } = require("./configReader");
const descriptor          = require("./registry/modules/workflowModule");

/**
 * Classifies a page URL into a workflow role based on URL pattern matching.
 *
 * @param {string} urlStr
 * @returns {string} Workflow role name
 */
function classifyPageRole(urlStr) {
    const urlLower = (urlStr || "").toLowerCase();

    if (/\/(login|signin|auth|logout|signout)\b/i.test(urlLower)) return "AUTH";
    if (/\/(register|signup|join|create-account)\b/i.test(urlLower)) return "REGISTRATION";
    if (/\/(cart|checkout|payment|order|purchase)\b/i.test(urlLower)) return "CHECKOUT";
    if (/\/(wizard|setup|onboarding|configurator|step)\b/i.test(urlLower)) return "WIZARD";
    if (/\/(dashboard|app|admin|overview)\b/i.test(urlLower)) return "DASHBOARD";
    if (/\/(profile|account|settings|preferences|user)\b/i.test(urlLower)) return "SETTINGS";
    if (/\/(search|results|find|filter)\b/i.test(urlLower)) return "SEARCH";
    if (/\/(detail|item|product|view)\b/i.test(urlLower)) return "DETAIL";
    if (/\/(thank-you|confirmation|success|complete)\b/i.test(urlLower)) return "EXIT";

    try {
        const u = new URL(urlStr);
        if (u.pathname === "/" || u.pathname === "") return "ENTRY";
    } catch {}

    return "GENERAL";
}

/**
 * Analyzes an array of discovered page URLs and builds the Workflow Graph.
 *
 * @param {string[]} pages - Discovered page URLs
 * @param {string} targetWebsiteUrl - Base target website URL
 * @returns {Object} Complete workflow graph object
 */
function buildWorkflowGraph(pages, targetWebsiteUrl) {
    const nodes = [];
    const edges = [];
    const entryPoints = [];
    const exitPoints = [];
    const orphanPages = [];
    const deadEnds = [];
    const funnels = [];
    const recommendations = [];

    const urlMap = new Map();
    pages.forEach(p => urlMap.set(p, { children: [], parents: [] }));

    // 1. Build Nodes & Classify Roles
    pages.forEach(urlStr => {
        const role = classifyPageRole(urlStr);
        nodes.push({
            url: urlStr,
            role,
            label: `${role} Page (${urlStr})`
        });

        if (role === "ENTRY" || urlStr === targetWebsiteUrl) {
            entryPoints.push(urlStr);
        } else if (role === "EXIT") {
            exitPoints.push(urlStr);
        }
    });

    // Default entry point if none detected
    if (entryPoints.length === 0 && pages.length > 0) {
        entryPoints.push(pages[0]);
    }

    // 2. Infer Path Hierarchy Edges
    pages.forEach(parentUrl => {
        try {
            const parentUrlObj = new URL(parentUrl);
            const parentPath = parentUrlObj.pathname;

            pages.forEach(childUrl => {
                if (parentUrl === childUrl) return;
                try {
                    const childUrlObj = new URL(childUrl);
                    if (childUrlObj.origin !== parentUrlObj.origin) return;

                    const childPath = childUrlObj.pathname;
                    if (childPath.startsWith(parentPath) && parentPath !== childPath) {
                        edges.push({
                            from: parentUrl,
                            to: childUrl,
                            type: "HIERARCHY"
                        });
                        urlMap.get(parentUrl).children.push(childUrl);
                        urlMap.get(childUrl).parents.push(parentUrl);
                    }
                } catch {}
            });
        } catch {}
    });

    // 3. Detect Funnels (Checkout, Multi-step Forms, Wizard)
    const checkoutSteps = pages.filter(p => /\/(cart|checkout|payment|order|confirmation|thank-you)/i.test(p));
    if (checkoutSteps.length > 1) {
        funnels.push({
            name: "Checkout Funnel",
            steps: checkoutSteps
        });
    }

    const wizardSteps = pages.filter(p => /\/(wizard|setup|onboarding|step)/i.test(p));
    if (wizardSteps.length > 1) {
        funnels.push({
            name: "Wizard & Onboarding Sequence",
            steps: wizardSteps
        });
    }

    const authSteps = pages.filter(p => /\/(login|signin|register|signup|auth)/i.test(p));
    if (authSteps.length > 0) {
        funnels.push({
            name: "Authentication & Onboarding Flow",
            steps: authSteps
        });
    }

    // 4. Detect Orphan Pages & Dead Ends
    pages.forEach(p => {
        const info = urlMap.get(p);
        if (info.parents.length === 0 && !entryPoints.includes(p)) {
            orphanPages.push(p);
        }
        if (info.children.length === 0 && !exitPoints.includes(p)) {
            deadEnds.push(p);
        }
    });

    // 5. Score Workflow Quality
    let score = 100;
    if (orphanPages.length > 0) {
        score -= Math.min(20, orphanPages.length * 5);
        recommendations.push(`Ensure orphan pages (${orphanPages.length}) are linked from main navigation menus.`);
    }
    if (deadEnds.length > 5) {
        score -= 10;
        recommendations.push("Provide clear call-to-action buttons or breadcrumb links on leaf destination pages.");
    }
    if (funnels.length === 0 && pages.length > 5) {
        recommendations.push("Design clear multi-step conversion funnels or wizards for key user workflows.");
    }

    const averageWorkflowScore = Math.max(0, Math.min(100, Math.round(score)));

    return {
        websiteUrl: targetWebsiteUrl || (pages.length > 0 ? pages[0] : ""),
        totalPagesAudited: pages.length,
        workflowNodes: nodes,
        workflowEdges: edges,
        funnels,
        entryPoints,
        exitPoints,
        orphanPages,
        deadEnds,
        averageWorkflowScore,
        status: "DISCOVERY_COMPLETE",
        recommendations
    };
}

/**
 * Discovers and builds workflow graph from target page array.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} pageUrls - Discovered page URLs
 * @returns {Promise<Object>} Workflow discovery report object
 */
async function discoverWorkflows(page, pageUrls) {
    const config = getModuleConfig("workflow", descriptor.defaults);
    const maxPages = config.maxWorkflowsPerRun || 50;
    const targetPages = pageUrls.slice(0, maxPages);

    console.log("\n======================================");
    console.log("    STARTING WORKFLOW DISCOVERY ENGINE");
    console.log("======================================");
    console.log(`Discovered : ${pageUrls.length} page(s)`);
    console.log(`Auditing   : ${targetPages.length} page(s) for user funnels & page graphs`);

    const report = buildWorkflowGraph(targetPages, pageUrls[0] || "");

    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "workflow.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("\n====================================");
    console.log("     WORKFLOW DISCOVERY SUMMARY     ");
    console.log("====================================");
    console.log(`Workflow Nodes          : ${report.workflowNodes.length}`);
    console.log(`Workflow Edges          : ${report.workflowEdges.length}`);
    console.log(`Funnels Detected        : ${report.funnels.length}`);
    console.log(`Entry Points            : ${report.entryPoints.length}`);
    console.log(`Exit Points             : ${report.exitPoints.length}`);
    console.log(`Workflow Score          : ${report.averageWorkflowScore}/100`);
    console.log("Saved report to: output/workflow.json");
    console.log("====================================\n");

    return report;
}

module.exports = {
    classifyPageRole,
    buildWorkflowGraph,
    discoverWorkflows
};
