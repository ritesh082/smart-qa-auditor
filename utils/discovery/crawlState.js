/**
 * ----------------------------------------
 * Crawl State & Metrics Session Tracker
 * ----------------------------------------
 * Tracks accumulated metrics, page timing records, and error list
 * during an active crawl session.
 *
 * Single Responsibility:
 * - Counter management (crawled, external, duplicates, filtered, skipped)
 * - Page load timing collection
 * - Structured error collection
 *
 * No browser automation, no queue management, no file output.
 */

class CrawlStateTracker {
    constructor() {
        this.counters = {
            pagesCrawled:      0,
            externalUrlsFound: 0,
            duplicatesRemoved: 0,
            filteredUrls:      0,
            skippedUrls:       0
        };
        this.pageTimes = [];
        this.errors    = [];
    }

    /**
     * Record a successful page timing entry.
     *
     * @param {string} url
     * @param {number} timeMs
     */
    recordPageTime(url, timeMs) {
        this.pageTimes.push({ url, timeMs });
        this.counters.pagesCrawled++;
    }

    /**
     * Record an error timing and error object entry.
     *
     * @param {string} url
     * @param {number} timeMs
     * @param {Object} crawlError - Structured error object from crawlErrorClassifier.
     */
    recordError(url, timeMs, crawlError) {
        this.errors.push(crawlError);
        this.pageTimes.push({ url, timeMs, error: crawlError.reason });
        this.counters.skippedUrls++;
    }

    /**
     * Increment external URLs found counter.
     *
     * @param {number} [count=1]
     */
    addExternalCount(count = 1) {
        this.counters.externalUrlsFound += count;
    }

    /**
     * Increment filtered URLs counter.
     *
     * @param {number} count
     */
    addFilteredCount(count) {
        this.counters.filteredUrls += Math.max(0, count);
    }

    /**
     * Increment duplicates removed counter.
     *
     * @param {number} [count=1]
     */
    addDuplicateCount(count = 1) {
        this.counters.duplicatesRemoved += count;
    }
}

module.exports = CrawlStateTracker;
