/**
 * ----------------------------------------
 * API Endpoint Discovery Engine
 * ----------------------------------------
 * Single Responsibility: Passively discovers and extracts API endpoints from live
 * network traffic (Fetch / XHR) and JavaScript assets without sending extra requests
 * or mutating data.
 *
 * Capabilities:
 * 1. Passive Fetch / XHR Network Interception
 * 2. JavaScript Asset Regex Endpoint Extraction
 * 3. Base URL & Method Identification
 * 4. Endpoint Deduplication
 * 5. Report Persistence to output/api.json
 */

"use strict";

const fs   = require("fs");
const path = require("path");
const { getModuleConfig }     = require("./configReader");
const descriptor              = require("./registry/modules/apiModule");
const { analyzeApiEndpoints } = require("./apiValidationEngine");

/**
 * Regex patterns for matching API endpoints inside JavaScript code.
 */
const API_URL_REGEX = /(?:\/api|\/v[0-9]+|\/graphql|\/rest|\/service)\/[a-zA-Z0-9_\-\/]+/gi;
const ABS_API_REGEX = /https?:\/\/[a-zA-Z0-9.\-]+(?::\d+)?\/(?:api|v[0-9]+|graphql|rest)\/[a-zA-Z0-9_\-\/]+/gi;

/**
 * Extracts candidate API endpoints from loaded page JavaScript scripts.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Array<{path: string, method: string, source: string}>>}
 */
async function extractEndpointsFromPageScripts(page) {
    try {
        return await page.evaluate((relPattern, absPattern) => {
            const results = [];
            const relRegex = new RegExp(relPattern, "gi");
            const absRegex = new RegExp(absPattern, "gi");

            // Inspect inline & external script texts
            const scripts = Array.from(document.querySelectorAll("script"));
            scripts.forEach(s => {
                const content = s.textContent || "";
                if (content) {
                    let match;
                    while ((match = relRegex.exec(content)) !== null) {
                        results.push({ path: match[0], method: "GET", source: "js_script" });
                    }
                    while ((match = absRegex.exec(content)) !== null) {
                        try {
                            const u = new URL(match[0]);
                            results.push({ path: u.pathname, method: "GET", source: "js_script", fullUrl: match[0] });
                        } catch {}
                    }
                }
            });

            return results;
        }, API_URL_REGEX.source, ABS_API_REGEX.source);
    } catch {
        return [];
    }
}

/**
 * Normalizes and deduplicates discovered endpoints.
 *
 * @param {Array<Object>} rawEndpoints
 * @param {string} websiteUrl
 * @returns {Object} { endpoints: Array, baseUrl: string }
 */
function processAndDeduplicateEndpoints(rawEndpoints, websiteUrl) {
    const seen = new Set();
    const unique = [];
    let detectedBaseUrl = "";

    try {
        const parsedBase = new URL(websiteUrl);
        detectedBaseUrl = `${parsedBase.origin}/api`;
    } catch {}

    for (const ep of rawEndpoints) {
        if (!ep || !ep.path) continue;

        let fullUrl = ep.fullUrl || "";
        if (!fullUrl && websiteUrl) {
            try {
                fullUrl = new URL(ep.path, websiteUrl).href;
            } catch {
                fullUrl = ep.path;
            }
        }

        const key = `${(ep.method || "GET").toUpperCase()}:${ep.path}`;
        if (!seen.has(key)) {
            seen.add(key);
            unique.push({
                method: (ep.method || "GET").toUpperCase(),
                path: ep.path,
                url: fullUrl,
                source: ep.source || "network_traffic",
                resourceType: ep.resourceType || "fetch"
            });
        }
    }

    return { endpoints: unique, baseUrl: detectedBaseUrl };
}

/**
 * Passively audits API endpoints across an array of discovered page URLs.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} pageUrls - Discovered page URLs
 * @returns {Promise<Object>} API Discovery report object
 */
async function discoverApiEndpoints(page, pageUrls) {
    const config = getModuleConfig("api", descriptor.defaults);
    const maxPages = config.maxPagesPerRun || config.maxEndpointsPerRun || 50;
    const targetPages = pageUrls.slice(0, maxPages);

    console.log("\n======================================");
    console.log("     STARTING API ENDPOINT DISCOVERY");
    console.log("======================================");
    console.log(`Discovered : ${pageUrls.length} page(s)`);
    console.log(`Auditing   : ${targetPages.length} page(s) for passive API traffic`);

    const rawEndpoints = [];
    const requestTimes = new Map();

    // Setup passive network request/response listeners
    const requestListener = (req) => {
        const url = req.url();
        requestTimes.set(url, Date.now());
    };

    const responseListener = (res) => {
        const url = res.url();
        const resType = res.request().resourceType();
        const method = res.request().method();

        const isApiPattern = /\/(api|v[0-9]+|graphql|rest|service|json)\//i.test(url);
        const isXhrFetch = resType === "fetch" || resType === "xhr";

        if (isApiPattern || isXhrFetch) {
            try {
                const parsed = new URL(url);
                const startTime = requestTimes.get(url) || Date.now();
                const responseTimeMs = Date.now() - startTime;

                rawEndpoints.push({
                    path: parsed.pathname,
                    fullUrl: url,
                    url,
                    method,
                    status: res.status(),
                    responseTimeMs,
                    headers: res.headers(),
                    contentType: res.headers()["content-type"] || "",
                    source: "network_traffic",
                    resourceType: resType
                });
            } catch {}
        }
    };

    page.on("request", requestListener);
    page.on("response", responseListener);

    try {
        for (let i = 0; i < targetPages.length; i++) {
            const targetUrl = targetPages[i];
            console.log(`Scanning page ${i + 1}/${targetPages.length} : ${targetUrl}`);
            try {
                await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: config.timeoutMs || 10000 });
                const jsEndpoints = await extractEndpointsFromPageScripts(page);
                rawEndpoints.push(...jsEndpoints);
            } catch (err) {
                console.log(`  ⚠️ Page navigation warning: ${err.message}`);
            }
        }
    } finally {
        page.removeListener("request", requestListener);
        page.removeListener("response", responseListener);
    }

    const { endpoints, baseUrl } = processAndDeduplicateEndpoints(rawEndpoints, pageUrls[0] || "");
    const finalEndpoints = endpoints.slice(0, config.maxEndpointsPerRun || 50);

    // Milestones 3, 4 & 5: Run API Validation & Security Analyzer
    const analysis = analyzeApiEndpoints(finalEndpoints, config);

    const report = {
        websiteUrl: pageUrls[0] || "",
        totalPagesAudited: targetPages.length,
        totalEndpointsDiscovered: finalEndpoints.length,
        baseUrl,
        averageApiScore: analysis.averageApiScore,
        statusDistribution: analysis.statusDistribution,
        responseTimeStats: analysis.responseTimeStats,
        issueCounts: analysis.issueCounts,
        status: "AUDIT_COMPLETE",
        endpoints: analysis.endpoints,
        securityFindings: analysis.securityFindings,
        recommendations: analysis.recommendations
    };

    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "api.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("\n====================================");
    console.log("     API DISCOVERY SUMMARY          ");
    console.log("====================================");
    console.log(`Pages Audited            : ${targetPages.length}`);
    console.log(`Endpoints Discovered     : ${finalEndpoints.length}`);
    console.log(`Base URL Detected        : ${baseUrl}`);
    console.log("Saved report to: output/api.json");
    console.log("====================================\n");

    return report;
}

module.exports = {
    extractEndpointsFromPageScripts,
    processAndDeduplicateEndpoints,
    discoverApiEndpoints
};
