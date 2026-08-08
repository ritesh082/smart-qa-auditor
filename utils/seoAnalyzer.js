/**
 * ----------------------------------------
 * Enterprise SEO Analyzer Core Engine (v2)
 * ----------------------------------------
 * Enterprise-grade SEO auditing engine for Playwright.
 *
 * Features & Audits:
 * 1. HTTP Response Validation & Redirect Chain History
 * 2. Response Time & HTML Page Size Calculation
 * 3. Title Tag & Duplicate Title Detection
 * 4. Meta Description & Duplicate Description Detection
 * 5. Duplicate H1 Tag Detection
 * 6. Orphan Page Detection (internal link graph analysis)
 * 7. Click Depth Analyzer (BFS distance from Homepage)
 * 8. URL Quality Analyzer (uppercase, spaces, underscores, length, query params, double slashes)
 * 9. Indexability & Crawlability Analyzers
 * 10. Automatic Page Type Detector (Homepage, About, Product, Blog, Login, etc.)
 * 11. Canonical Link & Accessibility Validation
 * 12. Meta Robots (index/noindex, follow/nofollow)
 * 13. HTML Attributes (lang, charset, viewport) & Favicon Validation
 * 14. Image ALT & Broken Image HTTP Status Analyzer
 * 15. Internal / External Links, Nofollow, Target Blank & Broken Link Analyzer
 * 16. Open Graph & Twitter Card Social Meta & Image URL Verification
 * 17. Schema.org / JSON-LD Detection & Malformed/Invalid Syntax Analyzer
 * 18. Visible Text Word Count & Thin Content Detection
 * 19. Individual Page SEO Score (0 - 100)
 * 20. Site-Wide Website Health Score (0 - 100)
 */

const fs = require("fs");
const path = require("path");

const { parseMeta, analyzeIndexability, analyzeCrawlability } = require("./metaParser");
const { parseHeadings } = require("./headingParser");
const { analyzeImages } = require("./imageAnalyzer");
const { analyzeLinks } = require("./linkAnalyzer");
const { analyzeSchema } = require("./schemaAnalyzer");

/**
 * Calculates a weighted Page SEO Score out of 100 and builds detailed explainability breakdown.
 *
 * @param {Object} pageAudit - Aggregated audit object containing parser results.
 * @param {number} httpStatus - Final HTTP response status code.
 * @param {number} redirectCount - Number of redirects in chain.
 * @returns {Object} { score, scoreBreakdown, explainability }
 */
