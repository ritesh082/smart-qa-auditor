/**
 * ----------------------------------------
 * Security Module Descriptor
 * ----------------------------------------
 * Self-describing FCA module for the Security Audit.
 * Registers all configurable security check options.
 */

"use strict";

module.exports = {
    key:        "5",
    name:       "Security Audit",
    spec:       "tests/security.spec.js",
    reportFile: "security.json",
    configKey:  "security",

    defaults: {
        checkSSL:              true,
        checkSecurityHeaders:  true,
        checkCookieFlags:      true,
        checkMixedContent:     true,
        checkCSP:              true,
        checkHSTS:             true,
        checkClickjacking:     true,
        checkXSS:              true
    },

    options: [
        {
            key:     "checkSSL",
            label:   "SSL/TLS certificate validation",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkSecurityHeaders",
            label:   "Security response headers (CSP, HSTS, X-Frame, etc.)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkCookieFlags",
            label:   "Secure and HttpOnly cookie flag audit",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkMixedContent",
            label:   "Detect mixed content (HTTP assets on HTTPS pages)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkCSP",
            label:   "Content Security Policy analysis",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkHSTS",
            label:   "HTTP Strict Transport Security (HSTS) check",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkClickjacking",
            label:   "Clickjacking protection (X-Frame-Options / CSP frame-ancestors)",
            type:    "boolean",
            default: true
        },
        {
            key:     "checkXSS",
            label:   "XSS protection header check",
            type:    "boolean",
            default: true
        }
    ]
};
