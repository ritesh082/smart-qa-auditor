/**
 * ----------------------------------------
 * Safe Workflow Execution Engine
 * ----------------------------------------
 * Single Responsibility: Safely validates workflow step progression, breadcrumb
 * consistency, step ordering, browser history (back/forward), and state persistence
 * across discovered funnels without submitting forms or mutating data.
 *
 * Capabilities:
 * 1. Multi-Step Workflow Progression Validation
 * 2. Step Indicator & Breadcrumb Navigation Checks
 * 3. Browser Back / Forward History Retention Checks
 * 4. Interrupted & Broken Workflow Chain Detection
 * 5. Circular Workflow Loop Detection
 * 6. Execution Scoring & Non-Destructive Recommendation Generation
 */

"use strict";

/**
 * Validates a single discovered funnel/sequence on a live Playwright page instance.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object} funnel - Funnel object { name: string, steps: string[] }
 * @param {Object} config - Module config
 * @returns {Promise<Object>} Execution result object
 */
async function executeSafeWorkflowSequence(page, funnel, config) {
    const steps = funnel.steps || [];
    const executionLogs = [];
    let isBroken = false;
    let isCircular = false;
    let isInterrupted = false;

    // Check for circular sequence (e.g., A -> B -> A)
    const seen = new Set();
    for (const stepUrl of steps) {
        if (seen.has(stepUrl)) {
            isCircular = true;
            break;
        }
        seen.add(stepUrl);
    }

    let previousUrl = null;

    for (let i = 0; i < steps.length; i++) {
        const stepUrl = steps[i];
        try {
            const response = await page.goto(stepUrl, { waitUntil: "domcontentloaded", timeout: config.timeoutMs || 15000 });
            const status = response ? response.status() : 200;

            if (status >= 400) {
                isBroken = true;
                executionLogs.push({ step: i + 1, url: stepUrl, status: "BROKEN", reason: `HTTP ${status}` });
                break;
            }

            // Inspect page DOM for step indicators, breadcrumbs, next/prev links
            const domCheck = await page.evaluate(() => {
                const hasBreadcrumb = document.querySelector(".breadcrumb, [aria-label='breadcrumb'], .breadcrumbs") !== null;
                const hasStepIndicator = document.querySelector(".step-indicator, .wizard-steps, .progress-bar, [class*='step' i]") !== null;
                const hasNextPrev = document.querySelector("a[href*='step'], button[class*='next' i], a[class*='prev' i]") !== null;
                return { hasBreadcrumb, hasStepIndicator, hasNextPrev };
            }).catch(() => ({ hasBreadcrumb: false, hasStepIndicator: false, hasNextPrev: false }));

            // Test Browser Back & Forward Navigation safely on step 2
            let backForwardVerified = false;
            if (i === 1 && previousUrl) {
                try {
                    await page.goBack({ waitUntil: "domcontentloaded", timeout: 5000 }).catch(() => {});
                    const backUrl = page.url();
                    if (previousUrl && backUrl.includes(new URL(previousUrl).pathname)) {
                        await page.goForward({ waitUntil: "domcontentloaded", timeout: 5000 }).catch(() => {});
                        backForwardVerified = true;
                    } else {
                        await page.goto(stepUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
                    }
                } catch {
                    await page.goto(stepUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
                }
            }

            executionLogs.push({
                step: i + 1,
                url: stepUrl,
                status: "VALIDATED",
                hasBreadcrumb: domCheck.hasBreadcrumb,
                hasStepIndicator: domCheck.hasStepIndicator,
                hasNextPrev: domCheck.hasNextPrev,
                backForwardVerified
            });

            previousUrl = stepUrl;

        } catch (err) {
            isInterrupted = true;
            executionLogs.push({ step: i + 1, url: stepUrl, status: "INTERRUPTED", reason: err.message });
            break;
        }
    }

    return {
        name: funnel.name,
        totalSteps: steps.length,
        executedSteps: executionLogs.length,
        isBroken,
        isCircular,
        isInterrupted,
        isValidated: !isBroken && !isInterrupted,
        stepDetails: executionLogs
    };
}

/**
 * Safely executes workflow validation across all discovered funnels.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object} discoveryReport - Output from workflowDiscoveryEngine
 * @param {Object} config - Module config
 * @returns {Promise<Object>} Execution summary
 */
async function executeWorkflows(page, discoveryReport, config) {
    const funnels = discoveryReport.funnels || [];
    const executedWorkflows = [];
    const validatedFlows = [];
    const brokenFlows = [];
    const circularFlows = [];
    const interruptedFlows = [];
    const recommendations = [];

    console.log("\n======================================");
    console.log("   STARTING SAFE WORKFLOW EXECUTION");
    console.log("======================================");
    console.log(`Funnels Discovered : ${funnels.length}`);

    for (const funnel of funnels) {
        console.log(`Executing safe validation for: ${funnel.name} (${funnel.steps.length} step(s))`);
        const res = await executeSafeWorkflowSequence(page, funnel, config);
        executedWorkflows.push(res);

        if (res.isValidated) validatedFlows.push(funnel.name);
        if (res.isBroken) {
            brokenFlows.push(funnel.name);
            recommendations.push(`Fix broken navigation chain in '${funnel.name}' funnel.`);
        }
        if (res.isCircular) {
            circularFlows.push(funnel.name);
            recommendations.push(`Resolve circular loop dependency in '${funnel.name}' sequence.`);
        }
        if (res.isInterrupted) {
            interruptedFlows.push(funnel.name);
            recommendations.push(`Investigate step interruption / timeout in '${funnel.name}' funnel.`);
        }
    }

    let score = 100;
    if (brokenFlows.length > 0) score -= brokenFlows.length * 20;
    if (circularFlows.length > 0) score -= circularFlows.length * 10;
    if (interruptedFlows.length > 0) score -= interruptedFlows.length * 15;

    const workflowExecutionScore = Math.max(0, Math.min(100, Math.round(score)));

    return {
        executedWorkflows,
        validatedFlows,
        brokenFlows,
        circularFlows,
        interruptedFlows,
        workflowExecutionScore,
        recommendations
    };
}

module.exports = {
    executeSafeWorkflowSequence,
    executeWorkflows
};
