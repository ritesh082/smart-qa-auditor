/**
 * Functional Testing Module Descriptor
 * Purpose:        Registers the Functional Testing audit module in the platform registry.
 * Responsibility: FCA descriptor only — declares key, spec, configKey, defaults, and options.
 * Dependencies:   None
 */

"use strict";

module.exports = {
    key:        "7",
    name:       "Functional Testing",
    spec:       "tests/functionalTesting.spec.js",
    reportFile: "functionalTesting.json",
    configKey:  "functionalTesting",

    defaults: {
        // Category toggles
        testForms:          true,
        testButtons:        true,
        testNavigation:     true,
        testDropdowns:      true,
        testModals:         true,
        testTabs:           true,
        testAccordions:     true,
        testSearch:         true,
        testPagination:     true,
        testTables:         true,
        testFileUpload:     false,   // Off by default — requires a real test file on disk
        testFileDownload:   true,
        testValidation:     true,
        testEmptyStates:    true,
        testLogoutDetect:   true,
        // Limits
        maxPagesPerRun:     50,
        maxElementsPerPage: 20
    },

    options: [
        {
            key:     "testForms",
            label:   "Test web forms (detect, fill, observe response)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testButtons",
            label:   "Test buttons (click, observe response)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testNavigation",
            label:   "Test navigation links (click, verify page load)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testDropdowns",
            label:   "Test dropdowns and select menus",
            type:    "boolean",
            default: true
        },
        {
            key:     "testModals",
            label:   "Test modal dialogs (open / close)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testTabs",
            label:   "Test tab components (switch, verify content)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testAccordions",
            label:   "Test accordions (expand / collapse)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testSearch",
            label:   "Test search inputs (enter query, observe result)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testPagination",
            label:   "Test pagination controls (next / previous)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testTables",
            label:   "Test data tables (detect, verify structure)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testFileUpload",
            label:   "Test file upload inputs",
            type:    "boolean",
            default: false,
            hint:    "Off by default — requires a test file on disk"
        },
        {
            key:     "testFileDownload",
            label:   "Test downloadable file links",
            type:    "boolean",
            default: true
        },
        {
            key:     "testValidation",
            label:   "Test validation messages (submit empty required forms)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testEmptyStates",
            label:   "Detect empty state UI elements",
            type:    "boolean",
            default: true
        },
        {
            key:     "testLogoutDetect",
            label:   "Detect logout button / link (visibility only — does not click)",
            type:    "boolean",
            default: true
        },
        {
            key:     "maxPagesPerRun",
            label:   "Maximum pages to test per run",
            type:    "number",
            default: 50,
            min:     1,
            max:     500,
            hint:    "Pages prioritised: home, login, dashboard, forms, search, tables, then remaining"
        },
        {
            key:     "maxElementsPerPage",
            label:   "Maximum elements to test per page",
            type:    "number",
            default: 20,
            min:     1,
            max:     100
        }
    ]
};
