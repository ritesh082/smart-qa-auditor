/**
 * ----------------------------------------
 * BFS Queue & Visited State Manager
 * ----------------------------------------
 * Encapsulates BFS crawl queue operations, visited URL set,
 * and depth tracking.
 *
 * Single Responsibility:
 * - Queue push/pop operations with depth tracking
 * - Duplicate checking via visited Set
 * - Managing MAX_PAGES and MAX_DEPTH boundary constraints
 * - Maintaining URL → Depth mapping
 *
 * No crawler orchestration, no browser actions, no file I/O.
 */

const MAX_PAGES = 300;
const MAX_DEPTH = 5;
const DEFAULT_MAX_DEPTH = 5;

class BFSQueueManager {
    /**
     * @param {string} startUrl  - Normalized start URL.
     * @param {number} [maxPages=300] - Hard cap on total visited pages.
     * @param {number} [maxDepth=5]   - Hard cap on BFS crawl depth.
     *   Links discovered at depth > maxDepth will NOT be enqueued,
     *   stopping the BFS from exploring beyond this level.
     */
    constructor(startUrl, maxPages = MAX_PAGES, maxDepth = MAX_DEPTH) {
        this.maxPages    = maxPages;
        this.maxDepth    = maxDepth;
        this.queue       = [];
        this.visited     = new Set();
        this.depthMap    = new Map();

        if (startUrl) {
            this.push(startUrl, 0);
        }
    }

    /**
     * Push a new URL to the queue if it passes all constraints:
     * - Not already visited
     * - maxPages limit not reached
     * - depth does not exceed maxDepth
     *
     * @param {string} url
     * @param {number} depth
     * @returns {boolean} True if added, false if rejected by any constraint.
     */
    push(url, depth) {
        if (this.visited.has(url)) return false;
        if (this.visited.size >= this.maxPages) return false;
        if (depth > this.maxDepth) return false;  // Q1: depth limit enforcement
        this.visited.add(url);
        this.depthMap.set(url, depth);
        this.queue.push({ url, depth });
        return true;
    }

    /**
     * Pop the next URL tuple from the front of the queue.
     *
     * @returns {{ url: string, depth: number } | null}
     */
    pop() {
        return this.queue.shift() || null;
    }

    /**
     * Check if a URL has already been visited.
     *
     * @param {string} url
     * @returns {boolean}
     */
    hasVisited(url) {
        return this.visited.has(url);
    }

    /**
     * Check if the queue is empty.
     *
     * @returns {boolean}
     */
    isEmpty() {
        return this.queue.length === 0;
    }

    /**
     * Check if total visited count has reached maxPages cap.
     *
     * @returns {boolean}
     */
    isFull() {
        return this.visited.size >= this.maxPages;
    }

    /**
     * Get sorted array of all visited page URLs.
     *
     * @returns {string[]}
     */
    getVisitedPages() {
        return [...this.visited].sort();
    }
}

module.exports = BFSQueueManager;
