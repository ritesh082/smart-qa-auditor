/**
 * ----------------------------------------
 * Functional Testing Analyzer Core Engine
 * ----------------------------------------
 * Evaluates interactive UI components across prioritized website pages:
 * 1. Forms & Input Fields
 * 2. Buttons & Action Trigger Controls
 * 3. Navigation & Anchor Links
 * 4. Dropdowns & Select Menus
 * 5. Modal Dialogs & Overlay Containers
 * 6. Tab Navigation Controls
 * 7. Accordions & Expandable Regions
 * 8. Search Input Controls
 * 9. Pagination Elements
 * 10. Data Tables & Data Grids
 * 11. File Upload Controls
 * 12. File Download Links
 * 13. Validation Directive Attributes
 * 14. Empty State UI Components
 * 15. Authentication / Logout Indicators
 *
 * Consumes Discovery output, prioritizes target pages using maxPagesPerRun,
 * inspects interactive components non-destructively, and produces output/functionalTesting.json.
 */

"use strict";

const { getModuleConfig }          = require("./configReader");
const descriptor                 = require("./registry/modules/functionalTestingModule");
const { evaluateSafeInteractions } = require("./safeInteractionEngine");
const { executeSafeInteractions }  = require("./safeInteractionExecutor");

/**
 * Prioritizes discovered pages based on URL patterns and tier rankings.
 * Tier 1: Home page
 * Tier 2: Authentication pages (login, signin, account, register, signup)
 * Tier 3: Core App pages (dashboard, admin, form, search, table, profile, settings)
 * Tier 4: Other discovered pages
 *
 * @param {string[]} pages - Discovered URL list
 * @param {number} maxPages - Maximum pages to select
 * @returns {string[]} Prioritized and capped page URL array
 */
function prioritizePages(pages, maxPages = 50) {
    if (!Array.isArray(pages) || pages.length === 0) return [];
    if (pages.length <= maxPages) return pages;

    const tier1 = [];
    const tier2 = [];
    const tier3 = [];
    const tier4 = [];

    const authRegex = /(login|signin|auth|account|register|signup)/i;
    const coreRegex = /(dashboard|admin|form|contact|checkout|cart|search|table|data|profile|settings)/i;

    for (const urlStr of pages) {
        try {
            const parsed   = new URL(urlStr);
            const pathname = parsed.pathname.toLowerCase();

            if (pathname === "/" || pathname === "/index.html" || pathname === "/index.php" || pathname === "") {
                tier1.push(urlStr);
            } else if (authRegex.test(pathname)) {
                tier2.push(urlStr);
            } else if (coreRegex.test(pathname)) {
                tier3.push(urlStr);
            } else {
                tier4.push(urlStr);
            }
        } catch {
            tier4.push(urlStr);
        }
    }

    const ordered = [...tier1, ...tier2, ...tier3, ...tier4];
    return ordered.slice(0, maxPages);
}

/**
 * In-browser evaluation function passed to page.evaluate().
 * Inspects all active interactive element categories without modifying state.
 *
 * @param {Object} config - Module configuration options
 * @returns {Object} { counts, elements }
 */