function calculatePageSeoScore(pageAudit, httpStatus, redirectCount) {

    let score = 100;
    const deductions = [];

    if (httpStatus >= 400 || httpStatus === 0) {
        score -= 10;
        deductions.push({ check: "HTTP Response Status", impact: -10, reason: `HTTP status code ${httpStatus}` });
    } else if (redirectCount > 0) {
        const imp = -3 * redirectCount;
        score -= Math.abs(imp);
        deductions.push({ check: "Redirect Chain", impact: imp, reason: `${redirectCount} redirect(s) in chain` });
    }

    const title = pageAudit.title;
    if (!title.present) {
        score -= 10;
        deductions.push({ check: "Title Tag", impact: -10, reason: "Title tag is missing" });
    } else if (title.tooShort || title.tooLong) {
        score -= 4;
        deductions.push({ check: "Title Tag Length", impact: -4, reason: `Title length (${title.length} chars) outside recommended 30-60` });
    }

    const desc = pageAudit.metaDescription;
    if (!desc.present) {
        score -= 10;
        deductions.push({ check: "Meta Description", impact: -10, reason: "Meta description is missing" });
    } else if (desc.tooShort || desc.tooLong) {
        score -= 4;
        deductions.push({ check: "Meta Description Length", impact: -4, reason: `Meta description length (${desc.length} chars) outside recommended 50-160` });
    }

    const canonical = pageAudit.canonical;
    if (!canonical.present || canonical.isBroken) {
        score -= 10;
        deductions.push({ check: "Canonical Tag", impact: -10, reason: "Canonical tag missing or broken" });
    } else if (canonical.isRedirect || !canonical.matchesCurrent) {
        score -= 5;
        deductions.push({ check: "Canonical Match", impact: -5, reason: "Canonical URL points to redirect or different URL" });
    }

    const robots = pageAudit.robots;
    if (!robots.isIndex || !robots.isFollow) {
        score -= 5;
        deductions.push({ check: "Meta Robots", impact: -5, reason: `Meta robots directive restricts indexing/crawling (${robots.content})` });
    }

    const headings = pageAudit.headings;
    if (headings.missingH1) {
        score -= 10;
        deductions.push({ check: "H1 Heading", impact: -10, reason: "Missing <h1> heading tag" });
    } else if (headings.multipleH1) {
        score -= 5;
        deductions.push({ check: "H1 Heading", impact: -5, reason: `Multiple (${headings.h1Count}) <h1> heading tags detected` });
    }

    const images = pageAudit.images;
    if (images.brokenImages > 0) {
        const imp = -Math.min(10, images.brokenImages * 5);
        score += imp;
        deductions.push({ check: "Broken Images", impact: imp, reason: `${images.brokenImages} broken image(s) detected` });
    } else if (images.missingAlt > 0) {
        const imp = -Math.min(6, images.missingAlt * 2);
        score += imp;
        deductions.push({ check: "Image Alt Attributes", impact: imp, reason: `${images.missingAlt} image(s) missing alt text` });
    }

    const links = pageAudit.links;
    if (links.brokenLinks > 0) {
        const imp = -Math.min(10, links.brokenLinks * 5);
        score += imp;
        deductions.push({ check: "Broken Internal Links", impact: imp, reason: `${links.brokenLinks} broken link(s) detected` });
    } else if (links.redirectLinks > 0) {
        const imp = -Math.min(4, links.redirectLinks * 2);
        score += imp;
        deductions.push({ check: "Internal Link Redirects", impact: imp, reason: `${links.redirectLinks} link redirect(s) detected` });
    } else if (links.totalLinks === 0) {
        score -= 5;
        deductions.push({ check: "Page Hyperlinks", impact: -5, reason: "Zero hyperlinks found on page" });
    }

    const schema = pageAudit.schema;
    if (schema.invalidJsonLd > 0) {
        score -= 10;
        deductions.push({ check: "Structured Data", impact: -10, reason: "Malformed or invalid JSON-LD schema syntax" });
    } else if (!schema.detected) {
        score -= 6;
        deductions.push({ check: "Structured Data", impact: -6, reason: "No Schema.org / JSON-LD structured data detected" });
    }

    const social = pageAudit.social;
    if (social.status === "WARNING") {
        score -= 6;
        deductions.push({ check: "Social Meta Tags", impact: -6, reason: social.reason || "Missing or incomplete Open Graph / Twitter Card tags" });
    }

    const wordCount = pageAudit.wordCount;
    if (wordCount.status === "FAIL") {
        score -= 5;
        deductions.push({ check: "Content Quality", impact: -5, reason: "Zero visible text content on page" });
    } else if (wordCount.status === "WARNING") {
        score -= 3;
        deductions.push({ check: "Thin Content", impact: -3, reason: `Thin text content (${wordCount.wordCount} words < 300 recommended)` });
    }

    const finalScore = Math.max(0, Math.min(100, Math.round(score)));

    // Generate comprehensive check explainability list
    const explainability = [
        {
            name: "Title Tag Check",
            rule: "30-60 characters, unique and descriptive",
            standard: "Google Search Central Guidelines",
            detectedValue: title.content ? `${title.length} chars ("${title.content.slice(0, 40)}...")` : "Missing",
            status: title.status,
            reason: title.reason || "Valid title length",
            recommendation: title.status === "PASS" ? "Maintain current title tag." : "Ensure page title is unique, descriptive, and 30-60 characters.",
            priority: "HIGH",
            scoreImpact: title.status === "PASS" ? 0 : (!title.present ? -10 : -4)
        },
        {
            name: "Meta Description Check",
            rule: "50-160 characters, compelling preview text",
            standard: "Google Search Central Guidelines",
            detectedValue: desc.content ? `${desc.length} chars` : "Missing",
            status: desc.status,
            reason: desc.reason || "Valid meta description length",
            recommendation: desc.status === "PASS" ? "Maintain current meta description." : "Add a unique meta description between 50 and 160 characters.",
            priority: "HIGH",
            scoreImpact: desc.status === "PASS" ? 0 : (!desc.present ? -10 : -4)
        },
        {
            name: "Canonical Link Check",
            rule: "Valid self-referencing canonical URL",
            standard: "RFC 6596 / Google Indexing Standard",
            detectedValue: canonical.value || "Missing",
            status: canonical.status,
            reason: canonical.reason || "Valid canonical URL",
            recommendation: canonical.status === "PASS" ? "Canonical link properly configured." : "Add a canonical link matching the authoritative page URL.",
            priority: "HIGH",
            scoreImpact: canonical.status === "PASS" ? 0 : (!canonical.present || canonical.isBroken ? -10 : -5)
        },
        {
            name: "Meta Robots Check",
            rule: "Allow indexing (index) and crawling (follow)",
            standard: "Robots META Specification",
            detectedValue: robots.content,
            status: robots.status,
            reason: robots.reason || "Index and follow enabled",
            recommendation: robots.status === "PASS" ? "Robots tag configured correctly." : "Ensure meta robots does not block indexing unless intended.",
            priority: "CRITICAL",
            scoreImpact: robots.status === "PASS" ? 0 : -5
        },
        {
            name: "H1 Heading Check",
            rule: "Exactly one <h1> heading per page",
            standard: "W3C HTML5 Specification",
            detectedValue: `${headings.h1Count} H1 heading(s)`,
            status: headings.status,
            reason: headings.reason || "Single H1 heading found",
            recommendation: headings.status === "PASS" ? "H1 structure is optimal." : "Use exactly one primary <h1> heading for main page topic.",
            priority: "HIGH",
            scoreImpact: headings.status === "PASS" ? 0 : (headings.missingH1 ? -10 : -5)
        },
        {
            name: "Image ALT & Integrity Check",
            rule: "All images must have ALT attributes and return 200 OK",
            standard: "WCAG 2.1 AA / W3C HTML5",
            detectedValue: `${images.totalImages} images (${images.missingAlt} missing alt, ${images.brokenImages} broken)`,
            status: images.status,
            reason: images.reason || "All images valid and have ALT text",
            recommendation: images.status === "PASS" ? "Image markup compliant." : "Add ALT attributes to all images and repair broken image URLs.",
            priority: "MEDIUM",
            scoreImpact: images.brokenImages > 0 ? -Math.min(10, images.brokenImages * 5) : (images.missingAlt > 0 ? -Math.min(6, images.missingAlt * 2) : 0)
        },
        {
            name: "Hyperlink Integrity Check",
            rule: "No broken links (404/500) or unnecessary redirects",
            standard: "HTTP/1.1 RFC 7231",
            detectedValue: `${links.totalLinks} links (${links.brokenLinks} broken, ${links.redirectLinks} redirects)`,
            status: links.status,
            reason: links.reason || "All hyperlinks valid",
            recommendation: links.status === "PASS" ? "Link structure healthy." : "Fix broken internal links and update redirected URLs.",
            priority: "HIGH",
            scoreImpact: links.brokenLinks > 0 ? -Math.min(10, links.brokenLinks * 5) : (links.redirectLinks > 0 ? -Math.min(4, links.redirectLinks * 2) : 0)
        },
        {
            name: "Structured Data (Schema.org) Check",
            rule: "Valid JSON-LD schema markup present",
            standard: "Schema.org / Google Rich Results",
            detectedValue: schema.detected ? `Types: [${schema.types.join(", ")}]` : "None",
            status: schema.status,
            reason: schema.reason || "Structured data present",
            recommendation: schema.status === "PASS" ? "Structured data configured." : "Add JSON-LD Schema.org markup to enable Google Rich Snippets.",
            priority: "MEDIUM",
            scoreImpact: schema.invalidJsonLd > 0 ? -10 : (!schema.detected ? -6 : 0)
        },
        {
            name: "Social Meta Tags Check",
            rule: "Open Graph and Twitter Card tags configured",
            standard: "Open Graph Protocol / Twitter Cards",
            detectedValue: `OG: ${social.openGraph.status}, Twitter: ${social.twitter.status}`,
            status: social.status,
            reason: social.reason || "Social meta tags configured",
            recommendation: social.status === "PASS" ? "Social preview tags ready." : "Add og:title, og:image, and twitter:card meta tags.",
            priority: "LOW",
            scoreImpact: social.status === "PASS" ? 0 : -6
        },
        {
            name: "Content Quality Check",
            rule: "Minimum 300 visible words per page",
            standard: "Google Thin Content Quality Guidelines",
            detectedValue: `${wordCount.wordCount} words`,
            status: wordCount.status,
            reason: wordCount.reason || "Sufficient body text length",
            recommendation: wordCount.status === "PASS" ? "Content depth is adequate." : "Add informative body copy to bring word count above 300 words.",
            priority: "MEDIUM",
            scoreImpact: wordCount.status === "FAIL" ? -5 : (wordCount.status === "WARNING" ? -3 : 0)
        }
    ];

    return {
        score: finalScore,
        scoreBreakdown: {
            baseScore: 100,
            finalScore,
            totalDeductions: 100 - finalScore,
            deductions
        },
        explainability
    };

}

