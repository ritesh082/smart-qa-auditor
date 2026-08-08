/**
 * ----------------------------------------
 * API Validation & Security Analyzer Engine
 * ----------------------------------------
 * Single Responsibility: Evaluates API HTTP status codes, latency, payload structure,
 * header security, CORS policies, information disclosures, and authentication/authorization
 * indicators to calculate API Health Score (0-100) and security findings.
 */

"use strict";

/**
 * Validates a single API endpoint response and security headers.
 *
 * @param {Object} endpoint - Discovered API endpoint object
 * @param {Object} config - Module configuration options
 * @returns {Object} Validated endpoint result with security findings and score
 */
function analyzeApiEndpoint(endpoint, config) {
    const { method, url, path, status, responseTimeMs, sizeBytes, headers, contentType } = endpoint;

    let score = 100;
    const deductions = [];
    const findings = [];

    // --- Milestone 3: API Validation Engine ---

    // 1. HTTP Status Validation & Error Detection
    const statusCode = status || 200;
    const is2xx = statusCode >= 200 && statusCode < 300;
    const is3xx = statusCode >= 300 && statusCode < 400;
    const is4xx = statusCode >= 400 && statusCode < 500;
    const is5xx = statusCode >= 500;

    if (is5xx) {
        score -= 40;
        deductions.push({ check: "HTTP Status Code", impact: -40, reason: `Server Error HTTP ${statusCode}` });
        findings.push({
            check: "API Server Error",
            riskLevel: "CRITICAL",
            reason: `Endpoint returned HTTP ${statusCode} server failure`,
            recommendation: "Investigate server logs and fix unhandled backend exceptions."
        });
    } else if (is4xx) {
        score -= 20;
        deductions.push({ check: "HTTP Status Code", impact: -20, reason: `Client Error HTTP ${statusCode}` });
        findings.push({
            check: "API Client Error",
            riskLevel: "MEDIUM",
            reason: `Endpoint returned HTTP ${statusCode}`,
            recommendation: "Verify request parameters, headers, and access control."
        });
    }

    // 2. Response Time Measurement & Latency Benchmark
    const latency = responseTimeMs || 0;
    if (latency > 3000) {
        score -= 15;
        deductions.push({ check: "Response Time", impact: -15, reason: `High API latency (${latency}ms > 3000ms)` });
    } else if (latency > 1000) {
        score -= 5;
        deductions.push({ check: "Response Time", impact: -5, reason: `Moderate API latency (${latency}ms > 1000ms)` });
    }

    // 3. Content-Type & JSON Structure Validation
    const cType = (contentType || (headers && headers["content-type"]) || "").toLowerCase();
    const isJson = cType.includes("application/json") || cType.includes("+json");

    if (config.testJsonStructure && !isJson && is2xx) {
        score -= 5;
        deductions.push({ check: "Content-Type", impact: -5, reason: `Non-JSON response content-type: ${cType || "missing"}` });
    }

    // --- Milestone 4: API Security Analyzer ---

    const hdrs = headers || {};
    const getHdr = (k) => {
        const found = Object.keys(hdrs).find(h => h.toLowerCase() === k.toLowerCase());
        return found ? hdrs[found] : null;
    };

    // 4. Missing Security Headers
    const xcto = getHdr("x-content-type-options");
    if (!xcto && config.testHeaders) {
        score -= 5;
        findings.push({
            check: "Missing X-Content-Type-Options Header",
            riskLevel: "LOW",
            reason: "X-Content-Type-Options header missing on API response",
            recommendation: "Set X-Content-Type-Options: nosniff header on API responses."
        });
    }

    // 5. CORS Analysis
    const corsOrigin = getHdr("access-control-allow-origin");
    const corsCreds = getHdr("access-control-allow-credentials");

    if (corsOrigin === "*" && corsCreds === "true" && config.testHeaders) {
        score -= 25;
        findings.push({
            check: "Insecure CORS Policy",
            riskLevel: "HIGH",
            reason: "Access-Control-Allow-Origin wildcard '*' combined with credentials 'true'",
            recommendation: "Specify explicit trusted origins instead of wildcard '*' when credentials are enabled."
        });
    } else if (corsOrigin === "*" && config.testHeaders) {
        findings.push({
            check: "Permissive CORS Wildcard",
            riskLevel: "LOW",
            reason: "Access-Control-Allow-Origin set to wildcard '*'",
            recommendation: "Restrict CORS origin to trusted domains."
        });
    }

    // 6. Cache-Control Validation
    const cacheControl = getHdr("cache-control");
    if (!cacheControl && isJson && config.testHeaders) {
        findings.push({
            check: "Missing Cache-Control Header",
            riskLevel: "LOW",
            reason: "API JSON response lacks explicit Cache-Control directives",
            recommendation: "Set Cache-Control: no-store, no-cache for sensitive API responses."
        });
    }

    // 7. Server Header Information Disclosure
    const serverHdr = getHdr("server") || getHdr("x-powered-by");
    if (serverHdr && config.testHeaders) {
        findings.push({
            check: "Server Technology Disclosure",
            riskLevel: "LOW",
            reason: `Header exposes backend technology details (${serverHdr.slice(0, 30)})`,
            recommendation: "Remove Server and X-Powered-By response headers."
        });
    }

    // 8. HTTPS Enforcement & Mixed Content
    const urlStr = url || path || "";
    const isEncrypted = urlStr.startsWith("https://");
    if (!isEncrypted && urlStr.startsWith("http://")) {
        score -= 20;
        findings.push({
            check: "Insecure Plain HTTP API Endpoint",
            riskLevel: "CRITICAL",
            reason: "API endpoint transmitted over unencrypted HTTP",
            recommendation: "Enforce HTTPS encryption on all API endpoints."
        });
    }

    // 9. Auth & Cookie Security Detection
    const setCookie = getHdr("set-cookie");
    if (setCookie) {
        const cStr = String(setCookie).toLowerCase();
        if (!cStr.includes("secure") || !cStr.includes("httponly")) {
            score -= 10;
            findings.push({
                check: "Insecure API Session Cookie",
                riskLevel: "MEDIUM",
                reason: "Set-Cookie header missing Secure or HttpOnly flag",
                recommendation: "Set Secure, HttpOnly, and SameSite flags on API cookies."
            });
        }
    }

    const healthScore = Math.max(0, Math.min(100, Math.round(score)));

    return {
        method: method || "GET",
        url: urlStr,
        path: path || urlStr,
        status: statusCode,
        statusGroup: is2xx ? "2xx" : (is3xx ? "3xx" : (is4xx ? "4xx" : "5xx")),
        responseTimeMs: latency,
        sizeBytes: sizeBytes || 0,
        contentType: cType,
        isJson,
        isHttps: isEncrypted,
        healthScore,
        deductions,
        findings
    };
}

