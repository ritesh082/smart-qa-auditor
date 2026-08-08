/**
 * ----------------------------------------
 * Discovery Writer Module
 * ----------------------------------------
 * Assembles and persists the discovery.json report.
 *
 * Single Responsibility:
 * - Assembling the discovery.json document structure from enriched crawl data
 * - Writing output/discovery.json to disk
 * - Logging discovery completion to the console
 *
 * No crawler logic. No URL normalization. No BFS coordination.
 * Receives finished data objects, writes them to disk.
 *
 * JSON Structure (enterprise — backward compatible):
 * {
 *   websiteUrl, totalPages, unreachable, timestamp,  ← original fields (preserved)
 *   crawlStats,                                       ← new: crawl statistics
 *   crawlTimeAnalysis,                                ← new: fastest/slowest/avg times (BFS only)
 *   depthBreakdown,                                   ← new: URLs grouped by depth
 *   crawlErrors,                                      ← new: structured error objects
 *   pages                                             ← original field (preserved, always last)
 * }
 */

const fs   = require("fs");
const path = require("path");

const { buildDepthBreakdown }    = require("./crawlDepthTracker");
const { buildCrawlTimeAnalysis } = require("./crawlTiming");

const outputDir        = path.join(__dirname, "..", "output");
const discoveryFilePath = path.join(outputDir, "discovery.json");

// ─────────────────────────────────────────────
// INTERNAL UTILITIES
// ─────────────────────────────────────────────

/**
 * Ensures the output directory exists on disk.
 */
function ensureOutputDir() {
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
}

/**
 * Logs a discovery completion summary to the console.
 *
 * @param {number}   pageCount    - Number of pages discovered.
 * @param {Object}   stats        - Crawl statistics object.
 * @param {Object[]} errors       - Crawl error array.
 * @param {boolean}  isUnreachable
 */
function logCompletionSummary(pageCount, stats, errors, isUnreachable) {

    if (isUnreachable) {
        console.log(`\n❌ Website unreachable. Saved: output/discovery.json (0 pages)`);
        console.log(`❌ Remaining audits skipped.\n`);
        return;
    }

    if (stats) {
        console.log(`\n✅ Discovery Completed.`);
        console.log(`   Method    : ${stats.discoveryMethod || "unknown"}`);
        console.log(`   Pages     : ${pageCount}`);
        if (stats.totalCrawlDurationFormatted) {
            console.log(`   Duration  : ${stats.totalCrawlDurationFormatted}`);
        }
        if (stats.discoveryMethod === "bfs-crawl") {
            console.log(`   Max Depth : ${stats.maxDepth}`);
            console.log(`   Avg Depth : ${stats.averageDepth}`);
        }
        if (errors && errors.length > 0) {
            console.log(`   Errors    : ${errors.length} page(s) skipped`);
        }
    }

    console.log(`\n💾 Saved Discovery results to: output/discovery.json (${pageCount} pages)\n`);

}

// ─────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────

/**
 * Assembles and writes the enriched discovery.json report.
 *
 * When enrichedData is provided (via getWebsitePagesWithStats), the JSON
 * includes crawlStats, crawlTimeAnalysis, depthBreakdown, and crawlErrors.
 *
 * When called with only (websiteUrl, pages) — as discovery.spec.js v1 did —
 * enrichedData defaults to {} and the output matches the original v1 format.
 * Fully backward-compatible.
 *
 * @param {string}   websiteUrl   - Target website URL.
 * @param {string[]} pages        - Array of discovered page URLs.
 * @param {Object}   [enrichedData]              - Optional enriched crawl data.
 * @param {Object}   [enrichedData.stats]        - Crawl statistics object.
 * @param {Map}      [enrichedData.depthMap]     - URL → depth mapping.
 * @param {Array}    [enrichedData.pageTimes]    - Per-page load time data.
 * @param {Array}    [enrichedData.errors]       - Structured crawl error objects.
 */
function saveDiscoveryOutput(websiteUrl, pages, enrichedData = {}) {

    ensureOutputDir();

    const isUnreachable = (!pages || pages.length === 0);
    const { stats = null, depthMap = null, pageTimes = [], errors = [] } = enrichedData;

    // ── Base fields — preserved from v1 ──────────────────────────────────
    const data = {
        websiteUrl,
        totalPages:  isUnreachable ? 0 : pages.length,
        unreachable: isUnreachable,
        timestamp:   new Date().toISOString()
    };

    // ── Enterprise fields — additive, safe for existing consumers ─────────

    // Crawl statistics block
    if (stats) {
        data.crawlStats = {
            discoveryMethod:             stats.discoveryMethod             || "unknown",
            crawlStartTime:              stats.crawlStartTime              ?? null,
            crawlEndTime:                stats.crawlEndTime                ?? null,
            totalCrawlDurationMs:        stats.totalCrawlDurationMs        || 0,
            totalCrawlDurationFormatted: stats.totalCrawlDurationFormatted || "0ms",
            pagesDiscovered:             stats.pagesDiscovered             || (isUnreachable ? 0 : pages.length),
            pagesCrawled:                stats.pagesCrawled                || 0,
            internalUrlsCount:           stats.internalUrlsCount           || 0,
            externalUrlsFound:           stats.externalUrlsFound           || 0,
            duplicatesRemoved:           stats.duplicatesRemoved           || 0,
            filteredUrls:                stats.filteredUrls                || 0,
            skippedUrls:                 stats.skippedUrls                 || 0,
            maxDepth:                    stats.maxDepth                    || 0,
            averageDepth:                stats.averageDepth                || 0
        };
    }

    // Crawl time analysis — only present for BFS crawl (pageTimes empty for sitemaps)
    if (pageTimes && pageTimes.length > 0) {
        data.crawlTimeAnalysis = buildCrawlTimeAnalysis(pageTimes);
    }

    // Depth breakdown — URLs grouped by crawl depth level
    if (!isUnreachable && depthMap && depthMap.size > 0) {
        data.depthBreakdown = buildDepthBreakdown(depthMap, pages);
    }

    // Structured crawl errors — omitted when empty (clean JSON)
    if (errors && errors.length > 0) {
        data.crawlErrors = errors;
    }

    // Pages array — always last for readability
    data.pages = isUnreachable ? [] : pages;

    // ── Write and log ─────────────────────────────────────────────────────
    console.log("📊 Generating Discovery Report...");

    fs.writeFileSync(discoveryFilePath, JSON.stringify(data, null, 2), "utf8");

    logCompletionSummary(isUnreachable ? 0 : pages.length, stats, errors, isUnreachable);

}

// ─────────────────────────────────────────────
// MODULE EXPORTS
// ─────────────────────────────────────────────

module.exports = {
    saveDiscoveryOutput,
    ensureOutputDir,
    discoveryFilePath
};
