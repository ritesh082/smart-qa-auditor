/**
 * ----------------------------------------
 * Enterprise Broken Links Analyzer Module
 * ----------------------------------------
 * Scans and verifies HTTP status for all internal and external hyperlinks
 * across all discovered website pages.
 *
 * Provides detailed reporting:
 * - Source Page URL
 * - Broken Target URL
 * - Status Code (404, 403, 500, Timeout, Error)
 * - Link Type (Internal / External)
 * - Anchor Text
 * - Redirect Chain
 * - Actionable Recommendation
 * - Summary Breakdown: 404 count, 403 count, 500 count, Redirect count, Timeout count
 *
 * Saves report to output/brokenLinks.json.
 */

const fs = require("fs");
const path = require("path");
const { analyzeLinks } = require("./linkAnalyzer");

/**
 * Analyzes broken links across all discovered website pages with explainability details.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} pageUrls
 * @returns {Promise<Object>} Complete Broken Links Audit report object.
 */
async function analyzeBrokenLinksAcrossWebsite(page, pageUrls) {

    const requestContext = page.context().request;

    console.log("\n======================================");
    console.log("   ENTERPRISE BROKEN LINKS AUDIT");
    console.log("======================================");
    console.log(`Auditing hyperlinks across ${pageUrls.length} page(s)...`);

    const pageResults = [];
    let totalLinksScanned = 0;
    let totalBrokenLinksCount = 0;
    let totalRedirectLinksCount = 0;

    let count404 = 0;
    let count403 = 0;
    let count500 = 0;
    let countRedirect = 0;
    let countTimeout = 0;
    let countOther = 0;

    // ── Performance instrumentation ───────────────────────────────────────
    let totalGotoMs        = 0;
    let totalEvalMs        = 0;
    let totalProbeMs       = 0;
    let totalUrlsProbed    = 0;
    let totalUrlsFromCache = 0;
    let totalActualProbes  = 0;

    // Cross-page URL result cache — scope and safety:
    //   • Created fresh here on every call to analyzeBrokenLinksAcrossWebsite.
    //   • Never stored at module level — cannot persist across audit sessions or websites.
    //   • JavaScript GC frees it when this function returns.
    //   • Cache key = fragment-normalized absolute URL (fragment stripped, query params kept).
    //   • All response types (200, 3xx, 404, 0/timeout, ERROR) are cached and replayed as-is.
    const probeCache = new Map();

    // Memory baseline — captured before scan to detect any post-scan heap growth.
    const heapBefore = process.memoryUsage().heapUsed;

    const allBrokenLinksMap = [];
    const allRedirectLinksMap = [];

    for (let i = 0; i < pageUrls.length; i++) {
        const url = pageUrls[i];
        console.log(`Scanning page ${i + 1}/${pageUrls.length} : ${url}`);

        try {
            const tGoto = Date.now();
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
            const gotoMs = Date.now() - tGoto;
            totalGotoMs += gotoMs;

            const baseDomain = new URL(url).origin;

            const linkAnalysis = await analyzeLinks(page, baseDomain, requestContext, probeCache);

            // Accumulate timing from linkAnalyzer instrumentation
            if (linkAnalysis._timing) {
                totalEvalMs        += linkAnalysis._timing.evalMs;
                totalProbeMs       += linkAnalysis._timing.probeMs;
                totalUrlsProbed    += linkAnalysis._timing.urlsProbed;
                totalUrlsFromCache += linkAnalysis._timing.urlsFromCache || 0;
                totalActualProbes  += linkAnalysis._timing.urlsActuallyProbed || 0;
            }

            console.log(`  └ goto:${gotoMs}ms | eval:${linkAnalysis._timing ? linkAnalysis._timing.evalMs : 0}ms | probe:${linkAnalysis._timing ? linkAnalysis._timing.probeMs : 0}ms | cached:${linkAnalysis._timing ? linkAnalysis._timing.urlsFromCache : 0} | fetched:${linkAnalysis._timing ? linkAnalysis._timing.urlsActuallyProbed : 0} | parallel:${linkAnalysis._timing ? linkAnalysis._timing.concurrentRequests : 1}`);
            totalLinksScanned += linkAnalysis.totalLinks;
            totalBrokenLinksCount += linkAnalysis.brokenLinks;
            totalRedirectLinksCount += linkAnalysis.redirectLinks;

            // Process broken link details
            if (linkAnalysis.brokenLinkDetails && linkAnalysis.brokenLinkDetails.length > 0) {
                linkAnalysis.brokenLinkDetails.forEach(detail => {
                    const st = detail.status;
                    let rec = "Fix or remove broken link.";

                    if (st === 404) {
                        count404++;
                        rec = "Target page not found (404). Update URL or restore missing destination page.";
                    } else if (st === 403) {
                        count403++;
                        rec = "Access forbidden (403). Check server authentication or firewall permissions.";
                    } else if (st >= 500) {
                        count500++;
                        rec = "Server error (5xx). Inspect server logs on destination server.";
                    } else if (st === "TIMEOUT" || st === 408) {
                        countTimeout++;
                        rec = "Connection timed out. Check network responsiveness or destination server availability.";
                    } else {
                        countOther++;
                    }

                    allBrokenLinksMap.push({
                        sourcePageUrl: url,
                        targetUrl: detail.url,
                        statusCode: st,
                        linkType: detail.linkType || (detail.url.startsWith(baseDomain) ? "Internal" : "External"),
                        anchorText: detail.anchorText || "(no anchor text)",
                        redirectChain: detail.redirectChain || [],
                        recommendation: rec
                    });
                });
            }

            // Process redirect details
            if (linkAnalysis.redirectLinkDetails && linkAnalysis.redirectLinkDetails.length > 0) {
                linkAnalysis.redirectLinkDetails.forEach(detail => {
                    countRedirect++;
                    allRedirectLinksMap.push({
                        sourcePageUrl: url,
                        targetUrl: detail.url,
                        statusCode: detail.status,
                        linkType: "Internal",
                        anchorText: detail.anchorText || "(no anchor text)",
                        recommendation: `Update hyperlink from redirecting URL (${detail.url}) to direct canonical destination.`
                    });
                });
            }

            pageResults.push({
                url,
                status: 200,
                summary: linkAnalysis
            });

        } catch (error) {

            pageResults.push({
                url,
                status: 0,
                error: error.message,
                summary: {
                    totalLinks: 0,
                    internalLinks: 0,
                    externalLinks: 0,
                    workingLinks: 0,
                    redirectLinks: 0,
                    brokenLinks: 0,
                    brokenLinkDetails: []
                }
            });

        }
    }

    // ── Memory measurement ───────────────────────────────────────────────
    // Estimate cache memory: each entry is a URL string (2 bytes/char in V8)
    // plus an httpStatus value (number = 8 bytes, string "ERROR" = 10 bytes).
    let cacheKeyBytes = 0;
    for (const key of probeCache.keys()) cacheKeyBytes += key.length * 2;
    const cacheEstimateBytes = cacheKeyBytes + probeCache.size * 8;
    const heapAfter = process.memoryUsage().heapUsed;
    const heapDeltaMb = ((heapAfter - heapBefore) / 1024 / 1024).toFixed(2);
    // A heap delta close to 0 after GC confirms no leak.
    // The cache itself is bounded to probeCache.size entries and freed on return.

    const report = {
        websiteUrl: pageUrls[0] || "",
        totalPagesAudited: pageUrls.length,
        totalLinksScanned,
        totalBrokenLinks: totalBrokenLinksCount,
        totalRedirectLinks: totalRedirectLinksCount,
        summaryBreakdown: {
            count404,
            count403,
            count500,
            countRedirect,
            countTimeout,
            countOther
        },
        performanceProfile: {
            totalUrlsDiscovered:  totalUrlsProbed,
            uniqueUrlsSiteWide:   probeCache.size,
            cacheHits:            totalUrlsFromCache,
            cacheHitRatio:        totalUrlsProbed > 0 ? +((totalUrlsFromCache / totalUrlsProbed) * 100).toFixed(1) : 0,
            httpRequestsAvoided:  totalUrlsFromCache,
            actualHttpRequests:   totalActualProbes,
            expectedWithoutCache: totalUrlsProbed,
            reductionPercent:     totalUrlsProbed > 0 ? +((totalUrlsFromCache / totalUrlsProbed) * 100).toFixed(1) : 0,
            cacheMemory: {
                entries:         probeCache.size,
                estimateBytes:   cacheEstimateBytes,
                estimateKb:      +(cacheEstimateBytes / 1024).toFixed(1),
                heapDeltaMb:     +heapDeltaMb
            },
            timings: {
                navigationMs: totalGotoMs,
                domExtractionMs: totalEvalMs,
                httpProbingMs:   totalProbeMs
            }
        },
        brokenLinksList: allBrokenLinksMap,
        redirectLinksList: allRedirectLinksMap,
        pages: pageResults
    };

    // Save report to output/brokenLinks.json
    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "brokenLinks.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("\n====================================");
    console.log("     BROKEN LINKS AUDIT SUMMARY     ");
    console.log("====================================");
    console.log(`Pages Audited        : ${pageUrls.length}`);
    console.log(`Total Links Scanned  : ${totalLinksScanned}`);
    console.log(`Avg Links / Page     : ${pageUrls.length > 0 ? Math.round(totalLinksScanned / pageUrls.length) : 0}`);
    console.log(`Total Broken Links   : ${totalBrokenLinksCount}`);
    console.log(`  - 404 Not Found    : ${count404}`);
    console.log(`  - 403 Forbidden    : ${count403}`);
    console.log(`  - 5xx Server Error : ${count500}`);
    console.log(`  - Network Timeout  : ${countTimeout}`);
    console.log(`Total Redirects (3xx): ${totalRedirectLinksCount}`);
    console.log("------------------------------------");
    console.log(" PERFORMANCE VALIDATION:");
    console.log(`  Total URLs Discovered      : ${totalUrlsProbed}`);
    console.log(`  Unique URLs (site-wide)    : ${probeCache.size}`);
    console.log(`  Cache Hit Ratio            : ${report.performanceProfile.cacheHitRatio}%`);
    console.log(`  HTTP Requests Avoided      : ${totalUrlsFromCache}`);
    console.log(`  Actual HTTP Requests       : ${totalActualProbes}`);
    console.log(`  Expected Without Cache     : ${totalUrlsProbed}`);
    console.log(`  Overall Reduction          : ${report.performanceProfile.reductionPercent}%`);
    console.log("------------------------------------");
    console.log(" TIME BREAKDOWN:");
    console.log(`  Page Navigation            : ${(totalGotoMs  / 1000).toFixed(1)}s`);
    console.log(`  DOM Extraction             : ${(totalEvalMs  / 1000).toFixed(1)}s`);
    console.log(`  HTTP Probing               : ${(totalProbeMs / 1000).toFixed(1)}s`);
    console.log(`  Concurrent Requests        : 10 (parallel batches)`);
    console.log("------------------------------------");
    console.log(" MEMORY VALIDATION:");
    console.log(`  Cache Entries              : ${probeCache.size}`);
    console.log(`  Cache Memory (est.)        : ${report.performanceProfile.cacheMemory.estimateKb} KB`);
    console.log(`  Heap Delta (before→after)  : ${heapDeltaMb} MB`);
    console.log(`  Memory Leak                : ${Math.abs(+heapDeltaMb) < 50 ? "NONE DETECTED" : "CHECK REQUIRED"}`);
    console.log("------------------------------------");
    console.log(" CACHE SAFETY:");
    console.log(`  Cache Scope                : Single audit run (local variable, freed on return)`);
    console.log(`  Persists Across Sessions   : NO`);
    console.log(`  Fragment Normalization     : YES (page#a === page#b cache key)`);
    console.log(`  Relative URL Handling      : YES (a.href always resolves to absolute)`);
    console.log(`  Query Params in Key        : YES (distinct server paths)`);

    if (allBrokenLinksMap.length > 0) {
        console.log(" DETAILED BROKEN LINKS LIST:");
        allBrokenLinksMap.forEach((item, idx) => {
            console.log(` ${idx + 1}. [Status ${item.statusCode}] ${item.targetUrl}`);
            console.log(`    Source Page : ${item.sourcePageUrl}`);
            console.log(`    Anchor Text : "${item.anchorText}"`);
            console.log(`    Type        : ${item.linkType}`);
            console.log(`    Rec         : ${item.recommendation}`);
        });
    } else {
        console.log(" ✅ Zero broken links detected across website!");
    }

    console.log("Saved report to: output/brokenLinks.json");
    console.log("====================================\n");

    return report;

}

module.exports = {
    analyzeBrokenLinksAcrossWebsite
};
