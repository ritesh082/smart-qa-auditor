/**
 * ----------------------------------------
 * Final Audit Report Consolidator
 * ----------------------------------------
 * Aggregates individual audit module reports from output/ directory:
 * - Discovery
 * - SEO Audit
 * - Accessibility Audit
 * - Performance Audit
 * - Security Audit
 * - Broken Links Audit
 *
 * Computes:
 * - Overall Health Score (0 - 100)
 * - Overall Grade (A+, A, B, C, D, F)
 * - Categorized Issues (Critical, High, Medium, Low)
 * - Actionable Recommendations Summary
 * - Saves output/finalAuditReport.json
 */

const fs = require("fs");
const path = require("path");
const { isSameDomain } = require("./urlFilter");

const outputDir = path.join(__dirname, "..", "output");

/**
 * Calculates letter grade from numerical health score.
 *
 * @param {number} score
 * @returns {string} Grade (A+, A, B, C, D, F)
 */
function calculateGrade(score) {
    if (score >= 90) return "A+";
    if (score >= 80) return "A";
    if (score >= 70) return "B";
    if (score >= 60) return "C";
    if (score >= 50) return "D";
    return "F";
}

/**
 * Reads JSON report file safely and verifies domain match.
 *
 * @param {string} filename
 * @param {string} [websiteUrl] - Target website URL to match against.
 * @returns {Object|null}
 */
function readReportFile(filename, websiteUrl = null) {
    const filePath = path.join(outputDir, filename);
    if (fs.existsSync(filePath)) {
        try {
            const raw = fs.readFileSync(filePath, "utf8");
            const data = JSON.parse(raw);
            if (!data) return null;
            if (websiteUrl) {
                const reportUrl = data.websiteUrl || (Array.isArray(data.pages) && data.pages[0]);
                if (reportUrl && !isSameDomain(reportUrl, websiteUrl)) {
                    return null; // Ignore stale report from a different domain
                }
            }
            return data;
        } catch {
            return null;
        }
    }
    return null;
}

/**
 * Consolidates all module audit results into output/finalAuditReport.json.
 *
 * @param {string} websiteUrl
 * @param {number} [executionTimeMs=0]
 * @returns {Object} Final consolidated audit report.
 */
