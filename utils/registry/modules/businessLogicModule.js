/**
 * Business Logic Testing Module Descriptor
 * Purpose:        Registers the Business Logic Testing module in the platform registry.
 * Responsibility: FCA descriptor only — declares key, spec, configKey, defaults, and options.
 * Dependencies:   None
 */

"use strict";

module.exports = {
    key:        "10",
    name:       "Business Logic Testing",
    spec:       "tests/businessLogic.spec.js",
    reportFile: "businessLogic.json",
    configKey:  "businessLogic",

    defaults: {
        enabled:                      true,
        maxPagesPerRun:               20,
        timeoutMs:                    30000,
        validateRequiredFields:       true,
        validateConditionalFields:    true,
        validateNumericRules:         true,
        validateDateRules:            true,
        validateDuplicateRules:       true,
        validateBusinessCalculations: true,
        validateWorkflowRules:        true
    },

    options: [
        {
            key:     "enabled",
            label:   "Enable Business Logic Testing module",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateRequiredFields",
            label:   "Validate mandatory field constraints and validation triggers",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateConditionalFields",
            label:   "Analyze dependent fields and conditional visibility rules",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateNumericRules",
            label:   "Audit numeric bounds, ranges, and format constraints",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateDateRules",
            label:   "Validate date range constraints and logical date sequences",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateDuplicateRules",
            label:   "Check unique field constraints and duplicate submission guards",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateBusinessCalculations",
            label:   "Verify client-side calculation rules and totals",
            type:    "boolean",
            default: true
        },
        {
            key:     "validateWorkflowRules",
            label:   "Verify business state transition rules across form steps",
            type:    "boolean",
            default: true
        },
        {
            key:     "maxPagesPerRun",
            label:   "Maximum pages to evaluate per run",
            type:    "number",
            default: 20,
            min:     1,
            max:     100
        },
        {
            key:     "timeoutMs",
            label:   "Evaluation timeout in milliseconds",
            type:    "number",
            default: 30000,
            min:     5000,
            max:     120000
        }
    ]
};
