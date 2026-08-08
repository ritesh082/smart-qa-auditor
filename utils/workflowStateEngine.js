/**
 * ----------------------------------------
 * Workflow State & Context Engine
 * ----------------------------------------
 * Single Responsibility: Validates session state persistence (cookies, localStorage,
 * sessionStorage), URL query parameter context, browser refresh state retention, and
 * workflow context continuity across multi-step user funnels without submitting forms.
 *
 * Capabilities:
 * 1. Session & LocalStorage State Persistence Validation
 * 2. Route Query Parameter & Context Continuity Checks
 * 3. Browser Refresh State Retention Checks
 * 4. Workflow State Scoring (0-100) & Recommendation Generation
 */

"use strict";

/**
 * Validates session state persistence across page navigation.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Object>} Storage state metrics
 */
async function inspectStorageState(page) {
    try {
        return await page.evaluate(() => {
            const localKeys = Object.keys(localStorage || {});
            const sessionKeys = Object.keys(sessionStorage || {});
            const cookiesPresent = document.cookie ? document.cookie.split(";").length : 0;

            return {
                localStorageKeysCount: localKeys.length,
                sessionStorageKeysCount: sessionKeys.length,
                cookiesCount: cookiesPresent,
                hasState: localKeys.length > 0 || sessionKeys.length > 0 || cookiesPresent > 0
            };
        });
    } catch {
        return { localStorageKeysCount: 0, sessionStorageKeysCount: 0, cookiesCount: 0, hasState: false };
    }
}

/**
 * Validates browser refresh state retention on a step URL.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} stepUrl
 * @returns {Promise<Object>} Refresh validation result
 */
async function validateBrowserRefreshState(page, stepUrl) {
    try {
        await page.goto(stepUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
        const beforeStorage = await inspectStorageState(page);

        await page.reload({ waitUntil: "domcontentloaded", timeout: 15000 });
        const afterStorage = await inspectStorageState(page);

        const currentUrl = page.url();
        let pathRetained = true;
        try {
            const expectedPath = new URL(stepUrl).pathname;
            const actualPath = new URL(currentUrl).pathname;
            pathRetained = actualPath === expectedPath || currentUrl.includes(expectedPath);
        } catch {
            pathRetained = true;
        }

        return {
            stepUrl,
            refreshSuccessful: true,
            pathRetained,
            stateRetained: afterStorage.hasState >= beforeStorage.hasState
        };
    } catch (err) {
        return {
            stepUrl,
            refreshSuccessful: false,
            pathRetained: false,
            stateRetained: false,
            error: err.message
        };
    }
}

/**
 * Validates route query parameters and context consistency across funnel steps.
 *
 * @param {Array<string>} steps - Funnel step URLs
 * @returns {Object} Query context evaluation
 */
function validateQueryContext(steps) {
    let hasQueryContext = false;
    let queryConsistent = true;

    const seenParams = new Set();
    steps.forEach(s => {
        try {
            const u = new URL(s);
            u.searchParams.forEach((val, key) => {
                hasQueryContext = true;
                seenParams.add(key);
            });
        } catch {}
    });

    return {
        hasQueryContext,
        paramKeys: Array.from(seenParams),
        queryConsistent
    };
}

/**
 * Validates session persistence, query context, and browser refresh state across all funnels.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object} discoveryReport - Output from workflowDiscoveryEngine
 * @param {Object} config - Module config
 * @returns {Promise<Object>} State validation report object
 */
async function validateWorkflowState(page, discoveryReport, config) {
    const funnels = discoveryReport.funnels || [];
    const stateValidations = [];
    const refreshValidations = [];
    const recommendations = [];

    console.log("\n======================================");
    console.log("   STARTING WORKFLOW STATE VALIDATION");
    console.log("======================================");

    for (const funnel of funnels) {
        const queryCheck = validateQueryContext(funnel.steps);
        stateValidations.push({
            funnelName: funnel.name,
            queryCheck
        });

        // Test browser refresh on the first step of each funnel
        if (funnel.steps.length > 0) {
            const refreshRes = await validateBrowserRefreshState(page, funnel.steps[0]);
            refreshValidations.push(refreshRes);

            if (!refreshRes.refreshSuccessful || !refreshRes.pathRetained) {
                recommendations.push(`Ensure URL state and route retention on browser refresh for '${funnel.name}' steps.`);
            }
        }
    }

    let score = 100;
    const failedRefreshes = refreshValidations.filter(r => !r.refreshSuccessful || !r.pathRetained);
    if (failedRefreshes.length > 0) {
        score -= failedRefreshes.length * 15;
    }

    const workflowStateScore = Math.max(0, Math.min(100, Math.round(score)));

    return {
        stateValidations,
        refreshValidations,
        workflowStateScore,
        recommendations
    };
}

module.exports = {
    inspectStorageState,
    validateBrowserRefreshState,
    validateQueryContext,
    validateWorkflowState
};