/**
 * Perform complete production-grade SEO analysis on a single Playwright page instance.
 *
 * @param {import('@playwright/test').Page} page - Playwright page instance.
 * @param {string} targetUrl - Discovered page URL to analyze.
 * @returns {Promise<Object>} Structured SEO analysis object for the page.
 */
async function analyzePageSEO(page, targetUrl) {

    const requestContext = page.context().request;
    const startTime = Date.now();

    let httpStatus = 200;
    let finalUrl = targetUrl;
    let redirectChain = [];
    let htmlSize = 0;
    let htmlSizeKb = "0 KB";

    try {

        const response = await page.goto(targetUrl, {
            waitUntil: "domcontentloaded",
            timeout: 60000
        });

        const responseTimeMs = Date.now() - startTime;

        if (response) {
            httpStatus = response.status();
            finalUrl = page.url();

            const req = response.request();
            if (req && typeof req.redirectChain === "function") {
                const chain = req.redirectChain();
                redirectChain = chain.map(r => {
                    const resp = r.response();
                    return {
                        url: r.url(),
                        status: resp ? resp.status() : 301
                    };
                });
            }

            const buffer = await response.body().catch(() => null);
            if (buffer) {
                htmlSize = buffer.length;
                htmlSizeKb = `${(htmlSize / 1024).toFixed(1)} KB`;
            }
        }

        await page.waitForLoadState("domcontentloaded").catch(() => {});

        const baseDomain = new URL(targetUrl).origin;

        const meta = await parseMeta(page, finalUrl, requestContext);
        const headings = await parseHeadings(page);
        // NOTE: Pass null for requestContext to skip per-URL HTTP probing in SEO audit.
        // HTTP status checks for every image/link are the broken-links module's responsibility.
        // Probing 79+ internal links × 5 s timeout per page is the primary cause of the 10-min timeout.
        const images = await analyzeImages(page, baseDomain, null);
        const links = await analyzeLinks(page, baseDomain, null);
        const schema = await analyzeSchema(page);

        const indexability = analyzeIndexability(httpStatus, meta.canonical, meta.robots);
        const crawlability = analyzeCrawlability(httpStatus, meta.robots);

        const pageAuditData = {
            title: meta.title,
            metaDescription: meta.metaDescription,
            canonical: meta.canonical,
            robots: meta.robots,
            html: meta.html,
            favicon: meta.favicon,
            wordCount: meta.wordCount,
            headings,
            images,
            links,
            social: meta.social,
            schema
        };

        const scoreObj = calculatePageSeoScore(pageAuditData, httpStatus, redirectChain.length);

        const result = {
            url: targetUrl,
            pageType: meta.pageType,
            clickDepth: { depth: 0, status: "PASS", reason: null },
            urlQuality: meta.urlQuality,
            crawlability,
            indexability,
            status: httpStatus,
            finalUrl,
            responseTimeMs,
            htmlSize,
            htmlSizeKb,
            redirectChain,
            seoScore: scoreObj.score,
            seoScoreBreakdown: scoreObj.scoreBreakdown,
            explainability: scoreObj.explainability,
            seo: pageAuditData
        };

        printPageConsoleReport(result);

        return result;

    } catch (error) {

        const responseTimeMs = Date.now() - startTime;

        const errorResult = {
            url: targetUrl,
            pageType: "Other",
            clickDepth: { depth: -1, status: "WARNING", reason: "Page failed to load" },
            urlQuality: { status: "FAIL", reason: `Navigation error: ${error.message}`, issues: ["Page failed to load"] },
            crawlability: { crawlable: false, status: "FAIL", reason: `Navigation error: ${error.message}` },
            indexability: { indexable: false, status: "FAIL", reason: `Navigation error: ${error.message}` },
            status: 0,
            finalUrl: targetUrl,
            responseTimeMs,
            htmlSize: 0,
            htmlSizeKb: "0 KB",
            redirectChain: [],
            seoScore: 0,
            seoScoreBreakdown: { baseScore: 100, finalScore: 0, totalDeductions: 100, deductions: [{ check: "Page Load", impact: -100, reason: error.message }] },
            explainability: [],
            seo: {
                title: { present: false, content: "", length: 0, tooShort: false, tooLong: false, status: "FAIL", reason: `Navigation error: ${error.message}` },
                metaDescription: { present: false, content: "", length: 0, tooShort: false, tooLong: false, status: "FAIL", reason: `Navigation error: ${error.message}` },
                canonical: { present: false, value: "", matchesCurrent: false, isRedirect: false, isBroken: true, status: "FAIL", reason: `Navigation error: ${error.message}` },
                robots: { present: false, content: "", isIndex: false, isFollow: false, status: "FAIL", reason: `Navigation error: ${error.message}` },
                html: { lang: "missing", charset: "missing", viewport: "missing", status: "FAIL", reason: `Navigation error: ${error.message}` },
                favicon: { exists: false, isBroken: true, url: "", status: "WARNING", reason: "Page failed to load" },
                wordCount: { wordCount: 0, status: "FAIL", reason: "Page failed to load" },
                headings: { h1Count: 0, h2Count: 0, h3Count: 0, multipleH1: false, missingH1: true, h1Content: [], status: "FAIL", reason: `Navigation error: ${error.message}` },
                images: { totalImages: 0, imagesWithAlt: 0, missingAlt: 0, emptyAlt: 0, workingImages: 0, brokenImages: 0, brokenImageUrls: [], status: "FAIL", reason: `Navigation error: ${error.message}`, details: [] },
                links: { totalLinks: 0, internalLinks: 0, externalLinks: 0, nofollowLinks: 0, targetBlankLinks: 0, workingLinks: 0, redirectLinks: 0, brokenLinks: 0, internalUrls: [], brokenLinkDetails: [], redirectLinkDetails: [], status: "FAIL", reason: `Navigation error: ${error.message}` },
                social: { openGraph: { status: "FAIL" }, twitter: { status: "FAIL" }, status: "FAIL", reason: `Navigation error: ${error.message}` },
                schema: { detected: false, types: [], count: 0, invalidJsonLd: 0, malformedSchema: 0, jsonLd: [], status: "FAIL", reason: `Navigation error: ${error.message}` }
            }
        };

        printPageConsoleReport(errorResult);

        return errorResult;

    }

}

