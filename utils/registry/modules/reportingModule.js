/**
 * ----------------------------------------
 * Reporting Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for Report Generation.
 *
 * This is a special module — it has no spec file and does not
 * appear in the audit selection menu. It is always presented
 * during configuration to let users control report output format.
 *
 * configKey: "reporting"
 */

"use strict";

module.exports = {
    key:        "reporting",  // Not a numbered audit key
    name:       "Reporting",
    spec:       null,          // No Playwright spec — runs via reportConsolidator
    reportFile: "finalAuditReport.json",
    configKey:  "reporting",

    defaults: {
        generateJsonReport:      true,
        generateHtmlReport:      false,
        generateExecutiveReport: false,
        showRecommendations:     true,
        showTechnicalDetails:    true
    },

    options: [
        {
            key:     "generateJsonReport",
            label:   "Generate JSON reports (per module + final consolidated)",
            type:    "boolean",
            default: true
        },
        {
            key:     "generateHtmlReport",
            label:   "Generate HTML audit report",
            type:    "boolean",
            default: false,
            hint:    "Visual report viewable in any browser"
        },
        {
            key:     "generateExecutiveReport",
            label:   "Generate executive summary report",
            type:    "boolean",
            default: false,
            hint:    "High-level summary suitable for non-technical stakeholders"
        },
        {
            key:     "showRecommendations",
            label:   "Include actionable recommendations in reports",
            type:    "boolean",
            default: true
        },
        {
            key:     "showTechnicalDetails",
            label:   "Include technical details and raw metrics",
            type:    "boolean",
            default: true
        }
    ]
};
