/**
 * ----------------------------------------
 * Authentication Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for pre-audit Authentication.
 *
 * Behaviour:
 *   - Fills credentials automatically via CSS selectors.
 *   - After form submission, validates whether login succeeded.
 *   - If validation fails (CAPTCHA / OTP / SSO / MFA / etc.),
 *     automatically pauses and asks the tester to complete
 *     authentication manually in the browser window.
 *   - Re-validates after tester presses ENTER.
 *   - On success, saves Playwright storageState so Discovery and
 *     all subsequent audit specs run in the authenticated context.
 *
 * Credential security:
 *   Credentials are stored in plain text in config.json.
 *   config.json is .gitignored. For CI pipelines, replace values
 *   with environment variable names (e.g. "$AUTH_PASSWORD") — the
 *   `sensitive: true` flag on each credential option signals future
 *   env-variable resolution without changing this schema.
 *
 * Registry integration:
 *   key: "0"  → Appears first in the selection menu.
 *              Excluded from the Full Audit shortcut (always opt-in).
 *   spec: null → No Playwright test spec. Executed by authOrchestrator.js.
 */

"use strict";

module.exports = {
    key:        "0",
    name:       "Authentication",
    spec:       null,           // Executed by utils/auth/authOrchestrator.js — not a Playwright spec
    reportFile: "auth.json",
    configKey:  "authentication",

    defaults: {
        enabled:           false,
        loginUrl:          "",
        username:          "",
        password:          "",
        usernameSelector:  "#username",
        passwordSelector:  "#password",
        submitSelector:    "[type=submit]",
        successUrlPattern: "",
        successSelector:   "",
        failureSelector:   ".error, [class*=error], [id*=error]"
    },

    options: [
        {
            key:     "enabled",
            label:   "Enable authentication before audit",
            type:    "boolean",
            default: false,
            hint:    "Fills credentials and validates login before Discovery begins"
        },
        {
            key:     "loginUrl",
            label:   "Login page URL",
            type:    "string",
            default: ""
        },
        {
            key:       "username",
            label:     "Username or Email",
            type:      "string",
            sensitive: true,
            default:   ""
        },
        {
            key:       "password",
            label:     "Password  \u26a0\ufe0f  (stored in plain text in config.json)",
            type:      "string",
            sensitive: true,
            default:   ""
        },
        {
            key:     "usernameSelector",
            label:   "Username field CSS selector",
            type:    "string",
            default: "#username",
            hint:    "CSS selector for the username / email input field"
        },
        {
            key:     "passwordSelector",
            label:   "Password field CSS selector",
            type:    "string",
            default: "#password"
        },
        {
            key:     "submitSelector",
            label:   "Submit button CSS selector",
            type:    "string",
            default: "[type=submit]"
        },
        {
            key:     "successUrlPattern",
            label:   "URL pattern after successful login (optional)",
            type:    "string",
            default: "",
            hint:    "Substring or regex to match post-login URL — e.g. /dashboard"
        },
        {
            key:     "successSelector",
            label:   "Element only visible when logged in (optional CSS)",
            type:    "string",
            default: "",
            hint:    "E.g. .user-avatar or #logout-btn — confirms login succeeded"
        }
    ]
};