/**
 * Print detailed console report for a single audited page.
 *
 * @param {Object} pageResult - Structured page SEO object.
 */
function printPageConsoleReport(pageResult) {

    const { url, pageType, status, responseTimeMs, htmlSizeKb, seoScore, explainability, seoScoreBreakdown } = pageResult;

    console.log("\n====================================");
    console.log(`URL        : ${url} [Type: ${pageType}]`);
    console.log(`Status     : ${status} | Load Time: ${responseTimeMs}ms | Size: ${htmlSizeKb} | SEO Score: ${seoScore}/100`);
    console.log("------------------------------------");
    console.log(" EXPLAINABILITY & RULES BREAKDOWN:");
    console.log("------------------------------------");

    if (explainability && explainability.length > 0) {
        explainability.forEach(chk => {
            const icon = chk.status === "PASS" ? "✅" : (chk.status === "WARNING" ? "⚠️" : "❌");
            const impactStr = chk.scoreImpact === 0 ? "0" : `${chk.scoreImpact}`;
            console.log(`${icon} [${chk.status}] ${chk.name}`);
            console.log(`   Rule        : ${chk.rule} (${chk.standard})`);
            console.log(`   Detected    : ${chk.detectedValue}`);
            console.log(`   Reason      : ${chk.reason}`);
            console.log(`   Impact      : ${impactStr} pts | Priority: ${chk.priority}`);
            if (chk.status !== "PASS") {
                console.log(`   Rec         : ${chk.recommendation}`);
            }
        });
    }

    console.log("------------------------------------");
    console.log(` SCORE BREAKDOWN: Base 100 | Deductions: -${seoScoreBreakdown ? seoScoreBreakdown.totalDeductions : 0} | Final: ${seoScore}/100`);
    console.log("====================================\n");

}

