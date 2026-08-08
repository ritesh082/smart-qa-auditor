/**
 * ----------------------------------------
 * URL Prompt Helper
 * ----------------------------------------
 * Single Responsibility: Prompts for and validates a website URL.
 *
 * Extracted from audit.js into its own SRP module so it can be
 * reused by any future CLI entry point (GUI bridge, REST API, etc.).
 *
 * Public API:
 *   askWebsiteUrl(rl) → Promise<string>
 */

"use strict";

/**
 * Interactively asks the user for a website URL and validates it.
 * Re-prompts on invalid input until a valid URL is supplied.
 *
 * @param {import('readline').Interface} rl - Active readline interface.
 * @returns {Promise<string>} Validated, trimmed URL string.
 */
function askWebsiteUrl(rl) {
    return new Promise((resolve) => {
        function ask() {
            rl.question("\nEnter Website URL:\n> ", (input) => {
                const url = (input || "").trim();

                if (!url) {
                    console.log("\n❌ URL cannot be empty.");
                    console.log("   Example: https://example.com\n");
                    return ask();
                }

                if (!url.startsWith("http://") && !url.startsWith("https://")) {
                    console.log("\n❌ Invalid URL — must start with http:// or https://");
                    console.log("   Example: https://example.com\n");
                    return ask();
                }

                // Basic structure check: must have a host part
                try {
                    const parsed = new URL(url);
                    if (!parsed.hostname) throw new Error("No hostname");
                } catch {
                    console.log("\n❌ URL appears malformed. Please enter a valid website address.\n");
                    return ask();
                }

                resolve(url);
            });
        }
        ask();
    });
}

module.exports = { askWebsiteUrl };
