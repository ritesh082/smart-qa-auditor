/**
 * ----------------------------------------
 * Accessibility Analyzer Module (v2 — Enterprise)
 * ----------------------------------------
 * Evaluates WCAG 2.1 accessibility compliance across all website pages.
 *
 * Phase 2B Enterprise Upgrades:
 * - WCAG rule mapping with criterion ID, level, impact and fix suggestion
 * - ARIA landmark analysis (main, nav, header, footer)
 * - Heading hierarchy analysis (h1 count, level skips)
 * - Skip navigation link detection (WCAG 2.4.1)
 * - WCAG conformance grade per page ("Fails A" / "A" / "AA")
 * - Optional keyboard navigation analysis (enableKeyboardNavigation: false by default)
 * - Enriched aggregate summary in accessibility.json
 *
 * Backward Compatibility:
 * - analyzePageAccessibility(page, url)    — return shape EXTENDED (new fields additive)
 * - analyzeWebsiteAccessibility(page, urls) — return shape EXTENDED (new fields additive)
 * - All existing fields preserved in original positions
 * - accessibility.json: all original top-level keys unchanged
 */

const fs   = require("fs");
const path = require("path");

const { getConfig }              = require("./configReader");
const { computeWcagGrade, getRule } = require("./wcagRules");

// ─────────────────────────────────────────────
// WCAG GRADE PRIORITY (for aggregation)
// ─────────────────────────────────────────────

/** Sort priority so we can find the worst grade across all pages. */
const GRADE_PRIORITY = {
    "Fails A":  3,
    "A":        2,
    "AA":       1,
    "Unknown":  0
};

// ─────────────────────────────────────────────
// PAGE ACCESSIBILITY AUDIT
// ─────────────────────────────────────────────

/**
 * Analyzes WCAG 2.1 accessibility compliance for a single Playwright page.
 *
 * Phase 2B additions (all additive — backward compatible):
 * - wcagGrade, wcagGradeExplanation
 * - issues.ariaLandmarks
 * - issues.headingStructure
 * - issues.skipNavigation
 * - issues.keyboard (null unless enableKeyboardNavigation is true)
 * - wcagViolations array
 *
 * @param {import('@playwright/test').Page} page
 * @param {string}  targetUrl
 * @param {Object}  [options]
 * @param {boolean} [options.enableKeyboardNavigation=false]
 * @returns {Promise<Object>}
 */