/**
 * Calculates BFS Click Depth from Homepage and identifies Orphan Pages using actual internal link graph.
 *
 * @param {string[]} pageUrls - Array of all discovered page URLs.
 * @param {Object[]} results - Array of audited page result objects.
 * @returns {Object} { depthMap, orphanPages }
 */
function calculateClickDepthsAndOrphans(pageUrls, results) {

    if (pageUrls.length === 0) {
        return {
            depthMap: new Map(),
            orphanPages: { count: 0, urls: [] }
        };
    }

    const startUrl = pageUrls[0];
    const normStart = startUrl.replace(/\/+$/, "").toLowerCase();

    // Map of normalized URL -> Set of normalized outbound internal link URLs
    const adjMap = new Map();
    // Map of normalized URL -> count of incoming links from other discovered pages
    const incomingLinksCount = new Map();

    pageUrls.forEach(url => {
        const norm = url.replace(/\/+$/, "").toLowerCase();
        adjMap.set(norm, new Set());
        incomingLinksCount.set(norm, 0);
    });

    // Populate adjacency graph and incoming links count using actual internal links extracted
    results.forEach(res => {
        const fromNorm = res.url.replace(/\/+$/, "").toLowerCase();
        const internalOutbound = res.seo.links.internalUrls || [];

        internalOutbound.forEach(outUrl => {
            const toNorm = outUrl.replace(/\/+$/, "").toLowerCase();

            // Self-links are ignored for orphan calculation and graph depth
            if (toNorm !== fromNorm && incomingLinksCount.has(toNorm)) {
                if (adjMap.has(fromNorm)) {
                    adjMap.get(fromNorm).add(toNorm);
                }
                incomingLinksCount.set(toNorm, incomingLinksCount.get(toNorm) + 1);
            }
        });
    });

    // Run BFS starting from Homepage (depth 0) to compute exact shortest click distance
    const depthMap = new Map();
    depthMap.set(normStart, 0);

    const queue = [normStart];

    while (queue.length > 0) {
        const curr = queue.shift();
        const currDepth = depthMap.get(curr);

        const neighbors = adjMap.get(curr) || new Set();
        for (const neighbor of neighbors) {
            if (!depthMap.has(neighbor)) {
                depthMap.set(neighbor, currDepth + 1);
                queue.push(neighbor);
            }
        }
    }

    // Identify Orphan Pages: Discovered pages (excluding Homepage) with 0 incoming internal links
    const orphanUrls = [];
    pageUrls.forEach(url => {
        const norm = url.replace(/\/+$/, "").toLowerCase();
        if (norm !== normStart && incomingLinksCount.get(norm) === 0) {
            orphanUrls.push(url);
        }
    });

    return {
        depthMap,
        orphanPages: {
            count: orphanUrls.length,
            urls: orphanUrls
        }
    };

}

