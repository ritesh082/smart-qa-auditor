/**
 * Auth Validator
 * Purpose:        Detects whether a Playwright page represents a successful login state.
 * Responsibility: Validation logic only. Stateless and reusable across auth, permission, and role testing.
 * Dependencies:   None — accepts a Playwright page object; no imports required.
 */

"use strict";

/**
 * Validates login success using four strategies (first passing check wins):
 *   1. successUrlPattern — URL contains or matches the pattern (substring or regex)
 *   2. successSelector   — element visible after submit confirms login
 *   3. failureSelector   — element visible → login definitely failed
 *   4. Fallback          — URL hostname or path differs from the login page
 *
 * Returns false when no strategy passes, triggering the human-assist pause in authOrchestrator.
 *
 * @param  {import('@playwright/test').Page} page
 * @param  {Object}                          auth  auth config (loginUrl, selectors, patterns)
 * @returns {Promise<boolean>}
 */
async function isLoginSuccessful(page, auth) {
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    const url = page.url();

    if (auth.successUrlPattern) {
        if (url.includes(auth.successUrlPattern)) return true;
        try { if (new RegExp(auth.successUrlPattern).test(url)) return true; } catch {}
    }

    if (auth.successSelector) {
        try {
            if (await page.locator(auth.successSelector).isVisible({ timeout: 2000 })) return true;
        } catch {}
    }

    if (auth.failureSelector) {
        try {
            if (await page.locator(auth.failureSelector).isVisible({ timeout: 1000 })) return false;
        } catch {}
    }

    // Fallback: URL has moved away from the login page
    if (auth.loginUrl) {
        try {
            const login = new URL(auth.loginUrl);
            const curr  = new URL(url);
            if (curr.hostname !== login.hostname || curr.pathname !== login.pathname) return true;
        } catch {}
    }

    return false;
}

module.exports = { isLoginSuccessful };
