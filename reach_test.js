const { chromium } = require("@playwright/test");

(async () => {
    const browser = await chromium.launch({ headless: true });
    const page    = await browser.newPage();
    try {
        await page.goto("https://myfasthr.com/", { waitUntil: "domcontentloaded", timeout: 30000 });
        console.log("Title    :", await page.title());
        console.log("Final URL:", page.url());
    } catch (err) {
        console.error("FAILED   :", err.message);
        console.error("Final URL:", page.url());
    }
    await browser.close();
})();