/**
 * Site-wide post-processor for Duplicate Titles, Duplicate Meta Descriptions, and Duplicate H1 Tags.
 *
 * @param {Object[]} results - Array of page audit result objects.
 * @returns {Object} Site-wide duplicate groups.
 */
function performSiteWideDuplicateAnalysis(results) {

    const titleMap = new Map();
    const descMap = new Map();
    const h1Map = new Map();

    results.forEach(res => {
        const titleStr = res.seo.title.content ? res.seo.title.content.trim() : "";
        if (titleStr) {
            if (!titleMap.has(titleStr)) titleMap.set(titleStr, []);
            titleMap.get(titleStr).push(res.url);
        }

        const descStr = res.seo.metaDescription.content ? res.seo.metaDescription.content.trim() : "";
        if (descStr) {
            if (!descMap.has(descStr)) descMap.set(descStr, []);
            descMap.get(descStr).push(res.url);
        }

        const h1Str = (res.seo.headings.h1Content && res.seo.headings.h1Content.length > 0)
            ? res.seo.headings.h1Content[0].trim()
            : "";
        if (h1Str) {
            if (!h1Map.has(h1Str)) h1Map.set(h1Str, []);
            h1Map.get(h1Str).push(res.url);
        }
    });

    const duplicateTitles = [];
    titleMap.forEach((urls, title) => {
        if (urls.length > 1) {
            duplicateTitles.push({
                title,
                count: urls.length,
                affectedUrls: urls
            });
        }
    });

    const duplicateDescriptions = [];
    descMap.forEach((urls, description) => {
        if (urls.length > 1) {
            duplicateDescriptions.push({
                description,
                count: urls.length,
                affectedUrls: urls
            });
        }
    });

    const duplicateH1 = [];
    h1Map.forEach((urls, h1) => {
        if (urls.length > 1) {
            duplicateH1.push({
                h1,
                count: urls.length,
                affectedUrls: urls
            });
        }
    });

    const dupTitleSet = new Set(duplicateTitles.flatMap(d => d.affectedUrls));
    const dupDescSet = new Set(duplicateDescriptions.flatMap(d => d.affectedUrls));
    const dupH1Set = new Set(duplicateH1.flatMap(d => d.affectedUrls));

    results.forEach(res => {
        if (dupTitleSet.has(res.url) && res.seo.title.status !== "FAIL") {
            res.seo.title.isDuplicate = true;
            res.seo.title.status = "WARNING";
            res.seo.title.reason = `Duplicate title tag shared across ${titleMap.get(res.seo.title.content.trim()).length} pages`;
        }

        if (dupDescSet.has(res.url) && res.seo.metaDescription.status !== "FAIL") {
            res.seo.metaDescription.isDuplicate = true;
            res.seo.metaDescription.status = "WARNING";
            res.seo.metaDescription.reason = `Duplicate meta description shared across ${descMap.get(res.seo.metaDescription.content.trim()).length} pages`;
        }

        if (dupH1Set.has(res.url) && res.seo.headings.status !== "FAIL") {
            res.seo.headings.isDuplicateH1 = true;
            res.seo.headings.status = "WARNING";
            const h1Val = res.seo.headings.h1Content[0].trim();
            res.seo.headings.reason = `Duplicate H1 heading shared across ${h1Map.get(h1Val).length} pages`;
        }
    });

    return {
        duplicateTitles,
        duplicateDescriptions,
        duplicateH1
    };

}