function inspectPageFunctionalElements(config) {
    const maxElem = config.maxElementsPerPage || 20;
    const elements = [];
    const counts = {
        forms: 0,
        buttons: 0,
        navigation: 0,
        dropdowns: 0,
        modals: 0,
        tabs: 0,
        accordions: 0,
        searchInputs: 0,
        paginationControls: 0,
        tables: 0,
        fileUploads: 0,
        fileDownloads: 0,
        validationInputs: 0,
        emptyStates: 0,
        logoutControls: 0
    };

    const getLabel = (el) => {
        const ariaLabel = el.getAttribute("aria-label");
        if (ariaLabel) return ariaLabel.trim();
        const placeholder = el.getAttribute("placeholder");
        if (placeholder) return placeholder.trim();
        const val = el.value || el.getAttribute("value");
        if (val && typeof val === "string") return val.trim();
        const text = el.innerText || el.textContent;
        if (text) return text.trim().slice(0, 50);
        return "";
    };

    const isVisible = (el) => {
        const style = window.getComputedStyle(el);
        return style && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
    };

    // 1. Forms
    if (config.testForms) {
        const allForms = document.querySelectorAll("form");
        counts.forms   = allForms.length;
        Array.from(allForms).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "form",
                tag: "form",
                id: el.id || null,
                action: el.getAttribute("action") || null,
                method: (el.getAttribute("method") || "get").toUpperCase(),
                inputCount: el.querySelectorAll("input, select, textarea").length,
                visible: isVisible(el)
            });
        });
    }

    // 2. Buttons
    if (config.testButtons) {
        const selector = "button, input[type='button'], input[type='submit'], input[type='reset'], [role='button']";
        const allBtns  = document.querySelectorAll(selector);
        counts.buttons = allBtns.length;
        Array.from(allBtns).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "button",
                tag: el.tagName.toLowerCase(),
                type: el.getAttribute("type") || null,
                label: getLabel(el),
                disabled: el.disabled || el.getAttribute("aria-disabled") === "true",
                visible: isVisible(el)
            });
        });
    }

    // 3. Navigation Links
    if (config.testNavigation) {
        const selector    = "a[href], [role='link']";
        const allNav      = document.querySelectorAll(selector);
        counts.navigation = allNav.length;
        Array.from(allNav).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "navigation",
                tag: el.tagName.toLowerCase(),
                href: el.getAttribute("href") || null,
                label: getLabel(el),
                visible: isVisible(el)
            });
        });
    }

    // 4. Dropdowns
    if (config.testDropdowns) {
        const selector   = "select, [role='combobox'], [role='listbox']";
        const allDrops   = document.querySelectorAll(selector);
        counts.dropdowns = allDrops.length;
        Array.from(allDrops).slice(0, maxElem).forEach(el => {
            const optionsCount = el.tagName.toLowerCase() === "select"
                ? el.options.length
                : el.querySelectorAll("[role='option']").length;
            elements.push({
                category: "dropdown",
                tag: el.tagName.toLowerCase(),
                id: el.id || null,
                optionsCount,
                visible: isVisible(el)
            });
        });
    }

    // 5. Modals
    if (config.testModals) {
        const selector = "[role='dialog'], [aria-modal='true'], .modal, #modal, dialog";
        const allModals = document.querySelectorAll(selector);
        counts.modals  = allModals.length;
        Array.from(allModals).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "modal",
                tag: el.tagName.toLowerCase(),
                id: el.id || null,
                className: el.className || null,
                visible: isVisible(el)
            });
        });
    }

    // 6. Tabs
    if (config.testTabs) {
        const selector = "[role='tab'], [role='tablist']";
        const allTabs  = document.querySelectorAll(selector);
        counts.tabs    = allTabs.length;
        Array.from(allTabs).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "tab",
                tag: el.tagName.toLowerCase(),
                label: getLabel(el),
                selected: el.getAttribute("aria-selected") === "true",
                visible: isVisible(el)
            });
        });
    }

    // 7. Accordions
    if (config.testAccordions) {
        const selector   = "details, summary, [role='region'], .accordion, [aria-expanded]";
        const allAcc     = document.querySelectorAll(selector);
        counts.accordions = allAcc.length;
        Array.from(allAcc).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "accordion",
                tag: el.tagName.toLowerCase(),
                expanded: el.open || el.getAttribute("aria-expanded") === "true",
                label: getLabel(el),
                visible: isVisible(el)
            });
        });
    }

    // 8. Search
    if (config.testSearch) {
        const selector     = "input[type='search'], input[name*='search' i], input[id*='search' i], input[placeholder*='search' i], [role='search']";
        const allSearch    = document.querySelectorAll(selector);
        counts.searchInputs = allSearch.length;
        Array.from(allSearch).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "search",
                tag: el.tagName.toLowerCase(),
                placeholder: el.getAttribute("placeholder") || null,
                visible: isVisible(el)
            });
        });
    }

    // 9. Pagination
    if (config.testPagination) {
        const selector     = ".pagination, [aria-label*='pagination' i], [class*='pagination' i], nav[aria-label*='page' i]";
        const allPag       = document.querySelectorAll(selector);
        counts.paginationControls = allPag.length;
        Array.from(allPag).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "pagination",
                tag: el.tagName.toLowerCase(),
                className: el.className || null,
                visible: isVisible(el)
            });
        });
    }

    // 10. Tables
    if (config.testTables) {
        const selector   = "table, [role='table'], [role='grid']";
        const allTables  = document.querySelectorAll(selector);
        counts.tables    = allTables.length;
        Array.from(allTables).slice(0, maxElem).forEach(el => {
            const rows = el.querySelectorAll("tr, [role='row']").length;
            elements.push({
                category: "table",
                tag: el.tagName.toLowerCase(),
                rowCount: rows,
                visible: isVisible(el)
            });
        });
    }

    // 11. File Upload
    if (config.testFileUpload) {
        const allUploads   = document.querySelectorAll("input[type='file']");
        counts.fileUploads = allUploads.length;
        Array.from(allUploads).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "fileUpload",
                accept: el.getAttribute("accept") || null,
                multiple: el.hasAttribute("multiple"),
                visible: isVisible(el)
            });
        });
    }

    // 12. File Download
    if (config.testFileDownload) {
        const selector     = "a[download], a[href$='.pdf' i], a[href$='.zip' i], a[href$='.csv' i], a[href$='.doc' i], a[href$='.xlsx' i]";
        const allDownloads = document.querySelectorAll(selector);
        counts.fileDownloads = allDownloads.length;
        Array.from(allDownloads).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "fileDownload",
                href: el.getAttribute("href") || null,
                download: el.getAttribute("download") || null,
                visible: isVisible(el)
            });
        });
    }

    // 13. Validation
    if (config.testValidation) {
        const selector         = "[required], [pattern], [min], [max], [minlength], [maxlength]";
        const allValidations   = document.querySelectorAll(selector);
        counts.validationInputs = allValidations.length;
        Array.from(allValidations).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "validation",
                tag: el.tagName.toLowerCase(),
                name: el.getAttribute("name") || el.id || null,
                required: el.hasAttribute("required"),
                pattern: el.getAttribute("pattern") || null,
                visible: isVisible(el)
            });
        });
    }

    // 14. Empty States
    if (config.testEmptyStates) {
        const selector     = ".empty-state, [class*='empty' i], [id*='empty' i]";
        const allEmpties   = document.querySelectorAll(selector);
        counts.emptyStates = allEmpties.length;
        Array.from(allEmpties).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "emptyState",
                tag: el.tagName.toLowerCase(),
                text: getLabel(el),
                visible: isVisible(el)
            });
        });
    }

    // 15. Logout Controls
    if (config.testLogoutDetect) {
        const selector        = "a[href*='logout' i], button[id*='logout' i], [class*='logout' i], a[href*='signout' i]";
        const allLogouts      = document.querySelectorAll(selector);
        counts.logoutControls = allLogouts.length;
        Array.from(allLogouts).slice(0, maxElem).forEach(el => {
            elements.push({
                category: "logout",
                tag: el.tagName.toLowerCase(),
                label: getLabel(el),
                visible: isVisible(el)
            });
        });
    }

    return { counts, elements };
}

