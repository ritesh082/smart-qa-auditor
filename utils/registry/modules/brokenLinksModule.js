/**
 * ----------------------------------------
 * Broken Links Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for the Broken Links Audit.
 * Registers all configurable link-checking options.
 */

"use strict";

module.exports = {
    key:        "6",
    name:       "Broken Links Audit",
    spec:       "tests/brokenLinks.spec.js",
    reportFile: "brokenLinks.json",
    configKey:  "brokenLinks",

    defaults: {
        checkInternalLinks:   true,
        checkExternalLinks:   true,
        checkRedirectChains:  true,
        checkBrokenImages:    true,
        checkBrokenDownloads: false
    },

    options: [
        {
            key:     "checkInternalLinks",
            label:   "Check internal hyperlinks",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkExternalLinks",
            label:   "Check external hyperlinks (slower — makes live HTTP requests)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkRedirectChains",
            label:   "Detect redirect chains (3xx responses)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkBrokenImages",
            label:   "Detect broken image sources",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkBrokenDownloads",
            label:   "Detect broken downloadable file links",
            type:    "boolean",
            default: false,
            hint:    "Checks PDF, DOCX, XLSX, ZIP download links"
        }
    ]
};
