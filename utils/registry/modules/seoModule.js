/**
 * ----------------------------------------
 * SEO Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for the SEO Audit.
 * Registers all configurable SEO check options.
 */

"use strict";

module.exports = {
    key:        "2",
    name:       "SEO Audit",
    spec:       "tests/seo.spec.js",
    reportFile: "seo.json",
    configKey:  "seo",

    defaults: {
        checkMetaTags:          true,
        checkCanonical:         true,
        checkSchema:            true,
        checkOpenGraph:         true,
        checkTwitterCards:      true,
        checkHeadingStructure:  true,
        checkImageAlt:          true,
        checkRobotsTxt:         true,
        checkSitemap:           true,
        checkBrokenInternalLinks: true
    },

    options: [
        {
            key:     "checkMetaTags",
            label:   "Audit meta tags (title, description, viewport)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkCanonical",
            label:   "Check canonical link elements",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkSchema",
            label:   "Validate Schema.org / JSON-LD structured data",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkOpenGraph",
            label:   "Check Open Graph social meta tags",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkTwitterCards",
            label:   "Check Twitter Card meta tags",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkHeadingStructure",
            label:   "Analyze heading hierarchy (H1-H6)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkImageAlt",
            label:   "Verify image alt text completeness",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkRobotsTxt",
            label:   "Validate robots.txt directives",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkSitemap",
            label:   "Verify sitemap.xml presence and validity",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkBrokenInternalLinks",
            label:   "Check broken internal SEO links",
            type:    "boolean",
            default: true
        }
    ]
};