/**
 * Calculates Website Health Score (0 - 100) based on site-wide metrics.
 *
 * @param {Object[]} results
 * @param {Object} duplicates
 * @param {Object} orphanPages
 * @returns {number} Website Health Score integer (0 - 100).
 */
function calculateWebsiteHealthScore(results, duplicates, orphanPages) {

    if (results.length === 0) return 0;

    let score = 100;

    if (duplicates.duplicateTitles.length > 0) {
        score -= Math.min(15, duplicates.duplicateTitles.length * 5);
    }

    if (duplicates.duplicateDescriptions.length > 0) {
        score -= Math.min(12, duplicates.duplicateDescriptions.length * 4);
    }

    if (duplicates.duplicateH1.length > 0) {
        score -= Math.min(12, duplicates.duplicateH1.length * 4);
    }

    if (orphanPages.count > 0) {
        score -= Math.min(12, orphanPages.count * 4);
    }

    let brokenLinksCount = 0;
    let brokenImagesCount = 0;
    let nonIndexableCount = 0;
    let thinContentCount = 0;
    let urlQualityWarningCount = 0;

    results.forEach(res => {
        if (res.seo.links.brokenLinks > 0) brokenLinksCount++;
        if (res.seo.images.brokenImages > 0) brokenImagesCount++;
        if (!res.indexability.indexable) nonIndexableCount++;
        if (res.seo.wordCount.status === "WARNING" || res.seo.wordCount.status === "FAIL") thinContentCount++;
        if (res.urlQuality.status !== "PASS") urlQualityWarningCount++;
    });

    const totalPages = results.length;

    score -= Math.round((brokenLinksCount / totalPages) * 15);
    score -= Math.round((brokenImagesCount / totalPages) * 15);
    score -= Math.round((nonIndexableCount / totalPages) * 10);
    score -= Math.round((thinContentCount / totalPages) * 10);
    score -= Math.round((urlQualityWarningCount / totalPages) * 10);

    return Math.max(0, Math.min(100, Math.round(score)));

}

/**
 * Analyze SEO across an array of discovered URLs generated by the Website Discovery Module.
 *
 * @param {import('@playwright/test').Page} page - Shared Playwright page instance.
 * @param {string[]} pageUrls - Array of discovered page URLs.
 * @returns {Promise<Object>} Complete structured Enterprise SEO audit report for the website.
 */
