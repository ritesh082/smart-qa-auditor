/**
 * ----------------------------------------
 * Keyboard Navigation Analyzer Module
 * ----------------------------------------
 * Performs keyboard accessibility analysis on a single Playwright page.
 *
 * This module is OPTIONAL and only invoked when:
 *   config.enableKeyboardNavigation === true
 *
 * Checks performed:
 * 1. Focusable elements without visible focus ring (outline: none / outline: 0)
 * 2. Interactive elements not reachable via Tab key (tabIndex < 0)
 * 3. Skip navigation links presence (e.g. "skip to content")
 * 4. Focus trap detection — verifies at least one landmark is present
 *    to ensure keyboard users are not stranded in content regions
 *
 * Single Responsibility:
 * - DOM-only keyboard navigation inspection
 * - Returns structured results only — no file I/O
 *
 * Public API:
 * - analyzeKeyboardNavigation(page, targetUrl) → Object
 */

/**
 * Analyzes keyboard navigation accessibility for a single Playwright page.
 * Assumes the page is already loaded (does not call page.goto itself).
 *
 * @param {import('@playwright/test').Page} page - Already-navigated Playwright page.
 * @param {string} targetUrl - URL of the current page (for labeling results).
 * @returns {Promise<Object>} Structured keyboard navigation analysis result.
 */
async function analyzeKeyboardNavigation(page, targetUrl) {
    try {
        const result = await page.evaluate(() => {

            // ── 1. Focusable elements with suppressed focus ring ──────────────
            const focusableSelectors = [
                "a[href]", "button", "input", "select", "textarea",
                "[tabindex]", "[contenteditable]"
            ];
            const allFocusable = Array.from(
                document.querySelectorAll(focusableSelectors.join(","))
            );

            const suppressedFocusRing = allFocusable.filter(el => {
                const style = window.getComputedStyle(el);
                const outline = style.getPropertyValue("outline");
                const outlineStyle = style.getPropertyValue("outline-style");
                const outlineWidth = style.getPropertyValue("outline-width");
                // Detect explicit suppression
                return (
                    outlineStyle === "none" ||
                    outlineWidth === "0px" ||
                    outline === "none" ||
                    outline.startsWith("0")
                );
            });

            const suppressedFocusRingCount = suppressedFocusRing.length;
            const suppressedFocusRingSamples = suppressedFocusRing
                .slice(0, 5)
                .map(el => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : "") + (el.className ? `.${String(el.className).split(" ")[0]}` : ""));

            // ── 2. Interactive elements excluded from Tab order ────────────────
            const tabExcluded = allFocusable.filter(el => {
                const ti = parseInt(el.getAttribute("tabindex"), 10);
                return !isNaN(ti) && ti < 0;
            });

            const tabExcludedCount = tabExcluded.length;
            const tabExcludedSamples = tabExcluded
                .slice(0, 5)
                .map(el => ({
                    tag:      el.tagName.toLowerCase(),
                    id:       el.id || null,
                    tabindex: el.getAttribute("tabindex")
                }));

            // ── 3. Skip navigation link ───────────────────────────────────────
            const skipLinks = Array.from(document.querySelectorAll("a[href]")).filter(a => {
                const text = (a.textContent || "").toLowerCase().trim();
                return (
                    text.includes("skip") ||
                    text.includes("jump to") ||
                    text.includes("go to main") ||
                    text.includes("skip to content") ||
                    text.includes("skip navigation")
                );
            });
            const hasSkipLink = skipLinks.length > 0;

            // ── 4. Landmark presence (basic focus-trap prevention check) ──────
            const landmarks = document.querySelectorAll(
                "main, nav, header, footer, aside, [role='main'], [role='navigation'], [role='banner'], [role='contentinfo']"
            );
            const hasLandmarks = landmarks.length > 0;

            return {
                totalFocusableElements:      allFocusable.length,
                suppressedFocusRingCount,
                suppressedFocusRingSamples,
                tabExcludedCount,
                tabExcludedSamples,
                hasSkipLink,
                hasLandmarks
            };
        });

        // ── Score Computation ─────────────────────────────────────────────────
        let score = 100;

        if (!result.hasSkipLink)  score -= 15;
        if (!result.hasLandmarks) score -= 15;

        // Penalise up to 30pts for suppressed focus rings (5pts each, max 6)
        const focusPenalty = Math.min(30, result.suppressedFocusRingCount * 5);
        score -= focusPenalty;

        // Penalise up to 20pts for tab-excluded interactive elements
        const tabPenalty = Math.min(20, result.tabExcludedCount * 4);
        score -= tabPenalty;

        const keyboardScore = Math.max(0, Math.min(100, Math.round(score)));

        return {
            url: targetUrl,
            keyboardScore,
            issues: {
                suppressedFocusRingCount:    result.suppressedFocusRingCount,
                suppressedFocusRingSamples:  result.suppressedFocusRingSamples,
                tabExcludedCount:            result.tabExcludedCount,
                tabExcludedSamples:          result.tabExcludedSamples,
                hasSkipLink:                 result.hasSkipLink,
                hasLandmarks:                result.hasLandmarks,
                totalFocusableElements:      result.totalFocusableElements
            }
        };

    } catch (error) {
        return {
            url:           targetUrl,
            keyboardScore: 0,
            issues: {
                error: error.message
            }
        };
    }
}

module.exports = { analyzeKeyboardNavigation };
