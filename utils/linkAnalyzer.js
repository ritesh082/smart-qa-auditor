/**
 * ----------------------------------------
 * SEO Link Analyzer Module (Upgraded)
 * ----------------------------------------
 * Responsible for inspecting page links:
 * - Total hyperlink count
 * - Internal links (same domain origin)
 * - External links (different domain origin)
 * - Nofollow links (rel="nofollow")
 * - Target blank links (target="_blank")
 * - Internal target URLs array (for graph/orphan/click depth analysis)
 * - Broken Link & Redirect Analyzer for internal URLs (200 Working, 301/302 Redirect, 404/500 Broken)
 * - Returns classification: PASS / WARNING / FAIL
 */

const { isSameDomain } = require("./urlFilter");

/**
 * Analyzes internal and external hyperlinks, broken links, redirects, and link attributes.
 *
 * @param {import('@playwright/test').Page} page - Playwright page instance.
 * @param {string} baseDomain - Origin of the target website.
 * @param {import('@playwright/test').APIRequestContext} [requestContext] - Playwright API request context.
 * @param {Map<string, {status: number|string}>} [probeCache] - Cross-page result cache. URLs already probed
 *   by a previous page reuse the cached HTTP result, eliminating duplicate requests.
 * @returns {Promise<Object>} Link evaluation object.
 */
