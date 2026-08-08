/**
 * ----------------------------------------
 * Crawl Timing Module
 * ----------------------------------------
 * Pure functions for crawl page timing analysis.
 *
 * Single Responsibility:
 * - Computing fastest/slowest/average page load times
 * - Building the crawlTimeAnalysis report block for discovery.json
 *
 * No crawler logic. No file I/O. No BFS coordination.
 * Receives a timing array, returns an analysis summary object.
 */

/**
 * Computes crawl time analysis from per-page timing data.
 *
 * Only successful page loads (entries without an `error` property)
 * are included in the analysis. Error pages have a timing entry too
 * but represent network failure time, not page load performance.
 *
 * @param {Array<{url:string, timeMs:number, error?:string}>} pageTimes
 *   Array of page timing records collected during BFS crawl.
 * @returns {{
 *   averagePageTimeMs: number,
 *   fastestPage: {url:string, timeMs:number}|null,
 *   slowestPage: {url:string, timeMs:number}|null,
 *   totalCrawledTimeMs: number,
 *   pagesTimedSuccessfully: number
 * }}
 */
function buildCrawlTimeAnalysis(pageTimes) {

    // Exclude error entries — they measure network failure, not page performance
    const validTimes = pageTimes.filter(
        p => typeof p.timeMs === "number" && !p.error
    );

    if (validTimes.length === 0) {
        return {
            averagePageTimeMs:      0,
            fastestPage:            null,
            slowestPage:            null,
            totalCrawledTimeMs:     0,
            pagesTimedSuccessfully: 0
        };
    }

    const sorted    = [...validTimes].sort((a, b) => a.timeMs - b.timeMs);
    const totalTime = validTimes.reduce((sum, p) => sum + p.timeMs, 0);

    return {
        averagePageTimeMs:      Math.round(totalTime / validTimes.length),
        fastestPage:            { url: sorted[0].url,                    timeMs: sorted[0].timeMs },
        slowestPage:            { url: sorted[sorted.length - 1].url,   timeMs: sorted[sorted.length - 1].timeMs },
        totalCrawledTimeMs:     totalTime,
        pagesTimedSuccessfully: validTimes.length
    };

}

module.exports = {
    buildCrawlTimeAnalysis
};
