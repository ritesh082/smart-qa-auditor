/**
 * Permission Testing Module Descriptor
 * Purpose:        Registers the Permission Testing module in the platform registry.
 * Responsibility: FCA descriptor only — declares key, spec, configKey, defaults, and options.
 * Dependencies:   None
 */

"use strict";

module.exports = {
    key:        "11",
    name:       "Permission Testing",
    spec:       "tests/permission.spec.js",
    reportFile: "permission.json",
    configKey:  "permission",

    defaults: {
        enabled:                 true,
        maxPagesPerRun:          20,
        timeoutMs:               30000,
        testRoleAccess:          true,
        testProtectedRoutes:     true,
        testUnauthorizedAccess:  true,
        testHiddenElements:      true,
        testRouteProtection:     true,
        testPermissionInheritance: true
    },

    options: [
        {
            key:     "enabled",
            label:   "Enable Permission Testing module",
            type:    "boolean",
            default: true
        },
        {
            key:     "testRoleAccess",
            label:   "Analyze role-based access control (RBAC) boundaries",
            type:    "boolean",
            default: true
        },
        {
            key:     "testProtectedRoutes",
            label:   "Audit protected route gates and access controls",
            type:    "boolean",
            default: true
        },
        {
            key:     "testUnauthorizedAccess",
            label:   "Check unauthorized route redirection & HTTP 401/403 responses",
            type:    "boolean",
            default: true
        },
        {
            key:     "testHiddenElements",
            label:   "Detect privilege-restricted UI controls and hidden actions",
            type:    "boolean",
            default: true
        },
        {
            key:     "testRouteProtection",
            label:   "Verify client-side route guard enforcement",
            type:    "boolean",
            default: true
        },
        {
            key:     "testPermissionInheritance",
            label:   "Audit permission inheritance and group policy rules",
            type:    "boolean",
            default: true
        },
        {
            key:     "maxPagesPerRun",
            label:   "Maximum pages to evaluate per run",
            type:    "number",
            default: 20,
            min:     1,
            max:     100
        },
        {
            key:     "timeoutMs",
            label:   "Evaluation timeout in milliseconds",
            type:    "number",
            default: 30000,
            min:     5000,
            max:     120000
        }
    ]
};
