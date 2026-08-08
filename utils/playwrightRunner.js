const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");
const { isSameDomain } = require("./urlFilter");
const { getConfig } = require("./configReader");

/**
 * Executes a single Playwright spec file asynchronously.
 *
 * @param {string} browser - Target browser (chromium/firefox).
 * @param {string} testFile - Relative path to test file (e.g. "tests/seo.spec.js").
 * @returns {Promise<boolean>} True if passed, false if failed.
 */
function runSinglePlaywrightSpec(browser, testFile) {
    return new Promise((resolve) => {

        let project = "chromium";
        switch ((browser || "chrome").toLowerCase()) {
            case "chrome":
            case "edge":
            case "brave":
                project = "chromium";
                break;
            case "firefox":
                project = "firefox";
                break;
            default:
                project = "chromium";
        }

        const command = `npx playwright test ${testFile} --project=${project}`;

        const child = exec(command, (error, stdout, stderr) => {
            if (stdout) console.log(stdout);
            if (stderr) console.error(stderr);

            if (error) {
                console.error(`\n❌ Spec Execution Failed: ${testFile}`);
                resolve(false);
            } else {
                console.log(`\n✅ Spec Completed: ${testFile}`);
                resolve(true);
            }
        });
    });
}

/**
 * Executes an ordered array of audit test specs sequentially and tracks execution status.
 *
 * @param {string} browser - Browser name.
 * @param {Array<{key: string, name: string, spec: string, reportFile: string}>} auditItems - Selected audit items.
 */
async function runPlaywrightSequence(browser, auditItems) {

    console.log("\n==============================================");
    console.log(` 🚀 STARTING AUDIT EXECUTION SEQUENCE (${auditItems.length} selected)`);
    console.log("==============================================\n");

    const completedReports = [];
    const moduleExecutionSummary = [];
    const discoveryFilePath = path.join(__dirname, "..", "output", "discovery.json");
    let sequenceHalted = false;
    let targetWebsiteUrl = "";
    try { targetWebsiteUrl = getConfig().websiteUrl; } catch {}

    for (let i = 0; i < auditItems.length; i++) {
        const item = auditItems[i];

        if (sequenceHalted) {
            moduleExecutionSummary.push({
                name: item.name,
                spec: item.spec,
                status: "SKIPPED",
                durationSec: "0.0s",
                reportFile: "N/A (Skipped)"
            });
            continue;
        }

        // If not the first audit, verify if previous Discovery check failed for current domain
        if (i > 0 && fs.existsSync(discoveryFilePath)) {
            try {
                const raw = fs.readFileSync(discoveryFilePath, "utf8");
                const discoveryData = JSON.parse(raw);
                const sampleUrl = discoveryData.websiteUrl || (Array.isArray(discoveryData.pages) && discoveryData.pages[0]);
                if (sampleUrl && targetWebsiteUrl && isSameDomain(sampleUrl, targetWebsiteUrl)) {
                    if (discoveryData.unreachable || !discoveryData.pages || discoveryData.pages.length === 0) {
                        console.log("\n==============================================");
                        console.log(" ❌ Website unreachable.");
                        console.log(" ❌ Remaining audits skipped.");
                        console.log("==============================================\n");
                        sequenceHalted = true;
                        moduleExecutionSummary.push({
                            name: item.name,
                            spec: item.spec,
                            status: "SKIPPED",
                            durationSec: "0.0s",
                            reportFile: "N/A (Site Unreachable)"
                        });
                        continue;
                    }
                }
            } catch {}
        }

        console.log(`\n----------------------------------------------`);
        console.log(` [${i + 1}/${auditItems.length}] Executing: ${item.name} (${item.spec})`);
        console.log(`----------------------------------------------\n`);

        const startTime = Date.now();
        const success = await runSinglePlaywrightSpec(browser, item.spec);
        const durationSec = `${((Date.now() - startTime) / 1000).toFixed(1)}s`;

        if (success) {
            if (item.reportFile) completedReports.push(item.reportFile);
            moduleExecutionSummary.push({
                name: item.name,
                spec: item.spec,
                status: "SUCCESS",
                durationSec,
                reportFile: item.reportFile || "N/A"
            });
        } else {
            moduleExecutionSummary.push({
                name: item.name,
                spec: item.spec,
                status: "FAILED",
                durationSec,
                reportFile: item.reportFile || "N/A"
            });
        }
    }

    const { generateFinalAuditReport } = require("./reportConsolidator");
    const { getConfig } = require("./configReader");
    const config = getConfig();

    console.log("\n==================================================");
    console.log("         MODULE EXECUTION STATUS TABLE");
    console.log("==================================================");
    moduleExecutionSummary.forEach(m => {
        const icon = m.status === "SUCCESS" ? "✅" : (m.status === "FAILED" ? "❌" : "⏭️");
        console.log(` ${icon} [${m.status.padEnd(7)}] ${m.name.padEnd(25)} | Time: ${m.durationSec.padEnd(6)} | Report: ${m.reportFile}`);
    });
    console.log("==================================================\n");

    console.log("==============================================");
    console.log(" 🎉 AUDIT EXECUTION SEQUENCE COMPLETED!");
    if (completedReports.length > 0) {
        console.log(" Generated Reports:");
        completedReports.forEach(rep => console.log(`   - output/${rep}`));
    }
    console.log("==============================================\n");

    // Automatically generate final consolidated audit report
    try {
        generateFinalAuditReport(config.websiteUrl || "http://localhost");
    } catch {}

}

module.exports = {
    runSinglePlaywrightSpec,
    runPlaywrightSequence
};