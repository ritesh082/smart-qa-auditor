/**
 * ----------------------------------------
 * Performance Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for the Performance Audit.
 * Note: Core Web Vitals (LCP, CLS, FID) are always reported as N/A
 * in headless Playwright and are excluded from configurable options.
 */

"use strict";

module.exports = {
    key:        "4",
    name:       "Performance Audit",
    spec:       "tests/performance.spec.js",
    reportFile: "performance.json",
    configKey:  "performance",

    defaults: {
        checkHeavyImages:              true,
        checkRenderBlockingResources:  true,
        checkCacheHeaders:             true,
        checkCompression:              true,
        checkNetworkAnalysis:          true,
        checkUnusedCss:                false,
        checkUnusedJs:                 false
    },

    options: [
        {
            key:     "checkHeavyImages",
            label:   "Detect heavy or unoptimized images",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkRenderBlockingResources",
            label:   "Detect render-blocking scripts and stylesheets",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkCacheHeaders",
            label:   "Analyze Cache-Control response headers",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkCompression",
            label:   "Check gzip/brotli response compression",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkNetworkAnalysis",
            label:   "Analyze network request breakdown by type",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkUnusedCss",
            label:   "Detect unused CSS rules (slower)",
            type:    "boolean",
            default: false,
            hint:    "Significantly increases audit duration"
        },
        {
            key:     "checkUnusedJs",
            label:   "Detect unused JavaScript (slower)",
            type:    "boolean",
            default: false,
            hint:    "Significantly increases audit duration"
        }
    ]
};
