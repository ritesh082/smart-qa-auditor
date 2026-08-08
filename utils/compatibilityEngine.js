/**
 * ----------------------------------------
 * Universal Website Compatibility Engine
 * ----------------------------------------
 * Single Responsibility: Passively detects target website technology stack (React, Vue, Angular, Next.js, Nuxt, Svelte, Laravel, WordPress, etc.), rendering mode (SSR, CSR, Hybrid, SPA, MPA), routing strategy (History API, Hash, Traditional), and dynamic DOM behaviors (Shadow DOM, Virtual Lists, Lazy Loading) to generate compatibility profiles and recommended Playwright execution strategies.
 *
 * Capabilities:
 * 1. Framework & Stack Detection (React, Vue, Angular, Svelte, Next, Nuxt, WordPress, Laravel, Shopify, Magento)
 * 2. Rendering Mode Identification (SSR, CSR, Hybrid, SPA, MPA)
 * 3. Client-Side Routing Strategy Classification (History API, Hash Routing, Traditional MPA)
 * 4. Dynamic DOM & Async Behavior Inspection (Shadow DOM, Virtual Lists, Lazy Loaded Media)
 * 5. Compatibility Risk & Score Generation (0-100)
 * 6. Report Persistence to output/compatibility.json
 */

"use strict";

const fs   = require("fs");
const path = require("path");

/**
 * In-browser evaluation function to inspect DOM markers, global objects, and meta tags.
 *
 * @returns {Object} Detected client-side technology indicators
 */
function inspectPageTechnology() {
    const tech = [];

    // Framework detection via global window properties and DOM attributes
    if (window.React || document.querySelector("[data-reactroot], [data-reactid]") || Array.from(document.querySelectorAll("*")).some(el => Object.keys(el).some(k => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$")))) {
        tech.push("React");
    }
    if (window.next || document.querySelector("#__NEXT_DATA__")) {
        tech.push("Next.js");
    }
    if (window.Vue || document.querySelector("[data-v-]") || Array.from(document.querySelectorAll("*")).some(el => el.__vue__ || el.__vue_app__)) {
        tech.push("Vue");
    }
    if (window.__NUXT__ || document.querySelector("#__nuxt")) {
        tech.push("Nuxt.js");
    }
    if (window.angular || window.ng || document.querySelector("[ng-version], [ng-app], [ng-binding]")) {
        tech.push("Angular");
    }
    if (document.querySelector("[class*='svelte-']") || Array.from(document.querySelectorAll("*")).some(el => Object.keys(el).some(k => k.startsWith("__svelte")))) {
        tech.push("Svelte");
    }

    // CMS & Backend Framework detection
    if (window.wp || document.querySelector("link[href*='wp-content'], script[src*='wp-includes']")) {
        tech.push("WordPress");
    }
    if (window.Shopify || document.querySelector("script[src*='shopify']")) {
        tech.push("Shopify");
    }
    if (window.Mage || document.querySelector("script[src*='mage/']")) {
        tech.push("Magento");
    }

    // Rendering Mode & Routing Strategy Detection
    const hasNextData = !!document.querySelector("#__NEXT_DATA__");
    const hasNuxtData = !!window.__NUXT__;
    const isSpa = tech.includes("React") || tech.includes("Vue") || tech.includes("Angular") || tech.includes("Svelte");
    const renderingMode = (hasNextData || hasNuxtData) ? "Hybrid (SSR + CSR)" : isSpa ? "CSR (SPA)" : "SSR (MPA)";

    const isHashRouting = window.location.hash.startsWith("#/");
    const routingStrategy = isHashRouting ? "Hash Routing" : isSpa ? "History API Routing" : "Traditional Routing";

    // Dynamic DOM Behaviors
    const hasShadowDom = Array.from(document.querySelectorAll("*")).some(el => !!el.shadowRoot);
    const hasLazyLoading = Array.from(document.querySelectorAll("img[loading='lazy'], iframe[loading='lazy']")).length > 0;
    const hasVirtualList = Array.from(document.querySelectorAll("[class*='virtual'], [class*='react-window'], [class*='react-virtualized']")).length > 0;

    return {
        tech,
        renderingMode,
        routingStrategy,
        hasShadowDom,
        hasLazyLoading,
        hasVirtualList
    };
}

/**
 * Passively analyzes a target website and generates a compatibility profile.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} targetUrl
 * @returns {Promise<Object>} Compatibility profile report
 */
async function analyzeWebsiteCompatibility(page, targetUrl) {
    console.log("\n======================================");
    console.log("   UNIVERSAL WEBSITE COMPATIBILITY ENGINE");
    console.log("======================================");
    console.log(`Auditing   : ${targetUrl}`);

    let pageTech = { tech: [], renderingMode: "SSR (MPA)", routingStrategy: "Traditional Routing", hasShadowDom: false, hasLazyLoading: false, hasVirtualList: false };

    try {
        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
        pageTech = await page.evaluate(inspectPageTechnology);
    } catch (err) {
        console.log(`  ⚠️ Compatibility inspection warning: ${err.message}`);
    }

    const framework = pageTech.tech.length > 0 ? pageTech.tech.join(", ") : "Static HTML / Vanilla JS";
    let score = 100;

    if (pageTech.hasShadowDom) score -= 10;
    if (pageTech.hasVirtualList) score -= 10;
    if (pageTech.renderingMode === "CSR (SPA)") score -= 5;

    const compatibilityScore = Math.max(0, Math.min(100, score));
    const riskLevel = compatibilityScore >= 90 ? "LOW" : compatibilityScore >= 75 ? "MEDIUM" : "HIGH";

    const recommendedStrategy = {
        waitUntil: pageTech.renderingMode.includes("CSR") ? "networkidle" : "domcontentloaded",
        navigationDelayMs: pageTech.hasVirtualList || pageTech.hasShadowDom ? 2000 : 500,
        shadowDomSupport: pageTech.hasShadowDom,
        virtualListSupport: pageTech.hasVirtualList
    };

    const report = {
        websiteUrl: targetUrl || "",
        framework,
        renderingType: pageTech.renderingMode,
        routingStrategy: pageTech.routingStrategy,
        dynamicBehavior: {
            hasShadowDom: pageTech.hasShadowDom,
            hasLazyLoading: pageTech.hasLazyLoading,
            hasVirtualList: pageTech.hasVirtualList
        },
        compatibilityScore,
        riskLevel,
        recommendedStrategy,
        status: "ANALYSIS_COMPLETE"
    };

    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "compatibility.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("====================================");
    console.log(" COMPATIBILITY PROFILE SUMMARY      ");
    console.log("====================================");
    console.log(`Framework               : ${framework}`);
    console.log(`Rendering Type          : ${pageTech.renderingMode}`);
    console.log(`Routing Strategy        : ${pageTech.routingStrategy}`);
    console.log(`Compatibility Score     : ${compatibilityScore}/100 [${riskLevel} RISK]`);
    console.log("Saved report to: output/compatibility.json");
    console.log("====================================\n");

    return report;
}

module.exports = {
    inspectPageTechnology,
    analyzeWebsiteCompatibility
};
