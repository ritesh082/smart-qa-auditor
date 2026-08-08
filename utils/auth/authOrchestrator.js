/**
 * Auth Orchestrator
 * Purpose:        Performs pre-audit login — fills credentials, validates success,
 *                 pauses for human assistance if login is incomplete.
 * Responsibility: Auth logic only. No browser lifecycle. No file I/O. No process control.
 * Dependencies:   readline, authValidator
 */

"use strict";

const readline           = require("readline");
const AUTH_DEFAULTS      = require("../registry/modules/authModule").defaults;
const { isLoginSuccessful } = require("./authValidator");

// ─────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────

async function fillCredentials(page, auth) {
    if (auth.username && auth.usernameSelector)
        await page.locator(auth.usernameSelector).fill(auth.username, { timeout: 5000 })
            .catch(() => console.log(`  \u26a0\ufe0f  Username field not found: ${auth.usernameSelector}`));
    if (auth.password && auth.passwordSelector)
        await page.locator(auth.passwordSelector).fill(auth.password, { timeout: 5000 })
            .catch(() => console.log(`  \u26a0\ufe0f  Password field not found: ${auth.passwordSelector}`));
}

function waitForEnter() {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question("   Press ENTER when you have successfully logged in... ", () => {
            rl.close();
            resolve();
        });
    });
}

/** @returns {Promise<"retry"|"skip"|"abort">} */
function askRetrySkipAbort() {
    const CHOICES = { "1": "retry", "2": "skip", "3": "abort" };
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        console.log("\n  \u274c Authentication failed. What would you like to do?");
        console.log("     1. Retry authentication");
        console.log("     2. Skip \u2014 continue audit unauthenticated");
        console.log("     3. Abort audit");
        (function ask() {
            rl.question("\n  > ", (input) => {
                const choice = CHOICES[(input || "").trim()];
                if (choice) { rl.close(); return resolve(choice); }
                console.log("  Please enter 1, 2, or 3.");
                ask();
            });
        })();
    });
}

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

/**
 * Performs authentication on the provided Playwright page.
 * The caller (platform orchestrator) owns the browser and page lifecycle.
 *
 * Flow: navigate → fill credentials → submit → validate
 *       Validation fails → human-assist pause → re-validate
 *       Still fails → Retry (loop) / Skip / Abort (returned as status)
 *
 * @param  {import('@playwright/test').Page} page        Platform-owned page
 * @param  {Object}                          authConfig  config.moduleConfig.authentication
 * @returns {Promise<{status:"success"|"skipped"|"aborted", method:"credential"|"human-assisted"}>}
 */
async function runAuth(page, authConfig) {
    const auth   = { ...AUTH_DEFAULTS, ...authConfig };
    let   method = "credential";

    while (true) {
        await page.goto(auth.loginUrl, { waitUntil: "networkidle", timeout: 30000 });
        await fillCredentials(page, auth);

        if (auth.submitSelector)
            await page.locator(auth.submitSelector).click({ timeout: 5000 })
                .catch(() => console.log(`  \u26a0\ufe0f  Submit button not found: ${auth.submitSelector}`));

        let success = await isLoginSuccessful(page, auth);

        // Auto-pause if login did not complete — works for CAPTCHA, OTP, SSO, MFA, etc.
        if (!success) {
            method = "human-assisted";
            console.log("\n\u23f8  Authentication incomplete.");
            console.log("   Complete login manually in the open browser window.");
            console.log("   (CAPTCHA / OTP / Google / Microsoft / SSO / MFA \u2014 any method)\n");
            await waitForEnter();
            success = await isLoginSuccessful(page, auth);
        }

        if (success) return { status: "success", method };

        const action = await askRetrySkipAbort();
        if (action === "retry") continue;                              // Simple loop — no recursion
        return { status: action === "skip" ? "skipped" : "aborted", method };
    }
}

module.exports = { runAuth };
