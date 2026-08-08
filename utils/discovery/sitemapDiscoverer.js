/**
 * ----------------------------------------
 * Sitemap Discovery Module
 * ----------------------------------------
 * Handles sitemap detection, XML parsing, recursive sitemap index reading,
 * and common sitemap fallback path probing.
 *
 * Single Responsibility:
 * - Priority 1: robots.txt sitemap URL resolution
 * - Priority 2: XML sitemap & index parsing
 * - Priority 3: Fallback sitemap path probing
 *
 * No BFS crawling logic, no error classification, no JSON report generation.
 */

const { getRobotSitemaps }                           = require("../robotsParser");
const { isUrlSet, isSitemapIndex, getPageUrls, getChildSitemaps } = require("../xmlParser");
const { filterUrls }                                 = require("../urlFilter");

/**
 * Common sitemap paths tried when robots.txt declares no sitemaps.
 */
const FALLBACK_SITEMAP_PATHS = [
    "/sitemap.xml",
    "/sitemap_index.xml",
    "/sitemap-index.xml",
    "/wp-sitemap.xml"
];

/**
 * Read a single sitemap URL and accumulate page URLs.
 * Recurses if sitemap is an index (<sitemapindex>).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} sitemapUrl
 * @param {Set<string>} visited
 * @param {Set<string>} pages
 */
async function readSitemap(page, sitemapUrl, visited, pages) {
    if (visited.has(sitemapUrl)) return;
    visited.add(sitemapUrl);

    console.log(`   Reading sitemap: ${sitemapUrl}`);

    try {
        await page.goto(sitemapUrl, {
            waitUntil: "domcontentloaded",
            timeout: 30000
        });

        const xml = await page.content();

        if (isUrlSet(xml)) {
            getPageUrls(xml).forEach(url => pages.add(url));
            return;
        }

        if (isSitemapIndex(xml)) {
            for (const child of getChildSitemaps(xml)) {
                await readSitemap(page, child, visited, pages);
            }
        }
    } catch {
        console.log(`   ⚠️  Skipping sitemap (unreachable): ${sitemapUrl}`);
    }
}

/**
 * Read multiple top-level sitemaps and return deduplicated internal URLs.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} sitemapUrls
 * @param {string} effectiveOrigin
 * @returns {Promise<string[]>}
 */
async function readAllSitemaps(page, sitemapUrls, effectiveOrigin) {
    const visited = new Set();
    const pages   = new Set();

    for (const sitemapUrl of sitemapUrls) {
        await readSitemap(page, sitemapUrl, visited, pages);
    }

    console.log("🔄 Normalizing and deduplicating URLs...");
    return filterUrls([...pages], effectiveOrigin);
}

/**
 * Probe well-known sitemap fallback paths on the target domain.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} effectiveOrigin
 * @returns {Promise<string[]>}
 */
async function discoverFallbackSitemaps(page, effectiveOrigin) {
    const found = [];

    for (const sitemapPath of FALLBACK_SITEMAP_PATHS) {
        const url = effectiveOrigin + sitemapPath;
        try {
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
            const xml = await page.content();
            if (isUrlSet(xml) || isSitemapIndex(xml)) {
                console.log(`   ✅ Sitemap found: ${url}`);
                found.push(url);
            }
        } catch { /* path does not exist — continue */ }
    }

    return found;
}

/**
 * Attempts sitemap-based discovery (robots.txt & fallback paths).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} websiteUrl
 * @param {string} effectiveOrigin
 * @returns {Promise<{ discovered: boolean, pages: string[], method: string|null }>}
 */
async function discoverPagesFromSitemaps(page, websiteUrl, effectiveOrigin) {
    // Priority 1 & 2: robots.txt sitemaps
    console.log("📄 Loading robots.txt for sitemap declarations...");
    const robotsSitemaps = await getRobotSitemaps(page, websiteUrl);

    if (robotsSitemaps.length > 0) {
        console.log(`✅ Sitemaps found in robots.txt: ${robotsSitemaps.length}`);
        console.log("🗺️  Parsing XML sitemap(s)...");
        const pages = await readAllSitemaps(page, robotsSitemaps, effectiveOrigin);
        if (pages.length > 0) {
            return { discovered: true, pages, method: "sitemap-robots" };
        }
    }

    // Priority 3: Fallback sitemap paths
    console.log("\n🔎 No sitemaps in robots.txt — Trying common sitemap locations...");
    const fallbackSitemaps = await discoverFallbackSitemaps(page, effectiveOrigin);

    if (fallbackSitemaps.length > 0) {
        console.log("🗺️  Parsing discovered sitemap(s)...");
        const pages = await readAllSitemaps(page, fallbackSitemaps, effectiveOrigin);
        if (pages.length > 0) {
            return { discovered: true, pages, method: "sitemap-fallback" };
        }
    }

    return { discovered: false, pages: [], method: null };
}

module.exports = {
    discoverPagesFromSitemaps,
    readAllSitemaps,
    discoverFallbackSitemaps
};
