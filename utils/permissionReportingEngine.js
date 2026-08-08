/**
 * ----------------------------------------
 * Permission Reporting & Recommendation Engine
 * ----------------------------------------
 * Single Responsibility: Aggregates permission discovery, access verification, and boundary
 * analysis results to generate executive summaries, severity-classified issue breakdowns,
 * prioritized recommendations, explainability logs, and the final output/permission.json report.
 */

"use strict";

const fs   = require("fs");
const path = require("path");

/**
 * Builds the final consolidated Permission report.
 *
 * @param {Object} discoveryReport
 * @param {Object} executionReport
 * @param {Object} boundaryReport
 * @param {string} websiteUrl
 * @returns {Object} Final permission report object
 */
function buildFinalPermissionReport(discoveryReport, executionReport, boundaryReport, websiteUrl) {
    const discoveryScore = discoveryReport.averagePermissionScore || 100;
    const executionScore = executionReport.permissionExecutionScore || 100;
    const boundaryScore  = boundaryReport.permissionBoundaryScore || 100;

    const averagePermissionScore = Math.max(0, Math.min(100, Math.round(
        (discoveryScore + executionScore + boundaryScore) / 3
    )));

    const allFindings = [...(boundaryReport.boundaryFindings || [])];
    const explainability = [];

    // Explainability check 1: Permission Route Discovery
    explainability.push({
        name: "Permission & Protected Route Discovery",
        rule: "Identify protected routes and RBAC markers",
        detectedValue: `${discoveryReport.totalProtectedRoutes || 0} protected route(s) discovered`,
        status: (discoveryReport.totalProtectedRoutes || 0) > 0 ? "PASS" : "WARNING",
        reason: (discoveryReport.totalProtectedRoutes || 0) > 0
            ? "Discovered active protected routes and security tiers"
            : "No explicit protected routes detected on target pages",
        priority: "LOW"
    });

    // Explainability check 2: Access Gate Verification
    explainability.push({
        name: "Access Gate Verification",
        rule: "Enforce authentication gates or 401/403/Redirects on protected routes",
        detectedValue: `${executionReport.unauthorizedRedirects || 0} redirect(s), ${executionReport.forbiddenResponses || 0} 401/403 response(s)`,
        status: (executionReport.accessibleProtectedRoutes || 0) === 0 ? "PASS" : "WARNING",
        reason: (executionReport.accessibleProtectedRoutes || 0) === 0
            ? "All protected routes correctly require authentication or return forbidden status"
            : `${executionReport.accessibleProtectedRoutes} protected route(s) are accessible without authentication`,
        priority: "HIGH"
    });

    // Explainability check 3: Permission Boundary Analysis
    explainability.push({
        name: "Permission Boundary Analysis",
        rule: "Role hierarchy and privilege escalation boundaries must be enforced",
        detectedValue: `${boundaryReport.passedBoundaries || 0}/${boundaryReport.totalBoundariesEvaluated || 0} boundary checks passed`,
        status: (boundaryReport.failedBoundaries || 0) === 0 ? "PASS" : "WARNING",
        reason: (boundaryReport.failedBoundaries || 0) === 0
            ? "Role hierarchy and access boundaries enforce strict privilege isolation"
            : `${boundaryReport.failedBoundaries} permission boundary risk(s) identified`,
        priority: "HIGH"
    });

    const recommendations = [...new Set([
        ...(discoveryReport.recommendations || []),
        ...(executionReport.recommendations || []),
        ...(boundaryReport.recommendations || [])
    ])].filter(Boolean);

    const issueCounts = {
        critical: allFindings.filter(f => f.severity === "CRITICAL").length,
        high: allFindings.filter(f => f.severity === "HIGH").length,
        medium: allFindings.filter(f => f.severity === "MEDIUM").length,
        low: allFindings.filter(f => f.severity === "LOW").length,
        totalIssues: allFindings.length
    };

    const report = {
        websiteUrl: websiteUrl || discoveryReport.websiteUrl || "",
        totalPagesAudited: discoveryReport.totalPagesAudited || 0,
        totalProtectedRoutes: discoveryReport.totalProtectedRoutes || 0,
        totalProtectedTested: executionReport.totalProtectedTested || 0,
        totalBoundariesEvaluated: boundaryReport.totalBoundariesEvaluated || 0,
        averagePermissionScore,
        status: "AUDIT_COMPLETE",
        summaryScores: {
            discoveryScore,
            executionScore,
            boundaryScore
        },
        issueCounts,
        explainability,
        routesInventory: discoveryReport.routesInventory || [],
        protectedRoutes: discoveryReport.protectedRoutes || [],
        rbacMarkers: discoveryReport.rbacMarkers || [],
        hiddenControls: discoveryReport.hiddenControls || [],
        routeVerificationResults: executionReport.routeVerificationResults || [],
        roleHierarchy: boundaryReport.roleHierarchy || {},
        boundaryFindings: boundaryReport.boundaryFindings || [],
        recommendations
    };

    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "permission.json"), JSON.stringify(report, null, 2), "utf8");

    return report;
}

module.exports = {
    buildFinalPermissionReport
};