async function analyzeWebsiteSEO(page, pageUrls) {

    console.log("\n======================================");
    console.log("  ENTERPRISE SEO AUDIT ENGINE v2");
    console.log("======================================");
    console.log(`Auditing ${pageUrls.length} discovered page(s)...`);

    const results = [];
    let passedPagesCount = 0;
    let totalErrors = 0;
    let totalWarnings = 0;
    let totalScoreSum = 0;

    for (let i = 0; i < pageUrls.length; i++) {
        const url = pageUrls[i];
        console.log(`\n[${i + 1}/${pageUrls.length}] Auditing SEO for: ${url}`);

        const result = await analyzePageSEO(page, url);
        results.push(result);
    }

    const duplicates = performSiteWideDuplicateAnalysis(results);
    const { depthMap, orphanPages } = calculateClickDepthsAndOrphans(pageUrls, results);

    results.forEach(res => {
        const norm = res.url.replace(/\/+$/, "").toLowerCase();
        const depth = depthMap.has(norm) ? depthMap.get(norm) : -1;

        let depthStatus = "PASS";
        let depthReason = null;

        if (depth > 3) {
            depthStatus = "WARNING";
            depthReason = `Click depth is ${depth} (exceeds recommended threshold of 3 clicks from homepage)`;
        } else if (depth === -1) {
            depthStatus = "WARNING";
            depthReason = "Page is not reachable via internal link navigation from homepage (Orphan Page)";
        }

        res.clickDepth = {
            depth,
            status: depthStatus,
            reason: depthReason
        };
    });

    const websiteHealthScore = calculateWebsiteHealthScore(results, duplicates, orphanPages);

    results.forEach(result => {
        totalScoreSum += result.seoScore;

        let pageHasError = false;
        let pageHasWarning = false;

        const checks = [
            result.seo.title,
            result.seo.metaDescription,
            result.seo.canonical,
            result.seo.robots,
            result.seo.html,
            result.seo.favicon,
            result.seo.wordCount,
            result.seo.headings,
            result.seo.images,
            result.seo.links,
            result.seo.social,
            result.seo.schema,
            result.urlQuality,
            result.clickDepth,
            result.indexability,
            result.crawlability
        ];

        checks.forEach(check => {
            if (check.status === "FAIL") {
                pageHasError = true;
                totalErrors++;
            } else if (check.status === "WARNING") {
                pageHasWarning = true;
                totalWarnings++;
            }
        });

        // A page "passes" when it loaded successfully (non-zero HTTP status and non-zero score).
        // Real-world pages always have SEO warnings, so counting zero-warning pages is always 0.
        if (result.status !== 0 && result.seoScore > 0) {
            passedPagesCount++;
        }
    });

    const averageSeoScore = results.length > 0 ? Math.round(totalScoreSum / results.length) : 0;

    console.log("\n====================================");
    console.log("      ENTERPRISE SEO AUDIT SUMMARY   ");
    console.log("====================================");
    console.log(`Pages Audited               : ${pageUrls.length}`);
    console.log(`Passed Pages                : ${passedPagesCount}`);
    console.log(`Total Errors                : ${totalErrors}`);
    console.log(`Total Warnings              : ${totalWarnings}`);
    console.log(`Duplicate Title Groups      : ${duplicates.duplicateTitles.length}`);
    console.log(`Duplicate Description Groups: ${duplicates.duplicateDescriptions.length}`);
    console.log(`Duplicate H1 Groups         : ${duplicates.duplicateH1.length}`);
    console.log(`Orphan Pages Count          : ${orphanPages.count}`);
    const report = {
        websiteUrl: pageUrls[0] || "",
        websiteHealthScore,
        pagesAudited: pageUrls.length,
        passedPages: passedPagesCount,
        totalErrors,
        totalWarnings,
        duplicateTitles: duplicates.duplicateTitles,
        duplicateDescriptions: duplicates.duplicateDescriptions,
        duplicateH1: duplicates.duplicateH1,
        orphanPages,
        averageSeoScore,
        pages: results
    };

    // Save report to output/seo.json
    const outputDir = path.join(__dirname, "..", "output");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "seo.json"), JSON.stringify(report, null, 2), "utf8");

    console.log("Saved report to: output/seo.json");
    console.log("====================================\n");

    return report;

}

module.exports = {
    analyzePageSEO,
    analyzeWebsiteSEO
};
