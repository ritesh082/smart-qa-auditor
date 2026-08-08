/**
 * Workflow Testing Module Descriptor
 * Purpose:        Registers the Workflow Testing module in the platform registry.
 * Responsibility: FCA descriptor only — declares key, spec, configKey, defaults, and options.
 * Dependencies:   None
 */

"use strict";

module.exports = {
    key:        "9",
    name:       "Workflow Testing",
    spec:       "tests/workflow.spec.js",
    reportFile: "workflow.json",
    configKey:  "workflow",

    defaults: {
        enabled:                 true,
        maxWorkflowsPerRun:      10,
        timeoutMs:               30000,
        testNavigationFlow:      true,
        testMultiStepForms:      true,
        testWizardFlow:          true,
        testCheckoutFlow:        true,
        testAuthenticationFlow:  true,
        testStatePersistence:    true
    },

    options: [
        {
            key:     "enabled",
            label:   "Enable Workflow Testing module",
            type:    "boolean",
            default: true
        },
        {
            key:     "testNavigationFlow",
            label:   "Analyze end-to-end multi-page navigation workflows",
            type:    "boolean",
            default: true
        },
        {
            key:     "testMultiStepForms",
            label:   "Audit multi-step form sequences and step progression",
            type:    "boolean",
            default: true
        },
        {
            key:     "testWizardFlow",
            label:   "Test wizard step indicators and completion flows",
            type:    "boolean",
            default: true
        },
        {
            key:     "testCheckoutFlow",
            label:   "Detect e-commerce checkout and funnel workflows",
            type:    "boolean",
            default: true
        },
        {
            key:     "testAuthenticationFlow",
            label:   "Audit login, logout, and protected route transitions",
            type:    "boolean",
            default: true
        },
        {
            key:     "testStatePersistence",
            label:   "Verify session state and form data persistence across steps",
            type:    "boolean",
            default: true
        },
        {
            key:     "maxWorkflowsPerRun",
            label:   "Maximum workflows to audit per run",
            type:    "number",
            default: 10,
            min:     1,
            max:     50
        },
        {
            key:     "timeoutMs",
            label:   "Workflow step timeout in milliseconds",
            type:    "number",
            default: 30000,
            min:     5000,
            max:     120000
        }
    ]
};
