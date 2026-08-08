/**
 * ----------------------------------------
 * Safe Interaction Engine
 * ----------------------------------------
 * Single Responsibility: Performs read-only, non-destructive safe interaction
 * validation on UI components without submitting forms or mutating data.
 *
 * Verifies 9 interaction capabilities:
 * 1. Button enabled/disabled & focus state
 * 2. Input editable/read-only state
 * 3. Dropdown open capability & option integrity
 * 4. Modal visibility & close trigger presence
 * 5. Tab switching & panel association capability
 * 6. Accordion expand/collapse state integrity
 * 7. Pagination navigation availability
 * 8. Search field readiness
 * 9. Form validation trigger (HTML5 constraint validation without submission)
 */

"use strict";

/**
 * In-browser evaluation function for safe interaction checks.
 * Runs inside page.evaluate() without mutating DOM or submitting forms.
 *
 * @param {Object} config - Module configuration options
 * @returns {Object} Safe interaction validation results
 */
function evaluateSafeInteractionsInBrowser(config) {
    const isVisible = (el) => {
        const style = window.getComputedStyle(el);
        return style && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
    };

    // 1. Button enabled/disabled state
    const buttonState = (() => {
        const btns = Array.from(document.querySelectorAll("button, input[type='button'], input[type='submit'], [role='button']"));
        let enabled = 0, disabled = 0, focusable = 0;
        btns.forEach(b => {
            const isDisabled = b.disabled || b.getAttribute("aria-disabled") === "true";
            if (isDisabled) disabled++; else enabled++;
            if (!isDisabled && b.tabIndex !== -1) focusable++;
        });
        return { total: btns.length, enabled, disabled, focusable };
    })();

    // 2. Input editable/read-only state
    const inputState = (() => {
        const inputs = Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), textarea"));
        let editable = 0, readOnly = 0, disabled = 0;
        inputs.forEach(i => {
            if (i.disabled || i.getAttribute("aria-disabled") === "true") disabled++;
            else if (i.readOnly || i.getAttribute("aria-readonly") === "true") readOnly++;
            else editable++;
        });
        return { total: inputs.length, editable, readOnly, disabled };
    })();

    // 3. Dropdown open capability
    const dropdownCapability = (() => {
        const selects = Array.from(document.querySelectorAll("select, [role='combobox'], [role='listbox']"));
        let expandable = 0, hasOptions = 0;
        selects.forEach(s => {
            const tag = s.tagName.toLowerCase();
            const count = tag === "select" ? s.options.length : s.querySelectorAll("[role='option']").length;
            if (count > 0) hasOptions++;
            if (!s.disabled && (tag === "select" || s.hasAttribute("aria-expanded") || s.hasAttribute("aria-haspopup"))) expandable++;
        });
        return { total: selects.length, expandable, hasOptions };
    })();

    // 4. Modal visibility & close triggers
    const modalVisibility = (() => {
        const modals = Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true'], .modal, dialog"));
        let hiddenByDefault = 0, hasCloseTrigger = 0;
        modals.forEach(m => {
            if (!isVisible(m) || m.getAttribute("aria-hidden") === "true" || !m.open) hiddenByDefault++;
            const closeBtn = m.querySelector("[data-dismiss], .close, [aria-label*='close' i], button[class*='close' i]");
            if (closeBtn) hasCloseTrigger++;
        });
        return { total: modals.length, hiddenByDefault, hasCloseTrigger };
    })();

    // 5. Tab switching capability
    const tabSwitching = (() => {
        const tabs = Array.from(document.querySelectorAll("[role='tab']"));
        let activeTabs = 0, tabPanelsFound = 0;
        tabs.forEach(t => {
            if (t.getAttribute("aria-selected") === "true") activeTabs++;
            const targetId = t.getAttribute("aria-controls");
            if (targetId && document.getElementById(targetId)) tabPanelsFound++;
        });
        return { totalTabs: tabs.length, activeTabs, tabPanelsFound };
    })();

    // 6. Accordion expand/collapse capability
    const accordionCapability = (() => {
        const accordions = Array.from(document.querySelectorAll("details, [role='region'], .accordion, [aria-expanded]"));
        let expanded = 0, collapsed = 0;
        accordions.forEach(a => {
            const isExpanded = a.open || a.getAttribute("aria-expanded") === "true";
            if (isExpanded) expanded++; else collapsed++;
        });
        return { totalAccordions: accordions.length, expanded, collapsed };
    })();

    // 7. Pagination navigation availability
    const paginationAvailability = (() => {
        const nav = document.querySelector(".pagination, [aria-label*='pagination' i], nav[aria-label*='page' i]");
        if (!nav) return { hasPagination: false, prevEnabled: false, nextEnabled: false };
        const prev = nav.querySelector("a[rel='prev'], .prev, [aria-label*='prev' i]");
        const next = nav.querySelector("a[rel='next'], .next, [aria-label*='next' i]");
        return {
            hasPagination: true,
            prevEnabled: Boolean(prev && !prev.classList.contains("disabled") && prev.getAttribute("aria-disabled") !== "true"),
            nextEnabled: Boolean(next && !next.classList.contains("disabled") && next.getAttribute("aria-disabled") !== "true")
        };
    })();

    // 8. Search field readiness
    const searchReadiness = (() => {
        const searchInput = document.querySelector("input[type='search'], input[name*='search' i], input[id*='search' i], [role='search'] input");
        if (!searchInput) return { hasSearch: false, isReady: false, placeholder: null };
        return {
            hasSearch: true,
            isReady: !searchInput.disabled && !searchInput.readOnly && isVisible(searchInput),
            placeholder: searchInput.getAttribute("placeholder") || null
        };
    })();

    // 9. Form validation trigger (HTML5 constraint validation - NO SUBMISSION)
    const formValidationTrigger = (() => {
        const requiredInputs = Array.from(document.querySelectorAll("input[required], select[required], textarea[required]"));
        let validationChecked = 0, validInputs = 0, invalidInputs = 0;
        requiredInputs.forEach(i => {
            if (typeof i.checkValidity === "function") {
                validationChecked++;
                if (i.checkValidity()) validInputs++; else invalidInputs++;
            }
        });
        return {
            totalRequiredInputs: requiredInputs.length,
            validationChecked,
            validInputs,
            invalidInputs,
            nativeValidationSupported: requiredInputs.length > 0 ? validationChecked === requiredInputs.length : true
        };
    })();

    return {
        buttonState,
        inputState,
        dropdownCapability,
        modalVisibility,
        tabSwitching,
        accordionCapability,
        paginationAvailability,
        searchReadiness,
        formValidationTrigger
    };
}