/**
 * Runs full validation and security analysis over an array of discovered API endpoints.
 *
 * @param {Array<Object>} endpoints - Discovered endpoints
 * @param {Object} config - API module config
 * @returns {Object} Aggregated analysis summary and findings
 */
function analyzeApiEndpoints(endpoints, config) {
    const results = [];
    let scoreSum = 0;
    let totalLatency = 0;
    let validLatencyCount = 0;

    const statusDistribution = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
    const allFindings = [];

    endpoints.forEach(ep => {
        const res = analyzeApiEndpoint(ep, config);
        results.push(res);
        scoreSum += res.healthScore;

        if (statusDistribution[res.statusGroup] !== undefined) {
            statusDistribution[res.statusGroup]++;
        }

        if (res.responseTimeMs > 0) {
            totalLatency += res.responseTimeMs;
            validLatencyCount++;
        }

        if (res.findings) {
            allFindings.push(...res.findings);
        }
    });

    const averageApiScore = results.length > 0 ? Math.round(scoreSum / results.length) : 100;
    const avgResponseTimeMs = validLatencyCount > 0 ? Math.round(totalLatency / validLatencyCount) : 0;

    const recommendations = [...new Set(allFindings.map(f => f.recommendation))].filter(Boolean);

    return {
        averageApiScore,
        statusDistribution,
        responseTimeStats: {
            avgMs: avgResponseTimeMs
        },
        endpoints: results,
        securityFindings: allFindings,
        recommendations
    };
}

module.exports = {
    analyzeApiEndpoint,
    analyzeApiEndpoints
};
