/**
 * ----------------------------------------
 * Crawl Depth Tracker
 * ----------------------------------------
 * Pure functions for crawl depth analysis.
 *
 * Single Responsibility:
 * - Computing max and average depth from a URL→depth map
 * - Grouping URLs into a depth breakdown report
 *
 * No crawler logic. No file I/O. No BFS coordination.
 * Receives a Map, returns data structures.
 */

/**
 * Computes max depth and average depth from a URL→depth map.
 *
 * @param {Map<string,number>} depthMap - URL → crawl depth mapping.
 * @returns {{ maxDepth: number, averageDepth: number }}
 */
function computeDepthStats(depthMap) {

    if (!depthMap || depthMap.size === 0) {
        return { maxDepth: 0, averageDepth: 0 };
    }

    const depths    = [...depthMap.values()];
    const maxDepth  = Math.max(...depths);
    const sum       = depths.reduce((a, b) => a + b, 0);
    const averageDepth = Math.round((sum / depths.length) * 10) / 10;

    return { maxDepth, averageDepth };

}

/**
 * Groups discovered page URLs by their crawl depth.
 * Used by discoveryWriter.js to build the depthBreakdown section
 * of discovery.json.
 *
 * @param {Map<string,number>} depthMap - URL → depth mapping.
 * @param {string[]} pages - List of discovered page URLs.
 * @returns {Object} Depth-keyed object: { "0": [...], "1": [...], "2": [...] }
 */
function buildDepthBreakdown(depthMap, pages) {

    if (!depthMap || depthMap.size === 0) return {};

    const breakdown = {};

    pages.forEach(url => {
        const depth = depthMap.has(url) ? depthMap.get(url) : 1;
        const key   = String(depth);
        if (!breakdown[key]) breakdown[key] = [];
        breakdown[key].push(url);
    });

    return breakdown;

}

module.exports = {
    computeDepthStats,
    buildDepthBreakdown
};
