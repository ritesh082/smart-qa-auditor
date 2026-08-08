// @ts-check
const fs = require("fs");
const { AUTH_STATE_PATH } = require("./utils/auth/authStateManager");
const { defineConfig, devices } = require("@playwright/test");

/**
 * Playwright Test Configuration
 *
 * @see https://playwright.dev/docs/test-configuration
 */
module.exports = defineConfig({

    testDir: "./tests",

    /* Run each test file sequentially (not in parallel).
     * The website audit test uses a single shared browser page —
     * parallel execution would cause page navigation conflicts. */
    fullyParallel: false,

    /* Fail the build on CI if test.only is accidentally committed. */
    forbidOnly: !!process.env.CI,

    /* No retries — audit failures should surface immediately. */
    retries: 0,

    /* Single worker so BFS crawl does not race with other tests. */
    workers: 1,

    /* HTML reporter for visual audit result review. */
    reporter: "html",

    use: {
        /* Capture trace on first retry for debugging. */
        trace: "on-first-retry",
        /* Restore authenticated session when available — transparent to all audit specs. */
        ...(fs.existsSync(AUTH_STATE_PATH) ? { storageState: AUTH_STATE_PATH } : {})
    },

    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] }
        },
        {
            name: "firefox",
            use: { ...devices["Desktop Firefox"] }
        },
        {
            name: "webkit",
            use: { ...devices["Desktop Safari"] }
        }
    ]

});
