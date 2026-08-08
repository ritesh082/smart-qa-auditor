/**
 * API Testing Module Descriptor
 * Purpose:        Registers the API Testing module in the platform registry.
 * Responsibility: FCA descriptor only — declares key, spec, configKey, defaults, and options.
 * Dependencies:   None
 */

"use strict";

module.exports = {
    key:        "8",
    name:       "API Testing",
    spec:       "tests/api.spec.js",
    reportFile: "api.json",
    configKey:  "api",

    defaults: {
        testEndpointDiscovery: true,
        testHttpStatus:        true,
        testResponseTime:      true,
        testJsonStructure:     true,
        testHeaders:           true,
        maxEndpointsPerRun:    50,
        timeoutMs:             10000
    },

    options: [
        {
            key:     "testEndpointDiscovery",
            label:   "Discover API endpoints from page assets and XHR/Fetch network traffic",
            type:    "boolean",
            default: true
        },
        {
            key:     "testHttpStatus",
            label:   "Validate API response HTTP status codes (2xx/3xx vs 4xx/5xx)",
            type:    "boolean",
            default: true
        },
        {
            key:     "testResponseTime",
            label:   "Benchmark API response latency and response times",
            type:    "boolean",
            default: true
        },
        {
            key:     "testJsonStructure",
            label:   "Validate JSON response payload structure and content-type headers",
            type:    "boolean",
            default: true
        },
        {
            key:     "testHeaders",
            label:   "Validate API security and CORS response headers",
            type:    "boolean",
            default: true
        },
        {
            key:     "maxEndpointsPerRun",
            label:   "Maximum API endpoints to test per run",
            type:    "number",
            default: 50,
            min:     1,
            max:     500
        },
        {
            key:     "timeoutMs",
            label:   "API request timeout in milliseconds",
            type:    "number",
            default: 10000,
            min:     1000,
            max:     60000
        }
    ]
};
