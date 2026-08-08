/**
 * ----------------------------------------
 * Performance Analyzer Module
 * ----------------------------------------
 * Evaluates web performance metrics across website pages:
 * - Time To First Byte (TTFB)
 * - DOM Content Loaded time
 * - Page Load Event time
 * - Total DOM Element Count
 * - Script, Stylesheet & Image counts
 * - HTML Page Size (KB)
 * - Computes Performance Score (0 - 100)
 *
 * Core Web Vitals (LCP, CLS, FID) are NOT reported as numeric values
 * because they cannot be measured reliably in a headless Playwright
 * environment. Instead, each is flagged as:
 *   status: "N/A"
 *   reason: "Not measurable in headless Playwright environment"
 */

const fs = require("fs");
const path = require("path");

// ─────────────────────────────────────────────
// Core Web Vitals — Headless Limitation Stubs
// ─────────────────────────────────────────────

/**
 * Returns a standardised N/A object for a Core Web Vital metric
 * that cannot be reliably captured in a headless Playwright context.
 *
 * @param {string} name  - Short metric name (e.g. "LCP", "CLS", "FID").
 * @param {string} [unit] - Optional unit descriptor (e.g. "ms", "score").
 * @returns {{ status: string, reason: string, unit: string }}
 */
function unavailableCWV(name, unit = "") {
    return {
        status: "N/A",
        reason: `${name} is not measurable in a headless Playwright environment`,
        unit
    };
}

// Pre-built stubs for the three unreliable CWV metrics
const CWV_STUBS = {
    lcp: unavailableCWV("LCP (Largest Contentful Paint)", "ms"),
    cls: unavailableCWV("CLS (Cumulative Layout Shift)", "score"),
    fid: unavailableCWV("FID (First Input Delay)", "ms")
};

// ─────────────────────────────────────────────
// Page-level Performance Analysis
// ─────────────────────────────────────────────

/**
 * Analyzes performance metrics for a single Playwright page.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} targetUrl
 * @returns {Promise<Object>} Page performance analysis object.
 */
async function analyzePagePerformance(page, targetUrl) {

    const startTime = Date.now();
    let httpStatus = 200;

    try {

        const response = await page.goto(targetUrl, { waitUntil: "load", timeout: 30000 });
        const totalDurationMs = Date.now() - startTime;
        if (response) httpStatus = response.status();

        const metrics = await page.evaluate(() => {
            const nav = performance.getEntriesByType("navigation")[0] || {};

            const ttfbMs             = nav.responseStart ? Math.round(nav.responseStart - nav.requestStart) : 0;
            const domContentLoadedMs = nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : 0;
            const loadTimeMs         = nav.loadEventEnd ? Math.round(nav.loadEventEnd - nav.startTime) : 0;

            const domElementCount  = document.getElementsByTagName("*").length;
            const scriptCount      = document.querySelectorAll("script").length;
            const stylesheetCount  = document.querySelectorAll('link[rel="stylesheet"]').length;
            const imageCount       = document.querySelectorAll("img").length;

            return {
                ttfbMs,
                domContentLoadedMs,
                loadTimeMs,
                domElementCount,
                scriptCount,
                stylesheetCount,
                imageCount
            };
        });

        // Calculate performance score from reliable headless metrics only
        let score = 100;
        const loadTime = metrics.loadTimeMs || totalDurationMs;

        if (loadTime > 5000)       score -= 30;
        else if (loadTime > 3000)  score -= 15;
        else if (loadTime > 1500)  score -= 5;

        if (metrics.ttfbMs > 1000)      score -= 15;
        else if (metrics.ttfbMs > 500)  score -= 5;

        if (metrics.domElementCount > 1500)      score -= 15;
        else if (metrics.domElementCount > 800)  score -= 5;

        const performanceScore = Math.max(0, Math.min(100, Math.round(score)));

        return {
            url: targetUrl,
            status: httpStatus,
            performanceScore,
            metrics: {
                ...metrics,
                totalDurationMs
            },
            coreWebVitals: CWV_STUBS
        };

    } catch (error) {

        return {
            url: targetUrl,
            status: 0,
            performanceScore: 0,
            metrics: {
                ttfbMs:              0,
                domContentLoadedMs:  0,
                loadTimeMs:          Date.now() - startTime,
                domElementCount:     0,
                scriptCount:         0,
                stylesheetCount:     0,
                imageCount:          0,
                totalDurationMs:     Date.now() - startTime,
                error:               error.message
            },
            coreWebVitals: CWV_STUBS
        };

    }

}

// ─────────────────────────────────────────────
// Website-level Performance Orchestration
// ─────────────────────────────────────────────

/**
 * Analyzes performance metrics across an array of discovered URLs.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} pageUrls
 * @returns {Promise<Object>} Complete Performance Audit report object.
 */
async function analyzeWebsitePerformance(page, pageUrls) {

    console.log("\n======================================");
    console.log("      STARTING PERFORMANCE AUDIT");
    console.log("======================================");
    console.log(`Auditing performance for ${pageUrls.length} page(s)...`);
    console.log("ℹ️  Core Web Vitals (LCP, CLS, FID) are reported as N/A");
    console.log("   Reason: Not measurable reliably in headless Playwright.");

    const results = [];
    let scoreSum = 0;

    for (let i = 0; i < pageUrls.length; i++) {
        const url = pageUrls[i];
        console.log(`Scanning page ${i + 1}/${pageUrls.length} : ${url}`);
        const res = await analyzePagePerformance(page, url);
        results.push(res);
        scoreSum += res.performanceScore;
    }

    const averageScore = results.length > 0 ? Math.round(scoreSum / results.length) : 0;

    const report = {
        websiteUrl:             pageUrls[0] || "",
        totalPagesAudited:      pageUrls.length,
        averagePerformanceScore: averageScore,
        coreWebVitalsNote: "LCP, CLS, and FID are not measurable in a headless Playwright environment and are reported as N/A.",
        pages: results
    };

    // Save report to output/performance.json
    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "performance.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("\n====================================");
    console.log("     PERFORMANCE AUDIT SUMMARY      ");
    console.log("====================================");
    console.log(`Pages Audited            : ${pageUrls.length}`);
    console.log(`Average Performance Score: ${averageScore} / 100`);
    console.log("Core Web Vitals (LCP/CLS/FID): N/A (headless environment)");
    console.log("Saved report to: output/performance.json");
    console.log("====================================\n");

    return report;

}

module.exports = {
    analyzePagePerformance,
    analyzeWebsitePerformance
};
