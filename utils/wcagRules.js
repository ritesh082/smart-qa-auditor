/**
 * ----------------------------------------
 * WCAG 2.1 Rule Catalog
 * ----------------------------------------
 * Defines the set of WCAG criteria checked by the Accessibility Auditor.
 *
 * Single Responsibility:
 * - Provide authoritative WCAG rule metadata (criterion, level, impact, description, fix)
 * - Compute WCAG conformance grade from a list of failing rule keys
 *
 * No DOM analysis. No page navigation. No file I/O.
 * Pure reference data and grade computation.
 */

/**
 * WCAG 2.1 rule definitions.
 * Each entry maps an internal rule key to its WCAG criterion metadata.
 *
 * impact levels: "critical" | "serious" | "moderate" | "minor"
 * level:         "A" | "AA" | "AAA"
 */
const WCAG_RULES = {

    // ── Level A ───────────────────────────────────────────────────────────

    MISSING_ALT: {
        criterion:   "1.1.1",
        name:        "Non-text Content",
        level:       "A",
        impact:      "critical",
        description: "Images must have alternative text so screen readers can convey their purpose to users who cannot see them.",
        suggestion:  "Add descriptive `alt` attributes to all <img> elements. Use alt=\"\" (empty string) for purely decorative images."
    },

    MISSING_LANG: {
        criterion:   "3.1.1",
        name:        "Language of Page",
        level:       "A",
        impact:      "serious",
        description: "The language of the page must be declared so assistive technology reads content in the correct language.",
        suggestion:  "Add a `lang` attribute to the <html> element (e.g. <html lang=\"en\">)."
    },

    MISSING_TITLE: {
        criterion:   "2.4.2",
        name:        "Page Titled",
        level:       "A",
        impact:      "serious",
        description: "Pages must have descriptive titles to help all users, especially screen reader users, understand the page purpose.",
        suggestion:  "Add a meaningful <title> element inside <head> that describes the page content."
    },

    UNLABELED_INPUTS: {
        criterion:   "1.3.1",
        name:        "Info and Relationships",
        level:       "A",
        impact:      "critical",
        description: "Form controls must be programmatically associated with descriptive labels so screen readers can announce the field purpose.",
        suggestion:  "Use <label for=\"id\"> elements, aria-label, or aria-labelledby attributes on all inputs, selects, and textareas."
    },

    EMPTY_BUTTONS: {
        criterion:   "4.1.2",
        name:        "Name, Role, Value",
        level:       "A",
        impact:      "serious",
        description: "Interactive controls must have accessible names that screen readers can announce to users.",
        suggestion:  "Add visible text content or aria-label to all button elements."
    },

    EMPTY_LINKS: {
        criterion:   "4.1.2",
        name:        "Name, Role, Value",
        level:       "A",
        impact:      "serious",
        description: "Links must have accessible names that describe their destination or purpose.",
        suggestion:  "Add text content, aria-label, or an img with alt text inside empty <a> tags."
    },

    HEADING_SKIP: {
        criterion:   "1.3.1",
        name:        "Info and Relationships",
        level:       "A",
        impact:      "moderate",
        description: "Heading levels must not be skipped (e.g. h1 → h3 without h2) as this breaks semantic document structure for screen readers.",
        suggestion:  "Ensure heading levels increment sequentially without skipping levels. Use CSS for visual styling, not heading level changes."
    },

    MISSING_SKIP_NAV: {
        criterion:   "2.4.1",
        name:        "Bypass Blocks",
        level:       "A",
        impact:      "moderate",
        description: "A mechanism must exist to skip repeated navigation blocks so keyboard users can reach main content efficiently.",
        suggestion:  "Add a 'Skip to main content' link as the first focusable element on the page, pointing to the main content anchor."
    },

    // ── Level AA ──────────────────────────────────────────────────────────

    MISSING_H1: {
        criterion:   "2.4.6",
        name:        "Headings and Labels",
        level:       "AA",
        impact:      "serious",
        description: "Pages should have at least one <h1> to identify the primary topic for screen reader users.",
        suggestion:  "Add a single descriptive <h1> element that describes the page's main topic."
    },

    MULTIPLE_H1: {
        criterion:   "2.4.6",
        name:        "Headings and Labels",
        level:       "AA",
        impact:      "moderate",
        description: "Pages should have exactly one <h1> to clearly identify the main content area.",
        suggestion:  "Use only one <h1> per page. Use <h2>–<h6> for subsection headings."
    },

    MISSING_MAIN_LANDMARK: {
        criterion:   "1.3.1",
        name:        "Info and Relationships",
        level:       "AA",
        impact:      "moderate",
        description: "Pages should use a <main> element or role=\"main\" to programmatically identify the primary content area for screen reader navigation.",
        suggestion:  "Wrap primary page content in a <main> element. Use a single <main> per page."
    }

};

/**
 * Returns the WCAG rule definition for a given rule key.
 *
 * @param {string} ruleKey - Key from WCAG_RULES (e.g. "MISSING_ALT").
 * @returns {Object|null}
 */
function getRule(ruleKey) {
    return WCAG_RULES[ruleKey] || null;
}

/**
 * Computes the WCAG 2.1 conformance grade from a list of failing rule keys.
 *
 * Grade logic:
 *   "Fails A"  → one or more Level A violations present
 *   "A"        → all Level A criteria pass, but one or more Level AA violations present
 *   "AA"       → all Level A and Level AA criteria tested here pass
 *
 * Note: WCAG Level AAA conformance is not assessed in this automated audit.
 *
 * @param {string[]} failingRuleKeys - Array of WCAG_RULES keys that failed.
 * @returns {{ grade: string, explanation: string }}
 */
function computeWcagGrade(failingRuleKeys) {

    const levelAFails  = failingRuleKeys.filter(k => WCAG_RULES[k] && WCAG_RULES[k].level === "A");
    const levelAAFails = failingRuleKeys.filter(k => WCAG_RULES[k] && WCAG_RULES[k].level === "AA");

    if (levelAFails.length > 0) {
        return {
            grade:       "Fails A",
            explanation: `${levelAFails.length} Level A violation(s) detected. Addressing these is the minimum requirement for WCAG conformance.`
        };
    }

    if (levelAAFails.length > 0) {
        return {
            grade:       "A",
            explanation: `All Level A criteria pass. ${levelAAFails.length} Level AA violation(s) require attention for full WCAG 2.1 AA conformance.`
        };
    }

    return {
        grade:       "AA",
        explanation: "All tested Level A and Level AA criteria pass. Consider a manual expert audit for complete WCAG 2.1 AA conformance verification."
    };
}

module.exports = {
    WCAG_RULES,
    getRule,
    computeWcagGrade
};
