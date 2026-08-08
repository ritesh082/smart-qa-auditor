/**
 * ----------------------------------------
 * Business Logic Reporting & Recommendation Engine
 * ----------------------------------------
 * Single Responsibility: Aggregates business rule discovery, constraint execution,
 * and boundary analysis results to generate executive summaries, severity-classified
 * issue breakdowns, prioritized recommendations, explainability logs, and the final
 * output/businessLogic.json report.
 */

"use strict";

const fs   = require("fs");
const path = require("path");

/**
 * Builds the final consolidated Business Logic report.
 *
 * @param {Object} discoveryReport
 * @param {Object} executionReport
 * @param {Object} boundaryReport
 * @param {string} websiteUrl
 * @returns {Object} Final business logic report object
 */
function buildFinalBusinessLogicReport(discoveryReport, executionReport, boundaryReport, websiteUrl) {
    const discoveryScore = discoveryReport.averageBusinessLogicScore || 100;
    const executionScore = executionReport.businessLogicExecutionScore || 100;
    const boundaryScore  = boundaryReport.boundaryScore || 100;

    const averageBusinessLogicScore = Math.max(0, Math.min(100, Math.round(
        (discoveryScore + executionScore + boundaryScore) / 3
    )));

    const allFindings = [...(boundaryReport.boundaryFindings || [])];
    const explainability = [];

    // Explainability check 1: Rule Discovery
    explainability.push({
        name: "Business Rule Discovery",
        rule: "Identify client-side form rules and constraints",
        detectedValue: `${discoveryReport.totalRulesDiscovered || 0} rule(s) discovered`,
        status: (discoveryReport.totalRulesDiscovered || 0) > 0 ? "PASS" : "WARNING",
        reason: (discoveryReport.totalRulesDiscovered || 0) > 0
            ? "Discovered active form validation rules and constraints"
            : "No client-side business validation rules detected on target pages",
        priority: "LOW"
    });

    // Explainability check 2: Constraint Validation Execution
    explainability.push({
        name: "Constraint Validation Execution",
        rule: "Enforce HTML5 checkValidity and required field flags",
        detectedValue: `${(executionReport.totalValidations || 0) - (executionReport.failedValidationsCount || 0)}/${executionReport.totalValidations || 0} valid controls`,
        status: (executionReport.failedValidationsCount || 0) === 0 ? "PASS" : "WARNING",
        reason: (executionReport.failedValidationsCount || 0) === 0
            ? "All input controls satisfy initial constraint validation"
            : `${executionReport.failedValidationsCount} input control(s) failed initial constraint validation`,
        priority: "HIGH"
    });

    // Explainability check 3: Boundary Value Analysis
    explainability.push({
        name: "Boundary Value Analysis",
        rule: "Numeric min/max bounds and text length limits must be valid",
        detectedValue: `${boundaryReport.passedBoundaries || 0}/${boundaryReport.totalBoundaries || 0} boundary checks passed`,
        status: (boundaryReport.failedBoundaries || 0) === 0 ? "PASS" : "WARNING",
        reason: (boundaryReport.failedBoundaries || 0) === 0
            ? "All form input boundaries present valid, non-inverted constraint ranges"
            : `${boundaryReport.failedBoundaries} boundary check(s) flagged inverted or invalid ranges`,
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
        totalRulesDiscovered: discoveryReport.totalRulesDiscovered || 0,
        totalValidations: executionReport.totalValidations || 0,
        totalBoundaries: boundaryReport.totalBoundaries || 0,
        averageBusinessLogicScore,
        status: "AUDIT_COMPLETE",
        summaryScores: {
            discoveryScore,
            executionScore,
            boundaryScore
        },
        issueCounts,
        explainability,
        discoveredRules: discoveryReport.discoveredRules || [],
        executionResults: executionReport.executionResults || [],
        boundaryFindings: boundaryReport.boundaryFindings || [],
        recommendations
    };

    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "businessLogic.json"), JSON.stringify(report, null, 2), "utf8");

    return report;
}

module.exports = {
    buildFinalBusinessLogicReport
};