async function analyzePageAccessibility(page, targetUrl, options = {}) {

    const { enableKeyboardNavigation = false } = options;
    let httpStatus = 200;

    try {

        const response = await page.goto(targetUrl, {
            waitUntil: "domcontentloaded",
            timeout:   30000
        });
        if (response) httpStatus = response.status();

        // ── Core DOM audit (executes in browser context) ──────────────────
        const audit = await page.evaluate(() => {

            // ── 1. Missing Image Alt — WCAG 1.1.1 Level A ─────────────────
            const imgs            = Array.from(document.querySelectorAll("img"));
            const missingAltCount = imgs.filter(
                img => !img.hasAttribute("alt") || img.getAttribute("alt").trim() === ""
            ).length;

            // ── 2. Unlabeled Inputs — WCAG 1.3.1 Level A ──────────────────
            const inputs = Array.from(document.querySelectorAll(
                "input:not([type='hidden']):not([type='submit']):not([type='button']), select, textarea"
            ));
            const unlabeledInputsCount = inputs.filter(input => {
                const id        = input.getAttribute("id");
                const hasLabel  = id ? document.querySelector(`label[for="${id}"]`) : null;
                const inLabel   = input.closest("label");
                const ariaLabel = input.getAttribute("aria-label") || input.getAttribute("aria-labelledby");
                return !hasLabel && !inLabel && !ariaLabel;
            }).length;

            // ── 3. HTML Lang Attribute — WCAG 3.1.1 Level A ───────────────
            const htmlLang    = (document.documentElement.getAttribute("lang") || "").trim();
            const missingLang = htmlLang.length === 0;

            // ── 4. Page Title — WCAG 2.4.2 Level A ────────────────────────
            const titleText   = (document.title || "").trim();
            const missingTitle = titleText.length === 0;

            // ── 5. Empty Buttons — WCAG 4.1.2 Level A ─────────────────────
            const buttons = Array.from(document.querySelectorAll("button, input[type='button'], input[type='submit']"));
            const emptyButtonsCount = buttons.filter(btn => {
                const text = (btn.innerText || btn.textContent || btn.getAttribute("value") || "").trim();
                const aria = btn.getAttribute("aria-label") || btn.getAttribute("aria-labelledby");
                return !text && !aria;
            }).length;

            // ── 6. Empty Links — WCAG 4.1.2 Level A ───────────────────────
            const links = Array.from(document.querySelectorAll("a[href]"));
            const emptyLinksCount = links.filter(a => {
                const text   = (a.innerText || a.textContent || "").trim();
                const aria   = a.getAttribute("aria-label") || a.getAttribute("aria-labelledby");
                const imgEl  = a.querySelector("img");
                const imgAlt = imgEl ? (imgEl.getAttribute("alt") || "").trim() : "";
                return !text && !aria && !imgAlt;
            }).length;

            // ── NEW: ARIA Landmarks ────────────────────────────────────────
            const hasMain   = !!(document.querySelector("main")   || document.querySelector("[role='main']"));
            const hasNav    = !!(document.querySelector("nav")    || document.querySelector("[role='navigation']"));
            const hasHeader = !!(document.querySelector("header") || document.querySelector("[role='banner']"));
            const hasFooter = !!(document.querySelector("footer") || document.querySelector("[role='contentinfo']"));

            // ── NEW: Heading Hierarchy — WCAG 1.3.1 / 2.4.6 ──────────────
            const hCounts = {};
            for (let n = 1; n <= 6; n++) {
                hCounts[`h${n}`] = document.querySelectorAll(`h${n}`).length;
            }

            // Detect skipped heading levels (e.g. h1 → h3 without h2)
            const headingSkipDetails = [];
            let lastUsedLevel = 0;
            for (let level = 1; level <= 6; level++) {
                if (hCounts[`h${level}`] > 0) {
                    if (lastUsedLevel > 0 && level - lastUsedLevel > 1) {
                        headingSkipDetails.push(
                            `h${lastUsedLevel} \u2192 h${level} (missing h${lastUsedLevel + 1})`
                        );
                    }
                    lastUsedLevel = level;
                }
            }

            // ── NEW: Skip Navigation Link — WCAG 2.4.1 Level A ───────────
            // A skip nav is typically the first anchor on the page pointing to
            // an in-page anchor (e.g. #main, #content) or with "skip" in its text.
            const firstLinks    = Array.from(document.querySelectorAll("a[href]")).slice(0, 5);
            const hasSkipNav    = firstLinks.some(a => {
                const href = (a.getAttribute("href") || "").toLowerCase();
                const text = (a.innerText || a.textContent || "").toLowerCase();
                return href.startsWith("#") && (
                    href.includes("main") || href.includes("content") ||
                    text.includes("skip") || text.includes("jump")
                );
            });

            return {
                // Original fields — backward compatible
                missingAltCount,
                unlabeledInputsCount,
                missingLang,
                missingTitle,
                emptyButtonsCount,
                emptyLinksCount,
                // Phase 2B: ARIA landmarks
                ariaLandmarks: { hasMain, hasNav, hasHeader, hasFooter },
                // Phase 2B: Heading hierarchy
                headingStructure: {
                    h1Count:            hCounts.h1,
                    h2Count:            hCounts.h2,
                    h3Count:            hCounts.h3,
                    h4Count:            hCounts.h4,
                    h5Count:            hCounts.h5,
                    h6Count:            hCounts.h6,
                    hasHeadingSkip:     headingSkipDetails.length > 0,
                    headingSkipDetails
                },
                // Phase 2B: Skip nav
                skipNavigation: { hasSkipNav }
            };
        });

        // ── Optional: Keyboard Navigation Analysis (Q3) ───────────────────
        let keyboardAnalysis = null;
        if (enableKeyboardNavigation) {
            keyboardAnalysis = await page.evaluate(() => {
                const focusableSelector = [
                    "a[href]",
                    "button:not([disabled])",
                    "input:not([disabled]):not([type='hidden'])",
                    "select:not([disabled])",
                    "textarea:not([disabled])",
                    "[tabindex]:not([tabindex='-1'])"
                ].join(", ");

                const focusableElements  = Array.from(document.querySelectorAll(focusableSelector));
                const interactiveTags    = new Set(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA"]);

                // Interactive elements explicitly removed from tab order
                const inaccessibleElements = Array.from(document.querySelectorAll("[tabindex='-1']"))
                    .filter(el => interactiveTags.has(el.tagName) || el.getAttribute("role") === "button");

                // Elements that may suppress focus indicators via outline:none
                const suppressedFocus = [];
                focusableElements.forEach(el => {
                    try {
                        const style = window.getComputedStyle(el);
                        if (style.outlineStyle === "none" || style.outlineWidth === "0px") {
                            const label =
                                el.tagName +
                                (el.id        ? `#${el.id}` : "") +
                                (el.className ? `.${String(el.className).trim().split(/\s+/)[0]}` : "");
                            suppressedFocus.push(label);
                        }
                    } catch {}
                });

                return {
                    totalFocusableElements:         focusableElements.length,
                    keyboardInaccessibleInteractive: inaccessibleElements.length,
                    suppressedFocusIndicators:       suppressedFocus.length,
                    suppressedFocusExamples:         suppressedFocus.slice(0, 5)
                };
            });
        }

        // ── Accessibility Score Calculation ───────────────────────────────
        // Original deductions (preserved for backward compat)
        let score = 100;
        if (audit.missingTitle)              score -= 20;
        if (audit.missingLang)               score -= 15;
        if (audit.missingAltCount > 0)       score -= Math.min(25, audit.missingAltCount * 5);
        if (audit.unlabeledInputsCount > 0)  score -= Math.min(20, audit.unlabeledInputsCount * 5);
        if (audit.emptyButtonsCount > 0)     score -= Math.min(10, audit.emptyButtonsCount * 3);
        if (audit.emptyLinksCount > 0)       score -= Math.min(10, audit.emptyLinksCount * 2);
        // Phase 2B additions
        if (!audit.ariaLandmarks.hasMain)                      score -= 5;
        if (audit.headingStructure.h1Count === 0)              score -= 5;
        if (audit.headingStructure.h1Count > 1)                score -= 3;
        if (audit.headingStructure.hasHeadingSkip)             score -= 5;
        if (!audit.skipNavigation.hasSkipNav)                  score -= 2;

        const accessibilityScore = Math.max(0, Math.min(100, Math.round(score)));

        // ── WCAG Violation Mapping ─────────────────────────────────────────
        const failingRuleKeys = [];
        const violations      = [];

        /**
         * Records a violation if condition is true.
         * @param {boolean} condition
         * @param {string}  ruleKey
         * @param {number}  count
         */
        const recordViolation = (condition, ruleKey, count = 1) => {
            if (!condition) return;
            failingRuleKeys.push(ruleKey);
            const rule = getRule(ruleKey);
            if (rule) violations.push({ ruleKey, count, ...rule });
        };

        recordViolation(audit.missingAltCount > 0,           "MISSING_ALT",         audit.missingAltCount);
        recordViolation(audit.missingLang,                   "MISSING_LANG",         1);
        recordViolation(audit.missingTitle,                  "MISSING_TITLE",        1);
        recordViolation(audit.unlabeledInputsCount > 0,      "UNLABELED_INPUTS",     audit.unlabeledInputsCount);
        recordViolation(audit.emptyButtonsCount > 0,         "EMPTY_BUTTONS",        audit.emptyButtonsCount);
        recordViolation(audit.emptyLinksCount > 0,           "EMPTY_LINKS",          audit.emptyLinksCount);
        recordViolation(audit.headingStructure.hasHeadingSkip, "HEADING_SKIP",       audit.headingStructure.headingSkipDetails.length);
        recordViolation(!audit.skipNavigation.hasSkipNav,    "MISSING_SKIP_NAV",     1);
        recordViolation(audit.headingStructure.h1Count === 0, "MISSING_H1",          1);
        recordViolation(audit.headingStructure.h1Count > 1,  "MULTIPLE_H1",          audit.headingStructure.h1Count);
        recordViolation(!audit.ariaLandmarks.hasMain,        "MISSING_MAIN_LANDMARK", 1);

        // ── WCAG Conformance Grade ─────────────────────────────────────────
        const { grade: wcagGrade, explanation: wcagGradeExplanation } = computeWcagGrade(failingRuleKeys);

        return {
            url:                  targetUrl,
            status:               httpStatus,
            // Backward compatible — score 0-100
            accessibilityScore,
            // Phase 2B — WCAG grade
            wcagGrade,
            wcagGradeExplanation,
            issues: {
                // Original fields (backward compat)
                missingAltCount: audit.missingAltCount,
                unlabeledInputsCount: audit.unlabeledInputsCount,
                missingLang:          audit.missingLang,
                missingTitle:         audit.missingTitle,
                emptyButtonsCount:    audit.emptyButtonsCount,
                emptyLinksCount:      audit.emptyLinksCount,
                // Phase 2B additions
                ariaLandmarks:        audit.ariaLandmarks,
                headingStructure:     audit.headingStructure,
                skipNavigation:       audit.skipNavigation,
                keyboard:             keyboardAnalysis   // null when disabled
            },
            wcagViolations: violations
        };

    } catch (error) {

        return {
            url:                  targetUrl,
            status:               0,
            accessibilityScore:   0,
            wcagGrade:            "Unknown",
            wcagGradeExplanation: "Page could not be loaded for accessibility analysis.",
            issues: {
                error:                error.message,
                missingAltCount:      0,
                unlabeledInputsCount: 0,
                missingLang:          true,
                missingTitle:         true,
                emptyButtonsCount:    0,
                emptyLinksCount:      0,
                ariaLandmarks:        { hasMain: false, hasNav: false, hasHeader: false, hasFooter: false },
                headingStructure:     { h1Count: 0, h2Count: 0, h3Count: 0, h4Count: 0, h5Count: 0, h6Count: 0, hasHeadingSkip: false, headingSkipDetails: [] },
                skipNavigation:       { hasSkipNav: false },
                keyboard:             null
            },
            wcagViolations: []
        };

    }

}

// ─────────────────────────────────────────────
// WEBSITE-WIDE ACCESSIBILITY AUDIT
// ─────────────────────────────────────────────

/**
 * Analyzes WCAG 2.1 accessibility across all discovered website pages.
 * Reads enableKeyboardNavigation flag from config/config.json automatically.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} pageUrls
 * @returns {Promise<Object>} Complete accessibility report.
 */
async function analyzeWebsiteAccessibility(page, pageUrls) {

    // Read Phase 2B feature flags from config (safe fallback to defaults)
    let enableKeyboardNavigation = false;
    try {
        const config = getConfig();
        const accCfg = config.accessibility || {};
        if (accCfg.enableKeyboardNavigation === true) enableKeyboardNavigation = true;
    } catch { /* config not found — use defaults */ }

    console.log("\n======================================");
    console.log("    STARTING ACCESSIBILITY AUDIT");
    console.log("======================================");
    if (enableKeyboardNavigation) {
        console.log("⌨️  Keyboard Navigation Analysis : ENABLED");
    }
    console.log(`Auditing accessibility for ${pageUrls.length} page(s)...`);

    const results = [];
    let scoreSum  = 0;

    for (let i = 0; i < pageUrls.length; i++) {
        const url = pageUrls[i];
        console.log(`Scanning page ${i + 1}/${pageUrls.length} : ${url}`);
        const res = await analyzePageAccessibility(page, url, { enableKeyboardNavigation });
        results.push(res);
        scoreSum += res.accessibilityScore;
    }

    const averageScore = results.length > 0 ? Math.round(scoreSum / results.length) : 0;

    // Compute the worst WCAG grade across all pages
    let worstGrade = "AA";
    results.forEach(r => {
        if ((GRADE_PRIORITY[r.wcagGrade] || 0) > (GRADE_PRIORITY[worstGrade] || 0)) {
            worstGrade = r.wcagGrade;
        }
    });

    // Aggregate issue summary across all pages
    const summary = {
        totalViolations:         results.reduce((s, r) => s + (r.wcagViolations ? r.wcagViolations.length : 0), 0),
        criticalViolations:      results.reduce((s, r) => s + (r.wcagViolations || []).filter(v => v.impact === "critical").length, 0),
        seriousViolations:       results.reduce((s, r) => s + (r.wcagViolations || []).filter(v => v.impact === "serious").length,  0),
        moderateViolations:      results.reduce((s, r) => s + (r.wcagViolations || []).filter(v => v.impact === "moderate").length, 0),
        pagesWithTitleIssue:     results.filter(r => r.issues.missingTitle).length,
        pagesWithLangIssue:      results.filter(r => r.issues.missingLang).length,
        pagesWithAltIssue:       results.filter(r => r.issues.missingAltCount > 0).length,
        pagesWithInputIssue:     results.filter(r => r.issues.unlabeledInputsCount > 0).length,
        pagesWithHeadingIssue:   results.filter(r =>
            r.issues.headingStructure &&
            (r.issues.headingStructure.h1Count !== 1 || r.issues.headingStructure.hasHeadingSkip)
        ).length,
        pagesWithLandmarkIssue:  results.filter(r =>
            r.issues.ariaLandmarks && !r.issues.ariaLandmarks.hasMain
        ).length
    };

    const report = {
        // Original fields (backward compat)
        websiteUrl:                pageUrls[0] || "",
        totalPagesAudited:         pageUrls.length,
        averageAccessibilityScore: averageScore,
        // Phase 2B additions
        overallWcagGrade:          worstGrade,
        summary,
        pages:                     results
    };

    // Persist to output/accessibility.json
    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(
        path.join(outputDir, "accessibility.json"),
        JSON.stringify(report, null, 2),
        "utf8"
    );

    console.log("\n====================================");
    console.log("   ACCESSIBILITY AUDIT SUMMARY");
    console.log("====================================");
    console.log(`Pages Audited              : ${pageUrls.length}`);
    console.log(`Average Accessibility Score: ${averageScore} / 100`);
    console.log(`Overall WCAG Grade         : ${worstGrade}`);
    console.log(`Total Violations           : ${summary.totalViolations}`);
    console.log(`  Critical                 : ${summary.criticalViolations}`);
    console.log(`  Serious                  : ${summary.seriousViolations}`);
    console.log(`  Moderate                 : ${summary.moderateViolations}`);
    console.log(`Pages w/ Heading Issues    : ${summary.pagesWithHeadingIssue}`);
    console.log(`Pages w/ Landmark Issues   : ${summary.pagesWithLandmarkIssue}`);
    console.log("Saved report to: output/accessibility.json");
    console.log("====================================\n");

    return report;

}

// ─────────────────────────────────────────────
// MODULE EXPORTS
// ─────────────────────────────────────────────

module.exports = {
    analyzePageAccessibility,
    analyzeWebsiteAccessibility
};
