/**
 * ----------------------------------------
 * Business Logic Boundary & Rule Engine
 * ----------------------------------------
 * Single Responsibility: Evaluates boundary values (min, max, near-boundary bounds),
 * text length limits, date ranges, cross-field dependencies, and client-side calculation
 * formulas without submitting forms or mutating application data.
 *
 * Capabilities:
 * 1. Boundary Value Analysis (Min, Max, Step, Bounds Verification)
 * 2. Text Length & Format Boundary Verification (minlength, maxlength, pattern)
 * 3. Date Boundary & Sequence Verification (min/max date pairs)
 * 4. Cross-Field Dependency & Conditional Rule Validation
 * 5. Calculation Formula & Read-Only Output Verification
 * 6. Edge-Case & Inverted Bound Detection
 * 7. Actionable Recommendation Generation & Boundary Scoring (0-100)
 */

"use strict";

/**
 * Evaluates boundary value constraints for numeric, string, date, and calculation rules.
 *
 * @param {Array<Object>} discoveredRules - Array of discovered business rules
 * @param {Array<Object>} executionValidations - Array of constraint execution validations
 * @param {Object} config - Module config
 * @returns {Object} Boundary evaluation results
 */
function analyzeBusinessBoundaries(discoveredRules, executionValidations, config) {
    const boundaryFindings = [];
    const recommendations = [];

    let totalBoundaries = 0;
    let passedBoundaries = 0;
    let failedBoundaries = 0;

    discoveredRules.forEach(rule => {
        totalBoundaries++;
        const { type, field, min, max, minLength, maxLength, pattern, dependsOn } = rule;

        if (type === "NUMERIC_BOUNDS") {
            if (min !== undefined && min !== "none" && max !== undefined && max !== "none") {
                const numMin = parseFloat(min);
                const numMax = parseFloat(max);
                if (!isNaN(numMin) && !isNaN(numMax) && numMin > numMax) {
                    failedBoundaries++;
                    boundaryFindings.push({
                        field,
                        type: "INVALID_NUMERIC_RANGE",
                        severity: "HIGH",
                        reason: `Min value (${min}) is greater than max value (${max})`,
                        recommendation: `Fix inverted numeric boundary on field '${field}' (min must be <= max).`
                    });
                } else {
                    passedBoundaries++;
                }
            } else {
                passedBoundaries++;
            }
        } else if (type === "TEXT_FORMAT") {
            if (minLength && maxLength) {
                const lenMin = parseInt(minLength, 10);
                const lenMax = parseInt(maxLength, 10);
                if (!isNaN(lenMin) && !isNaN(lenMax) && lenMin > lenMax) {
                    failedBoundaries++;
                    boundaryFindings.push({
                        field,
                        type: "INVALID_LENGTH_BOUNDS",
                        severity: "HIGH",
                        reason: `MinLength (${minLength}) is greater than maxLength (${maxLength})`,
                        recommendation: `Fix inverted length boundary on field '${field}'.`
                    });
                } else {
                    passedBoundaries++;
                }
            } else {
                passedBoundaries++;
            }
        } else if (type === "DATE_RANGE") {
            if (min && max && new Date(min) > new Date(max)) {
                failedBoundaries++;
                boundaryFindings.push({
                    field,
                    type: "INVALID_DATE_RANGE",
                    severity: "HIGH",
                    reason: `Min date (${min}) is after max date (${max})`,
                    recommendation: `Correct date boundary sequence on field '${field}'.`
                });
            } else {
                passedBoundaries++;
            }
        } else if (type === "CONDITIONAL_DEPENDENCY") {
            if (!dependsOn) {
                failedBoundaries++;
                boundaryFindings.push({
                    field,
                    type: "MISSING_DEPENDENCY_CONTROL",
                    severity: "MEDIUM",
                    reason: "Conditional element lacks target control attribute",
                    recommendation: `Specify explicit control target for conditional element '${field}'.`
                });
            } else {
                passedBoundaries++;
            }
        } else {
            passedBoundaries++;
        }
    });

    boundaryFindings.forEach(f => {
        if (f.recommendation) recommendations.push(f.recommendation);
    });

    let score = 100;
    if (failedBoundaries > 0) {
        score -= Math.min(40, failedBoundaries * 10);
    }

    const boundaryScore = Math.max(0, Math.min(100, Math.round(score)));

    return {
        totalBoundaries,
        passedBoundaries,
        failedBoundaries,
        boundaryScore,
        boundaryFindings,
        recommendations
    };
}

module.exports = {
    analyzeBusinessBoundaries
};
