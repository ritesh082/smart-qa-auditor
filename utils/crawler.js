/**
 * ----------------------------------------
 * Website Discovery Engine (v2 — Enterprise Orchestrator)
 * ----------------------------------------
 * High-level orchestrator for website page discovery.
 *
 * Single Responsibility (SRP):
 * - Control the 4-priority discovery workflow
 * - Coordinate specialized discovery helper modules
 * - Expose the public API
 *
 * Workflow Strategy:
 * 1. Reachability & Canonical HTTPS Origin Pre-flight Check (crawlNavigator)
 * 2. Sitemap Discovery via robots.txt & Fallback Paths (sitemapDiscoverer)
 * 3. Breadth-First Search (BFS) Page Crawling (bfsQueue, crawlState, crawlNavigator)
 * 4. Statistics & Report Envelope Generation (crawlStatistics, crawlDepthTracker)
 *
 * Helper Modules Coordinated:
 * - utils/discovery/bfsQueue.js           → Queue & Visited state management
 * - utils/discovery/crawlState.js         → Live metrics & timing session tracker
 * - utils/discovery/crawlNavigator.js     → Page navigation & network interceptor
 * - utils/discovery/sitemapDiscoverer.js → Sitemap resolution engine
 * - utils/crawlErrorClassifier.js         → Error classification helper
 * - utils/crawlDepthTracker.js           → Depth calculation & grouping
 * - utils/crawlStatistics.js             → Stats envelope builder
 * - utils/urlNormalizer.js & urlFilter.js → Canonicalization & link filtering
 * - utils/htmlParser.js                  → DOM link extraction
 *
 * Public API (100% Backward Compatible):
 * - getWebsitePages(page, websiteUrl)          → string[]
 * - getWebsitePagesWithStats(page, websiteUrl) → Object
 */

const { filterUrls, isSameDomain }                 = require("./urlFilter");
const { extractPageLinks, extractNavigationLinks } = require("./htmlParser");
const { normalizeUrl }                             = require("./urlNormalizer");
const { classifyCrawlError }                       = require("./crawlErrorClassifier");
const { computeDepthStats }                        = require("./crawlDepthTracker");
const { buildEmptyResult, buildSitemapResult, finalizeBFSStats } = require("./crawlStatistics");
const { getConfig }                                = require("./configReader");

const BFSQueueManager                   = require("./discovery/bfsQueue");
const CrawlStateTracker                = require("./discovery/crawlState");
const { discoverPagesFromSitemaps }     = require("./discovery/sitemapDiscoverer");
const { checkReachabilityAndCanonicalOrigin, setupCrawlRouteInterception, navigateToPage } = require("./discovery/crawlNavigator");

// ─────────────────────────────────────────────
// BFS CRAWL ENGINE — Internal Orchestration
// ─────────────────────────────────────────────

/**
 * Execute Breadth-First Search (BFS) page crawl starting from homepage.
 *
 * Uses BFSQueueManager for queue/visited state and CrawlStateTracker
 * for session metrics and timing data.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} startUrl
 * @param {string} effectiveOrigin - Canonical HTTPS origin.
 * @returns {Promise<Object>}
 */