/**
 * Analyzes functional testing interactive elements for a single page.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} targetUrl
 * @param {Object} config - Module configuration options
 * @returns {Promise<Object>} Page analysis result
 */
async function analyzePageFunctionalTesting(page, targetUrl, config) {
    let httpStatus = 200;

    try {
        const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
        if (response) httpStatus = response.status();

        const evaluation = await page.evaluate(inspectPageFunctionalElements, config);
        const safeInteractions = await evaluateSafeInteractions(page, config);
        const executedInteractions = await executeSafeInteractions(page, config);

        let score = 100;
        const deductions = [];
        const explainability = [];

        // Check 1: Empty forms detection
        if (config.testForms && evaluation.counts.forms > 0) {
            const emptyForms = evaluation.elements.filter(e => e.category === "form" && e.inputCount === 0);
            if (emptyForms.length > 0) {
                score -= 5;
                deductions.push({ check: "Empty Forms", impact: -5, reason: `${emptyForms.length} form(s) found without input fields` });
            }
            explainability.push({
                name: "Form Element Verification",
                rule: "Forms must contain interactive input controls",
                detectedValue: `${evaluation.counts.forms} form(s) detected`,
                status: emptyForms.length === 0 ? "PASS" : "WARNING",
                reason: emptyForms.length === 0 ? "All detected forms contain input fields" : `${emptyForms.length} empty form(s) detected`,
                priority: "MEDIUM"
            });
        }

        // Check 2: Unlabeled Buttons
        if (config.testButtons && evaluation.counts.buttons > 0) {
            const unlabeledBtns = evaluation.elements.filter(e => e.category === "button" && !e.label);
            if (unlabeledBtns.length > 0) {
                score -= 5;
                deductions.push({ check: "Unlabeled Buttons", impact: -5, reason: `${unlabeledBtns.length} button(s) lack accessible text/label` });
            }
            explainability.push({
                name: "Button Label Integrity",
                rule: "Buttons must provide accessible labels or text",
                detectedValue: `${evaluation.counts.buttons} button(s) detected`,
                status: unlabeledBtns.length === 0 ? "PASS" : "WARNING",
                reason: unlabeledBtns.length === 0 ? "All buttons have accessible labels" : `${unlabeledBtns.length} button(s) lack labels`,
                priority: "HIGH"
            });
        }

        // Check 3: Functional Interactive Coverage
        const totalElementsOnPage = Object.values(evaluation.counts).reduce((a, b) => a + b, 0);
        explainability.push({
            name: "Interactive Component Coverage",
            rule: "Page should present interactive controls for user workflows",
            detectedValue: `${totalElementsOnPage} interactive element(s)`,
            status: totalElementsOnPage > 0 ? "PASS" : "WARNING",
            reason: totalElementsOnPage > 0 ? `Detected ${totalElementsOnPage} interactive control(s)` : "No interactive components detected on page",
            priority: "LOW"
        });

        // Check 4: Safe Interaction Execution Verification (Milestone 4)
        explainability.push({
            name: "Safe Interaction Execution Engine",
            rule: "Execute non-destructive interactions (click, type, toggle, hover, scroll) without submitting business data",
            detectedValue: `${executedInteractions.successful}/${executedInteractions.totalAttempted} safe interaction(s) executed`,
            status: executedInteractions.failed === 0 ? "PASS" : "WARNING",
            reason: executedInteractions.failed === 0 ? "All safe non-destructive interactions executed successfully" : `${executedInteractions.failed} safe interaction(s) encountered non-fatal errors`,
            priority: "HIGH"
        });

        const functionalScore = Math.max(0, Math.min(100, Math.round(score)));

        return {
            url: targetUrl,
            status: httpStatus,
            functionalScore,
            totalInteractiveElements: totalElementsOnPage,
            counts: evaluation.counts,
            safeInteractions,
            executedInteractions,
            elements: evaluation.elements,
            explainability,
            deductions
        };

    } catch (err) {
        return {
            url: targetUrl,
            status: 0,
            functionalScore: 0,
            totalInteractiveElements: 0,
            counts: {},
            elements: [],
            explainability: [{
                name: "Page Load Execution",
                rule: "Page must be accessible over HTTP/HTTPS",
                detectedValue: "Failed",
                status: "FAIL",
                reason: err.message,
                priority: "CRITICAL"
            }],
            deductions: [{ check: "Page Load", impact: -100, reason: err.message }],
            error: err.message
        };
    }
}

