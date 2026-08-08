/**
 * ----------------------------------------
 * Accessibility Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for the Accessibility Audit.
 * Registers WCAG options and keyboard navigation toggles.
 */

"use strict";

module.exports = {
    key:        "3",
    name:       "Accessibility Audit",
    spec:       "tests/accessibility.spec.js",
    reportFile: "accessibility.json",
    configKey:  "accessibility",

    defaults: {
        wcagLevel:               "AA",
        enableKeyboardNavigation: false,
        checkAriaLabels:         true,
        checkHeadingHierarchy:   true,
        checkFocusIndicators:    true,
        checkColorContrast:      false,
        checkScreenReader:       false
    },

    options: [
        {
            key:     "wcagLevel",
            label:   "WCAG compliance level to target",
            type:    "enum",
            default: "AA",
            choices: ["A", "AA", "AAA"],
            hint:    "AA is the standard most auditors require"
        },
        {
            key:     "enableKeyboardNavigation",
            label:   "Keyboard navigation analysis",
            type:    "boolean",
            default: false,
            hint:    "Checks focus rings, tab order, skip links, and landmarks"
        },
        {
            key:     "checkAriaLabels",
            label:   "Validate ARIA labels and roles",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkHeadingHierarchy",
            label:   "Check heading hierarchy order (H1-H6)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkFocusIndicators",
            label:   "Verify focus indicator visibility",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkColorContrast",
            label:   "Color contrast ratio analysis (slower)",
            type:    "boolean",
            default: false,
            hint:    "WCAG AA requires 4.5:1 for normal text"
        },
        {
            key:     "checkScreenReader",
            label:   "Screen reader compatibility checks",
            type:    "boolean",
            default: false,
            hint:    "Verifies logical reading order and landmark usage"
        }
    ]
};