/**
 * Evaluates safe non-destructive interactions on a Playwright page.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object} config - Module config
 * @returns {Promise<Object>} Safe interaction metrics
 */
async function evaluateSafeInteractions(page, config) {
    try {
        return await page.evaluate(evaluateSafeInteractionsInBrowser, config);
    } catch {
        return {
            buttonState: { total: 0, enabled: 0, disabled: 0, focusable: 0 },
            inputState: { total: 0, editable: 0, readOnly: 0, disabled: 0 },
            dropdownCapability: { total: 0, expandable: 0, hasOptions: 0 },
            modalVisibility: { total: 0, hiddenByDefault: 0, hasCloseTrigger: 0 },
            tabSwitching: { totalTabs: 0, activeTabs: 0, tabPanelsFound: 0 },
            accordionCapability: { totalAccordions: 0, expanded: 0, collapsed: 0 },
            paginationAvailability: { hasPagination: false, prevEnabled: false, nextEnabled: false },
            searchReadiness: { hasSearch: false, isReady: false, placeholder: null },
            formValidationTrigger: { totalRequiredInputs: 0, validationChecked: 0, validInputs: 0, invalidInputs: 0, nativeValidationSupported: true }
        };
    }
}

module.exports = {
    evaluateSafeInteractionsInBrowser,
    evaluateSafeInteractions
};