function generateFinalAuditReport(websiteUrl, executionTimeMs = 0) {

    console.log("\n==============================================");
    console.log(" 📊 GENERATING CONSOLIDATED FINAL AUDIT REPORT");
    console.log("==============================================\n");

    const discovery   = readReportFile("discovery.json", websiteUrl);
    const seo         = readReportFile("seo.json", websiteUrl);
    const accessibility = readReportFile("accessibility.json", websiteUrl);
    const performance = readReportFile("performance.json", websiteUrl);
    const security    = readReportFile("security.json", websiteUrl);
    const brokenLinks       = readReportFile("brokenLinks.json", websiteUrl);
    const functionalTesting = readReportFile("functionalTesting.json", websiteUrl);
    const api               = readReportFile("api.json", websiteUrl);
    const workflow          = readReportFile("workflow.json", websiteUrl);
    const businessLogic     = readReportFile("businessLogic.json", websiteUrl);
    const permission        = readReportFile("permission.json", websiteUrl);
    const compatibility     = readReportFile("compatibility.json", websiteUrl);
    const auth              = readReportFile("auth.json");        // No domain check — loginUrl may differ (SSO/OAuth)

    const moduleScores = [];
    const moduleStatuses = {};

    // 1. Discovery
    moduleStatuses["Discovery"] = discovery && !discovery.unreachable ? "PASS" : "FAILED";

    // 2. SEO
    let seoScore = 0;
    if (seo && typeof seo.averageSeoScore === "number") {
        seoScore = seo.averageSeoScore;
        moduleScores.push(seoScore);
        moduleStatuses["SEO"] = seoScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["SEO"] = "SKIPPED";
    }

    // 3. Accessibility
    let accessibilityScore = 0;
    if (accessibility && typeof accessibility.averageAccessibilityScore === "number") {
        accessibilityScore = accessibility.averageAccessibilityScore;
        moduleScores.push(accessibilityScore);
        moduleStatuses["Accessibility"] = accessibilityScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Accessibility"] = "SKIPPED";
    }

    // 4. Performance
    let performanceScore = 0;
    if (performance && typeof performance.averagePerformanceScore === "number") {
        performanceScore = performance.averagePerformanceScore;
        moduleScores.push(performanceScore);
        moduleStatuses["Performance"] = performanceScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Performance"] = "SKIPPED";
    }

    // 5. Security
    let securityScore = 0;
    if (security && typeof security.averageSecurityScore === "number") {
        securityScore = security.averageSecurityScore;
        moduleScores.push(securityScore);
        moduleStatuses["Security"] = securityScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Security"] = "SKIPPED";
    }

    // 6. Broken Links
    let brokenLinksScore = 100;
    if (brokenLinks && typeof brokenLinks.totalBrokenLinks === "number") {
        if (brokenLinks.totalBrokenLinks > 0) {
            brokenLinksScore = Math.max(0, 100 - brokenLinks.totalBrokenLinks * 10);
            moduleStatuses["Broken Links"] = "FAILED";
        } else {
            brokenLinksScore = 100;
            moduleStatuses["Broken Links"] = "PASS";
        }
        moduleScores.push(brokenLinksScore);
    } else {
        moduleStatuses["Broken Links"] = "SKIPPED";
    }

    // 7. Functional Testing
    let functionalTestingScore = 0;
    if (functionalTesting && typeof functionalTesting.averageFunctionalScore === "number") {
        functionalTestingScore = functionalTesting.averageFunctionalScore;
        moduleScores.push(functionalTestingScore);
        moduleStatuses["Functional Testing"] = functionalTestingScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Functional Testing"] = "SKIPPED";
    }

    // 8. API Testing
    let apiScore = 0;
    if (api && typeof api.averageApiScore === "number") {
        apiScore = api.averageApiScore;
        moduleScores.push(apiScore);
        moduleStatuses["API Testing"] = apiScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["API Testing"] = "SKIPPED";
    }

    // 9. Workflow Testing
    let workflowScore = 0;
    if (workflow && typeof workflow.averageWorkflowScore === "number") {
        workflowScore = workflow.averageWorkflowScore;
        moduleScores.push(workflowScore);
        moduleStatuses["Workflow Testing"] = workflowScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Workflow Testing"] = "SKIPPED";
    }

    // 10. Business Logic Testing
    let businessLogicScore = 0;
    if (businessLogic && typeof businessLogic.averageBusinessLogicScore === "number") {
        businessLogicScore = businessLogic.averageBusinessLogicScore;
        moduleScores.push(businessLogicScore);
        moduleStatuses["Business Logic Testing"] = businessLogicScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Business Logic Testing"] = "SKIPPED";
    }

    // 11. Permission Testing
    let permissionScore = 0;
    if (permission && typeof permission.averagePermissionScore === "number") {
        permissionScore = permission.averagePermissionScore;
        moduleScores.push(permissionScore);
        moduleStatuses["Permission Testing"] = permissionScore >= 60 ? "PASS" : "FAILED";
    } else {
        moduleStatuses["Permission Testing"] = "SKIPPED";
    }

    // Authentication — pre-audit gate, not scored, not included in overallHealthScore
    moduleStatuses["Authentication"] = !auth          ? "NOT_RUN"
        : auth.status === "success"                   ? "PASS"
        : auth.status === "skipped"                   ? "SKIPPED"
        : "FAILED";

    // Overall Health Score
    const overallHealthScore = moduleScores.length > 0
        ? Math.round(moduleScores.reduce((a, b) => a + b, 0) / moduleScores.length)
        : 0;
    const overallGrade = calculateGrade(overallHealthScore);
    const overallResult = overallHealthScore >= 60 ? "PASS" : "FAIL";

    // Categorized Issues Collection
    const criticalIssues = [];
    const highIssues = [];
    const mediumIssues = [];
    const lowIssues = [];

    // Aggregate Security Issues
    if (security && Array.isArray(security.pages)) {
        security.pages.forEach(p => {
            if (p.explainability) {
                p.explainability.forEach(chk => {
                    if (chk.status !== "PASS") {
                        const item = { module: "Security", page: p.url, issue: chk.name, reason: chk.reason, recommendation: chk.recommendation };
                        if (chk.priority === "CRITICAL") criticalIssues.push(item);
                        else if (chk.priority === "HIGH") highIssues.push(item);
                        else if (chk.priority === "MEDIUM") mediumIssues.push(item);
                        else lowIssues.push(item);
                    }
                });
            }
        });
    }

    // Aggregate SEO Issues
    if (seo && Array.isArray(seo.pages)) {
        seo.pages.forEach(p => {
            if (p.explainability) {
                p.explainability.forEach(chk => {
                    if (chk.status !== "PASS") {
                        const item = { module: "SEO", page: p.url, issue: chk.name, reason: chk.reason, recommendation: chk.recommendation };
                        if (chk.priority === "CRITICAL") criticalIssues.push(item);
                        else if (chk.priority === "HIGH") highIssues.push(item);
                        else if (chk.priority === "MEDIUM") mediumIssues.push(item);
                        else lowIssues.push(item);
                    }
                });
            }
        });
    }

    // Aggregate Broken Links Issues
    if (brokenLinks && Array.isArray(brokenLinks.brokenLinksList)) {
        brokenLinks.brokenLinksList.forEach(bl => {
            highIssues.push({
                module: "Broken Links",
                page: bl.sourcePageUrl,
                issue: `Broken Link [${bl.statusCode}]: ${bl.targetUrl}`,
                reason: `Link returned HTTP ${bl.statusCode}`,
                recommendation: bl.recommendation
            });
        });
    }

    // Aggregate Business Logic Boundary Issues
    if (businessLogic && Array.isArray(businessLogic.boundaryFindings)) {
        businessLogic.boundaryFindings.forEach(bf => {
            const item = {
                module: "Business Logic Testing",
                page: websiteUrl,
                issue: bf.type,
                reason: bf.reason,
                recommendation: bf.recommendation
            };
            if (bf.severity === "HIGH") highIssues.push(item);
            else if (bf.severity === "MEDIUM") mediumIssues.push(item);
            else lowIssues.push(item);
        });
    }

    // Aggregate Permission Testing Boundary Issues
    if (permission && Array.isArray(permission.boundaryFindings)) {
        permission.boundaryFindings.forEach(bf => {
            const item = {
                module: "Permission Testing",
                page: bf.resource || websiteUrl,
                issue: bf.type,
                reason: bf.reason,
                recommendation: bf.recommendation
            };
            if (bf.severity === "HIGH") highIssues.push(item);
            else if (bf.severity === "MEDIUM") mediumIssues.push(item);
            else lowIssues.push(item);
        });
    }

    const recommendations = [...new Set([
        ...criticalIssues.map(i => i.recommendation),
        ...highIssues.map(i => i.recommendation),
        ...mediumIssues.map(i => i.recommendation)
    ])].filter(Boolean);

    const finalReport = {
        websiteUrl,
        auditDate: new Date().toISOString(),
        executionTimeMs,
        executionTimeSec: `${(executionTimeMs / 1000).toFixed(1)}s`,
        overallHealthScore,
        overallGrade,
        overallResult,
        moduleScores: {
            discoveryPages: discovery ? discovery.totalPages : 0,
            seoScore,
            accessibilityScore,
            performanceScore,
            securityScore,
            brokenLinksScore,
            functionalTestingScore,
            apiScore,
            workflowScore,
            businessLogicScore,
            permissionScore
        },
        moduleStatuses,
        issueCounts: {
            critical: criticalIssues.length,
            high: highIssues.length,
            medium: mediumIssues.length,
            low: lowIssues.length,
            totalIssues: criticalIssues.length + highIssues.length + mediumIssues.length + lowIssues.length
        },
        criticalIssues,
        highIssues,
        mediumIssues,
        lowIssues,
        recommendations,
        compatibility: compatibility || { status: "not_run" },
        authentication: auth
            ? { status: auth.status, method: auth.method, loginUrl: auth.loginUrl, timestamp: auth.timestamp }
            : { status: "not_run" }
    };

    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "finalAuditReport.json"), JSON.stringify(finalReport, null, 2), "utf8");

    // Print Consolidated Report to Console
    console.log("==============================================");
    console.log("       SMART QA AUDITOR — FINAL REPORT        ");
    console.log("==============================================");
    console.log(`Target Website       : ${websiteUrl}`);
    console.log(`Audit Date           : ${finalReport.auditDate}`);
    console.log(`Execution Time       : ${finalReport.executionTimeSec}`);
    console.log(`Overall Health Score : ${overallHealthScore} / 100`);
    console.log(`Overall Grade        : ${overallGrade}`);
    console.log(`Overall Result       : [${overallResult}]`);
    console.log("----------------------------------------------");
    console.log(" MODULE SCORES & STATUSES:");
    console.log(`   Discovery         : ${moduleStatuses["Discovery"]} (${discovery ? discovery.totalPages : 0} pages)`);
    console.log(`   SEO Audit         : ${moduleStatuses["SEO"]} (${seoScore}/100)`);
    console.log(`   Accessibility     : ${moduleStatuses["Accessibility"]} (${accessibilityScore}/100)`);
    console.log(`   Performance       : ${moduleStatuses["Performance"]} (${performanceScore}/100)`);
    console.log(`   Security Audit    : ${moduleStatuses["Security"]} (${securityScore}/100)`);
    console.log(`   Broken Links Audit: ${moduleStatuses["Broken Links"]} (${brokenLinksScore}/100)`);
    console.log(`   Functional Testing: ${moduleStatuses["Functional Testing"]} (${functionalTestingScore}/100)`);
    console.log(`   API Testing       : ${moduleStatuses["API Testing"]} (${apiScore}/100)`);
    console.log(`   Workflow Testing  : ${moduleStatuses["Workflow Testing"]} (${workflowScore}/100)`);
    console.log(`   Business Logic    : ${moduleStatuses["Business Logic Testing"]} (${businessLogicScore}/100)`);
    console.log(`   Permission Testing: ${moduleStatuses["Permission Testing"]} (${permissionScore}/100)`);
    console.log(`   Authentication    : ${moduleStatuses["Authentication"]}${auth ? ` (${auth.method})` : ""}`);
    console.log("----------------------------------------------");
    console.log(" ISSUES BREAKDOWN:");
    console.log(`   Critical Issues   : ${criticalIssues.length}`);
    console.log(`   High Issues       : ${highIssues.length}`);
    console.log(`   Medium Issues     : ${mediumIssues.length}`);
    console.log(`   Low Issues        : ${lowIssues.length}`);
    console.log("==============================================");
    console.log(" Saved final report to: output/finalAuditReport.json\n");

    return finalReport;

}

module.exports = {
    generateFinalAuditReport
};