async function analyzeLinks(page, baseDomain, requestContext, probeCache) {

    // Concurrency limit for parallel HTTP probing — enough to be fast,
    // low enough not to flood the target server or trigger rate-limiting.
    const CONCURRENCY = 10;

    try {

        // ── Phase 1: DOM extraction ──────────────────────────────────────
        const t0 = Date.now();
        const linkDetails = await page.evaluate(() => {
            const anchors = Array.from(document.querySelectorAll("a[href]"));

            return anchors.map(a => {
                const rawHref = a.getAttribute("href") || "";
                const href = a.href || "";
                const rel = (a.getAttribute("rel") || "").toLowerCase();
                const target = (a.getAttribute("target") || "").toLowerCase();
                const anchorText = (a.innerText || a.textContent || "").trim();

                return {
                    rawHref,
                    href,
                    isNofollow: rel.includes("nofollow"),
                    isTargetBlank: target === "_blank",
                    anchorText
                };
            }).filter(item => {
                const h = item.href;
                return h && h.length > 0 && !h.startsWith("javascript:") && !h.startsWith("mailto:") && !h.startsWith("tel:");
            });
        });
        const evalMs = Date.now() - t0;

        let internalLinks = 0;
        let externalLinks = 0;
        let nofollowLinks = 0;
        let targetBlankLinks = 0;

        const internalUrlsSet = new Set();
        const internalLinkMap = new Map();

        for (const item of linkDetails) {
            if (item.isNofollow) nofollowLinks++;
            if (item.isTargetBlank) targetBlankLinks++;

            if (isSameDomain(item.href, baseDomain)) {
                internalLinks++;
                internalUrlsSet.add(item.href);

                if (!internalLinkMap.has(item.href)) {
                    internalLinkMap.set(item.href, item.anchorText);
                }
            } else {
                externalLinks++;
            }
        }

        const totalLinks = linkDetails.length;

        let workingLinks = 0;
        let redirectLinks = 0;
        let brokenLinks = 0;
        const brokenLinkDetails = [];
        const redirectLinkDetails = [];

        // ── Phase 2: Parallel HTTP probing (with cross-page cache) ───────
        const t1 = Date.now();
        let urlsFromCache = 0;
        let urlsActuallyProbed = 0;

        if (requestContext && internalUrlsSet.size > 0) {
            const uniqueInternalUrls = [...internalUrlsSet];

            /**
             * Probes a single URL: checks the cache first, falls back to HTTP HEAD→GET.
             * Writes result into the cache so subsequent pages skip the request.
             * @param {string} url
             * @returns {Promise<{url: string, httpStatus: number|string}>}
             */
            async function probeUrl(url) {
                // Normalize cache key: strip URL fragment — fragments are client-side only
                // and are never transmitted to the server. Two URLs differing only in fragment
                // (e.g. /page#intro vs /page#contact) produce identical HTTP responses.
                // Stripping ensures they share one cache entry and one HTTP request.
                // The original `url` (with fragment) is returned so broken link reports
                // correctly show the exact href that appeared in the page source.
                const cacheKey = url.includes("#") ? url.split("#")[0] : url;

                // Cache hit — reuse result from a previous page scan (or earlier on this page)
                if (probeCache && probeCache.has(cacheKey)) {
                    urlsFromCache++;
                    return { url, httpStatus: probeCache.get(cacheKey) };
                }

                urlsActuallyProbed++;
                let httpStatus = 0;
                try {
                    // Probe the normalized (fragment-free) URL
                    const res = await requestContext.fetch(cacheKey, { method: "HEAD", maxRedirects: 0, timeout: 5000 }).catch(async () =>
                        requestContext.fetch(cacheKey, { method: "GET", maxRedirects: 0, timeout: 5000 }).catch(() => null)
                    );
                    httpStatus = res ? res.status() : 0;
                } catch {
                    httpStatus = "ERROR";
                }

                // Cache under normalized key — all response types cached:
                //   200 working, 301/302 redirect, 404 not found, 0 timeout, "ERROR" network error.
                // All are point-in-time results and safe to replay for the same URL on other pages.
                if (probeCache) probeCache.set(cacheKey, httpStatus);
                return { url, httpStatus }; // original URL preserved for accurate reporting
            }

            // Run all probes in parallel batches of CONCURRENCY.
            // Promise.allSettled ensures one failure never aborts sibling requests.
            for (let i = 0; i < uniqueInternalUrls.length; i += CONCURRENCY) {
                const batch   = uniqueInternalUrls.slice(i, i + CONCURRENCY);
                const results = await Promise.allSettled(batch.map(u => probeUrl(u)));

                for (const settled of results) {
                    if (settled.status !== "fulfilled") continue;
                    const { url, httpStatus } = settled.value;
                    const anchorText = internalLinkMap.get(url) || "";

                    if (httpStatus >= 200 && httpStatus < 300) {
                        workingLinks++;
                    } else if (httpStatus >= 300 && httpStatus < 400) {
                        redirectLinks++;
                        redirectLinkDetails.push({ url, status: httpStatus, anchorText });
                    } else {
                        brokenLinks++;
                        brokenLinkDetails.push({ url, status: httpStatus || "ERROR", anchorText });
                    }
                }
            }
        } else {
            workingLinks = internalLinks;
        }
        const probeMs = Date.now() - t1;

        let status = "PASS";
        let reason = null;

        if (totalLinks === 0) {
            status = "WARNING";
            reason = "No hyperlinks found on page";
        } else if (brokenLinks > 0) {
            status = "FAIL";
            reason = `${brokenLinks} broken internal link(s) detected (404/error)`;
        } else if (redirectLinks > 0) {
            status = "WARNING";
            reason = `${redirectLinks} internal link(s) lead to HTTP redirects (301/302)`;
        }

        return {
            totalLinks,
            internalLinks,
            externalLinks,
            nofollowLinks,
            targetBlankLinks,
            workingLinks,
            redirectLinks,
            brokenLinks,
            internalUrls: [...internalUrlsSet],
            brokenLinkDetails,
            redirectLinkDetails,
            status,
            reason,
            _timing: {
                evalMs,
                probeMs,
                urlsProbed:     internalUrlsSet.size,
                urlsFromCache,
                urlsActuallyProbed,
                concurrentRequests: CONCURRENCY,
                isSequential:   false
            }
        };

    } catch (error) {

        return {
            totalLinks: 0,
            internalLinks: 0,
            externalLinks: 0,
            nofollowLinks: 0,
            targetBlankLinks: 0,
            workingLinks: 0,
            redirectLinks: 0,
            brokenLinks: 0,
            internalUrls: [],
            brokenLinkDetails: [],
            redirectLinkDetails: [],
            status: "WARNING",
            reason: `Error analyzing page links: ${error.message}`
        };

    }

}

module.exports = {
    analyzeLinks
};