/**
 * Executes Functional Testing across an array of discovered page URLs.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} pageUrls - Discovered page URL list
 * @returns {Promise<Object>} Complete Functional Testing report object
 */
async function analyzeWebsiteFunctionalTesting(page, pageUrls) {
    const config = getModuleConfig("functionalTesting", descriptor.defaults);
    const prioritizedPages = prioritizePages(pageUrls, config.maxPagesPerRun || 50);

    console.log("\n======================================");
    console.log("    STARTING FUNCTIONAL TESTING AUDIT");
    console.log("======================================");
    console.log(`Discovered : ${pageUrls.length} page(s)`);
    console.log(`Prioritized: ${prioritizedPages.length} page(s) (maxPagesPerRun: ${config.maxPagesPerRun || 50})`);

    const results = [];
    let scoreSum = 0;
    let totalInteractiveSum = 0;
    const summaryCounts = {
        forms: 0, buttons: 0, navigation: 0, dropdowns: 0, modals: 0,
        tabs: 0, accordions: 0, searchInputs: 0, paginationControls: 0,
        tables: 0, fileUploads: 0, fileDownloads: 0, validationInputs: 0,
        emptyStates: 0, logoutControls: 0
    };

    for (let i = 0; i < prioritizedPages.length; i++) {
        const url = prioritizedPages[i];
        console.log(`Auditing page ${i + 1}/${prioritizedPages.length} : ${url}`);
        const res = await analyzePageFunctionalTesting(page, url, config);
        results.push(res);
        scoreSum += res.functionalScore;
        totalInteractiveSum += res.totalInteractiveElements;

        if (res.counts) {
            Object.keys(summaryCounts).forEach(k => {
                summaryCounts[k] += res.counts[k] || 0;
            });
        }
    }

    const averageFunctionalScore = results.length > 0 ? Math.round(scoreSum / results.length) : 0;

    const report = {
        websiteUrl: pageUrls[0] || "",
        totalPagesDiscovered: pageUrls.length,
        totalPagesAudited: prioritizedPages.length,
        averageFunctionalScore,
        totalInteractiveElements: totalInteractiveSum,
        summaryCounts,
        pages: results
    };

    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "functionalTesting.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("\n====================================");
    console.log("   FUNCTIONAL TESTING SUMMARY       ");
    console.log("====================================");
    console.log(`Pages Audited            : ${prioritizedPages.length}`);
    console.log(`Total Interactive Controls: ${totalInteractiveSum}`);
    console.log(`Average Functional Score : ${averageFunctionalScore} / 100`);
    console.log("Saved report to: output/functionalTesting.json");
    console.log("====================================\n");

    return report;
}

module.exports = {
    prioritizePages,
    analyzePageFunctionalTesting,
    analyzeWebsiteFunctionalTesting
};
