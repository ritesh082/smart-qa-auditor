/**
 * Standalone reachability diagnostic — runs OUTSIDE Playwright test runner.
 * Isolates whether net::ERR_CONNECTION_TIMED_OUT is a Chromium/network issue
 * or a Smart QA Auditor config/framework issue.
 *
 * Run: node diagnose_reach.js
 */
const { chromium } = require("@playwright/test");

const TARGET = "https://myfasthr.com/";

(async () => {
    console.log("=== Standalone Playwright Reachability Diagnostic ===");
    console.log(`Target : ${TARGET}`);
    console.log(`Node   : ${process.version}`);

    // ── Test 1: Plain Chromium (no args) ─────────────────────────────────
    console.log("\n[Test 1] Launching plain Chromium (no extra args)...");
    const browser = await chromium.launch({ headless: true });
    const page    = await browser.newPage();

    try {
        const t0       = Date.now();
        const response = await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 30000 });
        const elapsed  = Date.now() - t0;

        console.log(`  HTTP status : ${response ? response.status() : "null response"}`);
        console.log(`  Final URL   : ${page.url()}`);
        console.log(`  Title       : ${await page.title()}`);
        console.log(`  Time taken  : ${elapsed}ms`);
        console.log("\n✅ Test 1 PASSED — Chromium can reach the site.");
    } catch (err) {
        console.error(`\n❌ Test 1 FAILED`);
        console.error(`  Error type    : ${err.constructor.name}`);
        console.error(`  Error message : ${err.message}`);
        console.error(`  Final URL     : ${page.url()}`);
    }

    await browser.close();

    // ── Test 2: Node.js native https (DNS + TCP layer check) ─────────────
    console.log("\n[Test 2] Node.js https.get() — DNS + TCP only (no browser)...");
    const https = require("https");
    await new Promise(resolve => {
        const req = https.get(TARGET, { timeout: 10000 }, (res) => {
            console.log(`  HTTP status : ${res.statusCode}`);
            console.log(`  Headers     : ${JSON.stringify(res.headers.location || "(no redirect)")}`);
            console.log("\n✅ Test 2 PASSED — Node.js https can reach the site.");
            res.destroy();
            resolve();
        });
        req.on("error", (err) => {
            console.error(`\n❌ Test 2 FAILED`);
            console.error(`  Error code    : ${err.code}`);
            console.error(`  Error message : ${err.message}`);
            resolve();
        });
        req.on("timeout", () => {
            console.error("\n❌ Test 2 FAILED — timeout at TCP/TLS level");
            req.destroy();
            resolve();
        });
    });

    // ── Test 3: DNS resolution ────────────────────────────────────────────
    console.log("\n[Test 3] DNS resolution for myfasthr.com...");
    const dns = require("dns").promises;
    try {
        const addresses = await dns.lookup("myfasthr.com", { all: true });
        addresses.forEach(a => console.log(`  Resolved: ${a.address} (IPv${a.family})`));
        console.log("\n✅ Test 3 PASSED — DNS resolves correctly.");
    } catch (err) {
        console.error(`\n❌ Test 3 FAILED — DNS lookup error: ${err.message}`);
    }

    console.log("\n=== Diagnostic Complete ===");
})();
