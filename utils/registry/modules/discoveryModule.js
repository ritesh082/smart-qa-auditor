/**
 * ----------------------------------------
 * Discovery Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for Website Discovery.
 * Registers configurable options for the BFS crawler.
 *
 * Follows the Feature Configuration Architecture (FCA) contract:
 *   key          → audit selection key ("1"-"6")
 *   configKey    → key inside config.moduleConfig
 *   defaults     → intelligent default values
 *   options      → ordered array of configurable option descriptors
 */

"use strict";

module.exports = {
    key:        "1",
    name:       "Website Discovery",
    spec:       "tests/discovery.spec.js",
    reportFile: "discovery.json",
    configKey:  "discovery",

    defaults: {
        maxPages:         300,
        maxDepth:         5,
        followSitemap:    true,
        followRedirects:  true,
        respectRobotsTxt: true,
        normalizeHttps:   true,
        crawlSubdomains:  false
    },

    options: [
        {
            key:     "maxPages",
            label:   "Maximum pages to crawl",
            type:    "number",
            default: 300,
            min:     1,
            max:     5000,
            hint:    "Hard cap on total pages visited (1–5000)"
        },
        {
            key:     "maxDepth",
            label:   "Maximum BFS crawl depth",
            type:    "number",
            default: 5,
            min:     1,
            max:     20,
            hint:    "Links deeper than this level are not followed (1–20)"
        },
        {
            key:     "followSitemap",
            label:   "Use sitemap.xml for discovery (if found)",
            type:    "boolean",
            default: true,
            hint:    "Sitemap-based discovery is faster than BFS crawling"
        },
        {
            key:     "followRedirects",
            label:   "Follow HTTP redirects",
            type:    "boolean",
            default: true
        },
        {
            key:     "respectRobotsTxt",
            label:   "Respect robots.txt crawl rules",
            type:    "boolean",
            default: true
        },
        {
            key:     "normalizeHttps",
            label:   "Normalize HTTP → HTTPS URLs",
            type:    "boolean",
            default: true,
            hint:    "Treats http:// and https:// as the same origin"
        },
        {
            key:     "crawlSubdomains",
            label:   "Include subdomains in crawl scope",
            type:    "boolean",
            default: false,
            hint:    "E.g. blog.example.com alongside example.com"
        }
    ]
};
