/**
 * ----------------------------------------
 * Crawl Error Classifier
 * ----------------------------------------
 * Classifies raw Playwright navigation errors into structured
 * enterprise crawl error objects for discovery reporting.
 *
 * Error Types Handled:
 * - Navigation Timeout   → retryable: true
 * - SSL Error            → retryable: false
 * - DNS Error            → retryable: false
 * - Connection Refused   → retryable: true
 * - Redirect Loop        → retryable: false
 * - Invalid URL          → retryable: false
 * - Navigation Failed    → retryable: true
 * - Unknown Error        → retryable: true
 */

/**
 * Classifies a raw Playwright error into a structured crawl error object.
 *
 * @param {string} url        - The URL that failed to load.
 * @param {Error|string} error - The raw error from Playwright.
 * @param {string} [stage]    - Crawl stage where the error occurred.
 * @returns {Object} Structured crawl error object.
 */
function classifyCrawlError(url, error, stage = "BFS Crawl") {

    const message = (error && error.message) ? error.message : String(error || "Unknown error");
    const timestamp = new Date().toISOString();

    let reason = "Unknown Error";
    let retryable = true;
    let recoverySuggestion = "Retry the crawl or check server availability.";

    // Navigation Timeout — most common in slow/heavy pages
    if (/timeout/i.test(message)) {
        reason = "Navigation Timeout";
        retryable = true;
        recoverySuggestion = "Increase page timeout or check if the server is responding slowly.";
    }

    // SSL / Certificate Errors
    else if (/ERR_CERT|SSL|certificate/i.test(message)) {
        reason = "SSL Error";
        retryable = false;
        recoverySuggestion = "Verify the SSL/TLS certificate is valid and not expired.";
    }

    // DNS Resolution Failures
    else if (/ERR_NAME_NOT_RESOLVED|dns/i.test(message)) {
        reason = "DNS Error";
        retryable = false;
        recoverySuggestion = "Check that the domain is registered and DNS records are correct.";
    }

    // Connection Refused (server is up but port is blocked)
    else if (/ERR_CONNECTION_REFUSED/i.test(message)) {
        reason = "Connection Refused";
        retryable = true;
        recoverySuggestion = "Verify the server is running and the port is accessible.";
    }

    // Redirect Loop — too many redirects in chain
    else if (/ERR_TOO_MANY_REDIRECTS/i.test(message)) {
        reason = "Redirect Loop";
        retryable = false;
        recoverySuggestion = "Audit redirect rules on the server to eliminate circular redirects.";
    }

    // Malformed or Invalid URL
    else if (/ERR_INVALID_URL|Invalid URL/i.test(message)) {
        reason = "Invalid URL";
        retryable = false;
        recoverySuggestion = "Remove or correct the malformed URL from the page source.";
    }

    // Generic navigation failures (ERR_ABORTED, net:: errors, etc.)
    else if (/net::ERR_|navigation failed|ERR_ABORTED|ERR_EMPTY_RESPONSE/i.test(message)) {
        reason = "Navigation Failed";
        retryable = true;
        recoverySuggestion = "Check network connectivity and server response for this URL.";
    }

    return {
        url,
        reason,
        stage,
        timestamp,
        retryable,
        status: 0,
        recoverySuggestion,
        rawMessage: message.slice(0, 300)
    };

}

module.exports = {
    classifyCrawlError
};
