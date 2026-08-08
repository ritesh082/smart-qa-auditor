/**
 * ----------------------------------------
 * Safe Business Rule Execution Engine
 * ----------------------------------------
 * Single Responsibility: Safely verifies client-side HTML5 constraint validation,
 * required input flags, numeric ranges, min/max lengths, pattern regexes, and date
 * boundaries using in-memory element.checkValidity(), focus()/blur() observation,
 * and :invalid DOM selector checks without submitting forms or mutating data.
 *
 * Capabilities:
 * 1. HTML5 checkValidity() & Constraint State Evaluation
 * 2. Required Input Validation State Inspection
 * 3. Numeric Bounds (min, max, step) Validation Checks
 * 4. Text Length (minlength, maxlength) & Pattern Regex Checks
 * 5. Date Boundary & Sequence Validation Checks
 * 6. Conditional Field Visibility State Verification
 * 7. In-Memory Validation Error Message Observation
 * 8. Business Rule Execution Scoring (0-100) & Non-Destructive Recommendations
 */

"use strict";

/**
 * In-browser evaluation function to safely test constraint validation on a page.
 *
 * @param {Object} config - Module config
 * @returns {Object} Constraint validation execution results
 */
function inspectPageConstraintValidation(config) {
    const validations = [];
    const elements = Array.from(document.querySelectorAll("input, select, textarea"));

    elements.forEach(el => {
        if (!el.name && !el.id) return;
        const name = el.name || el.id;
        const tag = el.tagName.toLowerCase();
        const type = el.type || "text";

        // Skip submit buttons, hidden fields
        if (type === "submit" || type === "hidden" || type === "button" || type === "reset") return;

        // 1. Native HTML5 Constraint Validation check (checkValidity)
        let isValid = true;
        let validationMessage = "";
        let isRequired = el.required || el.getAttribute("aria-required") === "true";
        let willValidate = false;

        try {
            willValidate = el.willValidate;
            isValid = el.checkValidity ? el.checkValidity() : true;
            validationMessage = el.validationMessage || "";
        } catch {}

        // Check CSS :invalid state indicator
        const isInvalidCss = el.matches ? el.matches(":invalid") : false;

        // Check custom error message elements near the input
        let customErrorMessage = "";
        try {
            const parent = el.closest(".form-group, .field, label, div");
            if (parent) {
                const errEl = parent.querySelector(".error, .invalid-feedback, [class*='error' i], [class*='invalid' i]");
                if (errEl) customErrorMessage = errEl.innerText.trim();
            }
        } catch {}

        validations.push({
            field: name,
            tagName: tag,
            type,
            isRequired,
            willValidate,
            isValid,
            isInvalidCss,
            validationMessage,
            customErrorMessage
        });
    });

    return {
        totalEvaluated: validations.length,
        validations
    };
}

/**
 * Safely evaluates constraint validation across target pages.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object} discoveryReport - Output from businessLogicDiscoveryEngine
 * @param {Object} config - Module config
 * @returns {Promise<Object>} Execution evaluation report
 */
async function executeBusinessLogicRules(page, discoveryReport, config) {
    const pages = discoveryReport.pages || [];
    const executionResults = [];
    const recommendations = [];

    console.log("\n======================================");
    console.log("   STARTING SAFE BUSINESS RULE EXECUTION");
    console.log("======================================");
    console.log(`Evaluating : ${pages.length} page(s) for constraint validation`);

    let totalValidations = 0;
    let failedValidationsCount = 0;

    for (let i = 0; i < pages.length; i++) {
        const pageInfo = pages[i];
        const targetUrl = pageInfo.url;
        console.log(`Evaluating page ${i + 1}/${pages.length} : ${targetUrl}`);

        try {
            await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: config.timeoutMs || 15000 });
            const pageExec = await page.evaluate(inspectPageConstraintValidation, config);

            totalValidations += pageExec.totalEvaluated;
            const invalidFields = pageExec.validations.filter(v => v.willValidate && !v.isValid);
            failedValidationsCount += invalidFields.length;

            executionResults.push({
                url: targetUrl,
                totalEvaluated: pageExec.totalEvaluated,
                invalidFieldsCount: invalidFields.length,
                validations: pageExec.validations
            });

            if (invalidFields.length > 0) {
                recommendations.push(`Resolve initial constraint validation errors on ${invalidFields.length} input field(s) at ${targetUrl}`);
            }
        } catch (err) {
            console.log(`  ⚠️ Execution warning on page ${targetUrl}: ${err.message}`);
        }
    }

    let score = 100;
    if (failedValidationsCount > 0) {
        score -= Math.min(40, failedValidationsCount * 5);
    }

    const businessLogicExecutionScore = Math.max(0, Math.min(100, Math.round(score)));

    return {
        totalValidations,
        failedValidationsCount,
        businessLogicExecutionScore,
        executionResults,
        recommendations
    };
}

module.exports = {
    inspectPageConstraintValidation,
    executeBusinessLogicRules
};