async function runBFSCrawl(page, startUrl, effectiveOrigin) {
    // Read configurable limits from config.crawl section (safe defaults: maxDepth=5, maxPages=300)
    let maxDepth = 5;
    let maxPages = 300;
    try {
        const cfg = getConfig();
        const crawlCfg = cfg.crawl || {};
        if (typeof crawlCfg.maxCrawlDepth === "number" && crawlCfg.maxCrawlDepth > 0) maxDepth = crawlCfg.maxCrawlDepth;
        if (typeof crawlCfg.maxCrawlPages === "number" && crawlCfg.maxCrawlPages > 0) maxPages = crawlCfg.maxCrawlPages;
    } catch { /* config not found — use defaults */ }

    console.log(`   ⚙️  BFS Limits — maxDepth: ${maxDepth}, maxPages: ${maxPages}`);

    const normalizedStart = normalizeUrl(startUrl, effectiveOrigin) || startUrl;
    const queue           = new BFSQueueManager(normalizedStart, maxPages, maxDepth);
    const state           = new CrawlStateTracker();
    let navScanPerformed  = false;

    // Abort heavy media/fonts for fast crawling
    await setupCrawlRouteInterception(page);

    while (!queue.isEmpty() && !queue.isFull()) {
        const { url: currentUrl, depth: currentDepth } = queue.pop();
        console.log(`   [Depth ${currentDepth}] Processing: ${currentUrl}`);

        const pageStartTime = Date.now();

        try {
            await navigateToPage(page, currentUrl, 30000);
            const pageTimeMs = Date.now() - pageStartTime;
            state.recordPageTime(currentUrl, pageTimeMs);

            // Extract links via standard <a> and data attributes
            const rawLinks = await extractPageLinks(page, effectiveOrigin);

            // Count external domain URLs
            rawLinks.forEach(url => {
                try {
                    if (!isSameDomain(url, effectiveOrigin)) state.addExternalCount(1);
                } catch {}
            });

            // Filter internal navigable URLs
            const filteredLinks = filterUrls(rawLinks, effectiveOrigin);
            state.addFilteredCount(rawLinks.length - filteredLinks.length);

            const unvisitedAnchors = filteredLinks.filter(link => !queue.hasVisited(link));
            const isStartPage       = (currentUrl === normalizedStart);

            // Navigation click scan on start page or when anchor scan yields no new links
            if (!navScanPerformed || isStartPage || unvisitedAnchors.length === 0) {
                const navLinks         = await extractNavigationLinks(page, currentUrl, effectiveOrigin);
                navScanPerformed       = true;
                const filteredNavLinks = filterUrls(navLinks, effectiveOrigin);
                const combined         = [...new Set([...filteredLinks, ...filteredNavLinks])];

                for (const link of combined) {
                    const added = queue.push(link, currentDepth + 1);
                    if (!added && queue.hasVisited(link)) state.addDuplicateCount(1);
                }
            } else {
                for (const link of filteredLinks) {
                    const added = queue.push(link, currentDepth + 1);
                    if (!added && queue.hasVisited(link)) state.addDuplicateCount(1);
                }
            }

            if (unvisitedAnchors.length > 0) {
                console.log(`      → Discovered ${unvisitedAnchors.length} new URL(s) at Depth ${currentDepth + 1}`);
            }

        } catch (err) {
            const pageTimeMs = Date.now() - pageStartTime;
            const crawlError = classifyCrawlError(currentUrl, err, "BFS Crawl");
            state.recordError(currentUrl, pageTimeMs, crawlError);
            console.log(`   ⚠️  Skipping page [${crawlError.reason}]: ${currentUrl}`);
        }
    }

    const { maxDepth: crawledMaxDepth, averageDepth } = computeDepthStats(queue.depthMap);

    return {
        pages:       queue.getVisitedPages(),
        bfsCounters: state.counters,
        maxDepth:    crawledMaxDepth,
        averageDepth,
        depthMap:    queue.depthMap,
        pageTimes:   state.pageTimes,
        errors:      state.errors
    };
}

// ─────────────────────────────────────────────
// PUBLIC ORCHESTRATOR API
// ─────────────────────────────────────────────

/**
 * Discovers all internal pages of a website using the 4-priority strategy
 * and returns an enriched result object.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} websiteUrl
 * @returns {Promise<Object>} Enriched discovery result.
 */
async function getWebsitePagesWithStats(page, websiteUrl) {
    const crawlStartTime = new Date();
    console.log("\n🔍 Starting Discovery Engine...");

    // 1. Pre-flight check
    console.log("📡 Checking website reachability...");
    const { reachable, canonicalOrigin } = await checkReachabilityAndCanonicalOrigin(page, websiteUrl);

    if (!reachable) {
        console.log(`\n❌ Website unreachable: ${websiteUrl}`);
        console.log(`❌ Remaining audits skipped.\n`);
        return buildEmptyResult(crawlStartTime);
    }

    const baseDomain      = new URL(websiteUrl).origin;
    const effectiveOrigin = canonicalOrigin || baseDomain;

    if (effectiveOrigin !== baseDomain) {
        console.log(`🔒 HTTPS normalization: ${baseDomain} → ${effectiveOrigin}`);
    }

    // 2. Sitemap Discovery (robots.txt & fallback paths)
    const sitemapResult = await discoverPagesFromSitemaps(page, websiteUrl, effectiveOrigin);

    if (sitemapResult.discovered) {
        console.log(`✅ Pages discovered via sitemap (${sitemapResult.method}): ${sitemapResult.pages.length}`);
        return buildSitemapResult(sitemapResult.pages, crawlStartTime, new Date(), sitemapResult.method);
    }

    // 3. BFS Crawl
    console.log("\n🕷️  No sitemap found — Beginning BFS Website Crawl...");
    const bfsResult    = await runBFSCrawl(page, websiteUrl, effectiveOrigin);
    const crawlEndTime = new Date();

    const stats = finalizeBFSStats(
        bfsResult.bfsCounters,
        bfsResult.pages,
        bfsResult.maxDepth,
        bfsResult.averageDepth,
        crawlStartTime,
        crawlEndTime
    );

    console.log(`\n✅ BFS Crawl completed. Pages discovered: ${bfsResult.pages.length}`);
    console.log(`⏱️  Total crawl duration: ${stats.totalCrawlDurationFormatted}`);

    return {
        pages:     bfsResult.pages,
        stats,
        depthMap:  bfsResult.depthMap,
        pageTimes: bfsResult.pageTimes,
        errors:    bfsResult.errors
    };
}

/**
 * Backward-compatible wrapper returning array of page URL strings.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} websiteUrl
 * @returns {Promise<string[]>}
 */
async function getWebsitePages(page, websiteUrl) {
    const result = await getWebsitePagesWithStats(page, websiteUrl);
    return result.pages;
}

module.exports = {
    getWebsitePages,
    getWebsitePagesWithStats
};