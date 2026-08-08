/**
 * ----------------------------------------
 * Crawl Statistics Module
 * ----------------------------------------
 * Pure functions for building crawl statistics objects.
 *
 * Single Responsibility:
 * - Duration formatting
 * - Building empty/failed result envelopes
 * - Building sitemap-discovery result envelopes
 * - Finalizing BFS crawl statistics from raw counters
 *
 * No crawler logic. No browser page access. No file I/O.
 * Receives raw data, returns structured statistics objects.
 */

/**
 * Formats a millisecond duration into a human-readable string.
 *
 * @param {number} ms - Duration in milliseconds.
 * @returns {string} e.g. "450ms", "3.2s", "1m 45s"
 */
function formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.round((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
}

/**
 * Builds an enriched result object for unreachable or failed discovery.
 * Returned by getWebsitePagesWithStats() when the pre-flight check fails.
 *
 * @param {Date} crawlStartTime
 * @returns {Object} Empty enriched result with failed stats.
 */
function buildEmptyResult(crawlStartTime) {

    const now        = new Date();
    const durationMs = now - crawlStartTime;

    return {
        pages: [],
        stats: {
            discoveryMethod:             "failed",
            crawlStartTime:              crawlStartTime.toISOString(),
            crawlEndTime:                now.toISOString(),
            totalCrawlDurationMs:        durationMs,
            totalCrawlDurationFormatted: formatDuration(durationMs),
            pagesDiscovered:             0,
            pagesCrawled:                0,
            internalUrlsCount:           0,
            externalUrlsFound:           0,
            duplicatesRemoved:           0,
            filteredUrls:                0,
            skippedUrls:                 0,
            maxDepth:                    0,
            averageDepth:                0
        },
        depthMap:  null,
        pageTimes: [],
        errors:    []
    };

}

/**
 * Builds an enriched result object for sitemap-based discovery.
 * Depth is approximated: root page = depth 0, all others = depth 1,
 * since there is no BFS navigation to track exact click distance.
 *
 * @param {string[]} pages         - Discovered page URLs.
 * @param {Date}     crawlStartTime
 * @param {Date}     crawlEndTime
 * @param {string}   method        - "sitemap-robots" | "sitemap-fallback"
 * @returns {Object} Enriched result object.
 */
function buildSitemapResult(pages, crawlStartTime, crawlEndTime, method) {

    const durationMs = crawlEndTime - crawlStartTime;

    // Approximate depth: root = 0, all others = 1 (no BFS was run)
    const depthMap = new Map();
    pages.forEach((url, idx) => {
        depthMap.set(url, idx === 0 ? 0 : 1);
    });

    return {
        pages,
        stats: {
            discoveryMethod:             method,
            crawlStartTime:              crawlStartTime.toISOString(),
            crawlEndTime:                crawlEndTime.toISOString(),
            totalCrawlDurationMs:        durationMs,
            totalCrawlDurationFormatted: formatDuration(durationMs),
            pagesDiscovered:             pages.length,
            pagesCrawled:                0,  // sitemaps are read, not individually navigated
            internalUrlsCount:           pages.length,
            externalUrlsFound:           0,
            duplicatesRemoved:           0,
            filteredUrls:                0,
            skippedUrls:                 0,
            maxDepth:                    pages.length > 1 ? 1 : 0,
            averageDepth:                pages.length > 1 ? 1.0 : 0
        },
        depthMap,
        pageTimes: [],
        errors:    []
    };

}

/**
 * Finalizes BFS crawl statistics from raw accumulated counters and timing.
 * Called by getWebsitePagesWithStats() after crawlWebsite() completes.
 *
 * @param {Object} counters      - Raw counters accumulated during BFS.
 * @param {number} counters.pagesCrawled
 * @param {number} counters.externalUrlsFound
 * @param {number} counters.duplicatesRemoved
 * @param {number} counters.filteredUrls
 * @param {number} counters.skippedUrls
 * @param {string[]} pages       - Final sorted pages array.
 * @param {number}   maxDepth    - Pre-computed by crawlDepthTracker.
 * @param {number}   averageDepth - Pre-computed by crawlDepthTracker.
 * @param {Date}     crawlStartTime
 * @param {Date}     crawlEndTime
 * @returns {Object} Complete crawl stats object.
 */
function finalizeBFSStats(counters, pages, maxDepth, averageDepth, crawlStartTime, crawlEndTime) {

    const durationMs = (crawlStartTime && crawlEndTime)
        ? (crawlEndTime - crawlStartTime)
        : 0;

    return {
        discoveryMethod:             "bfs-crawl",
        crawlStartTime:              crawlStartTime ? crawlStartTime.toISOString() : null,
        crawlEndTime:                crawlEndTime   ? crawlEndTime.toISOString()   : null,
        totalCrawlDurationMs:        durationMs,
        totalCrawlDurationFormatted: formatDuration(durationMs),
        pagesDiscovered:             pages.length,
        pagesCrawled:                counters.pagesCrawled,
        internalUrlsCount:           pages.length,
        externalUrlsFound:           counters.externalUrlsFound,
        duplicatesRemoved:           counters.duplicatesRemoved,
        filteredUrls:                counters.filteredUrls,
        skippedUrls:                 counters.skippedUrls,
        maxDepth,
        averageDepth
    };

}

module.exports = {
    formatDuration,
    buildEmptyResult,
    buildSitemapResult,
    finalizeBFSStats
};
