const { chromium } = require("@playwright/test");

const targets = [
    "https://example.com",
    "https://google.com",
    "https://github.com",
];

(async () => {
    const browser = await chromium.launch({ headless: true });

    for (const url of targets) {
        const page = await browser.newPage();
        try {
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
            console.log(`\n[PASS] ${url}`);
            console.log("  Final URL :", page.url());
            console.log("  Title     :", await page.title());
        } catch (err) {
            console.log(`\n[FAIL] ${url}`);
            console.log("  Final URL :", page.url());
            console.log("  Error     :", err.message);
        } finally {
            await page.close();
        }
    }

    await browser.close();
})();
