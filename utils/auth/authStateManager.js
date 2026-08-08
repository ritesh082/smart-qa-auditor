/**
 * Auth State Manager
 * Purpose:        Persists Playwright storageState and auth status report to output/.
 * Responsibility: File I/O only. No browser logic, no validation, no prompts.
 * Dependencies:   fs, path
 */

"use strict";

const fs   = require("fs");
const path = require("path");

const OUTPUT_DIR       = path.join(__dirname, "..", "..", "output");
const AUTH_STATE_PATH  = path.join(OUTPUT_DIR, "authState.json");
const AUTH_REPORT_PATH = path.join(OUTPUT_DIR, "auth.json");

function ensureOutputDir() {
    if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

/**
 * Saves Playwright browser context storageState to output/authState.json.
 * This file is consumed by playwright.config.js to restore the session
 * across all audit specs without re-authenticating.
 *
 * @param {import('@playwright/test').BrowserContext} context
 */
async function saveAuthState(context) {
    ensureOutputDir();
    await context.storageState({ path: AUTH_STATE_PATH });
}

/**
 * Writes a minimal auth status report to output/auth.json.
 *
 * @param {"success"|"failed"|"skipped"|"error"} status
 * @param {"credential"|"human-assisted"}         method
 * @param {string}                                loginUrl
 */
function saveAuthReport(status, method, loginUrl) {
    ensureOutputDir();
    fs.writeFileSync(
        AUTH_REPORT_PATH,
        JSON.stringify({ loginUrl, status, method, timestamp: new Date().toISOString() }, null, 2),
        "utf8"
    );
}

/**
 * Removes a stale auth state file (e.g. when the target domain changes).
 */
function clearAuthState() {
    if (fs.existsSync(AUTH_STATE_PATH)) fs.unlinkSync(AUTH_STATE_PATH);
}

module.exports = { saveAuthState, saveAuthReport, clearAuthState, AUTH_STATE_PATH };
