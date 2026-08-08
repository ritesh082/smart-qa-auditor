/**
 * ----------------------------------------
 * Crawl Navigator & Network Interceptor
 * ----------------------------------------
 * Encapsulates Playwright page navigation, network route aborts,
 * reachability checks, and canonical protocol detection.
 *
 * Single Responsibility:
 * - Pre-flight reachability & canonical HTTPS origin detection
 * - Aborting heavy media resources during BFS crawl for performance
 * - Safely performing page navigation with timeout management
 *
 * No queue state, no statistics building, no JSON generation.
 */

/**
 * Pre-flight check: verifies website reachability and detects the canonical
 * origin URL after following all HTTP redirects.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} websiteUrl
 * @returns {Promise<{ reachable: boolean, canonicalOrigin: string|null }>}
 */
async function checkReachabilityAndCanonicalOrigin(page, websiteUrl) {
    let response;
    try {
        response = await page.goto(websiteUrl, {
            waitUntil: "domcontentloaded",
            timeout: 30000
        });
    } catch (err) {
        console.error(`\n❌ Reachability check FAILED for: ${websiteUrl}`);
        console.error(`   Error type    : ${err.constructor.name}`);
        console.error(`   Error message : ${err.message}`);
        console.error(`   Final page URL: ${page.url()}`);
        return { reachable: false, canonicalOrigin: null };
    }

    if (!response) {
        console.error(`\n❌ Reachability check returned null response for: ${websiteUrl}`);
        return { reachable: false, canonicalOrigin: null };
    }

    const status    = response.status();
    const finalUrl  = page.url();
    const reachable = status >= 200 && status < 400;

    if (!reachable) {
        console.error(`\n❌ Reachability check failed — HTTP ${status} for: ${websiteUrl}`);
        console.error(`   Final URL: ${finalUrl}`);
    }

    return { reachable, canonicalOrigin: reachable ? new URL(finalUrl).origin : null };
}

/**
 * Configure Playwright route interception to abort heavy static assets
 * (images, media, fonts) during crawl to maximize speed.
 *
 * @param {import('@playwright/test').Page} page
 */
async function setupCrawlRouteInterception(page) {
    await page.route("**/*", route => {
        const type = route.request().resourceType();
        if (["image", "media", "font"].includes(type)) {
            route.abort();
        } else {
            route.continue();
        }
    }).catch(() => {});
}

/**
 * Navigates to a target URL safely with timeout and load state wait.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} url
 * @param {number} [timeout=30000]
 */
async function navigateToPage(page, url, timeout = 30000) {
    await page.goto(url, {
        waitUntil: "load",
        timeout
    });

    // Best-effort: give JS frameworks extra time for lazy-loaded navigation menus
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
}

module.exports = {
    checkReachabilityAndCanonicalOrigin,
    setupCrawlRouteInterception,
    navigateToPage
};
