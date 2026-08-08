/**
 * ----------------------------------------
 * Confirm Prompt Helpers
 * ----------------------------------------
 * Single Responsibility: Reusable interactive prompt primitives.
 *
 * Provides consistent Y/N and numbered-list prompting across all
 * CLI modules. Every prompt shows the default so users can press
 * Enter to accept without typing.
 *
 * Public API:
 *   askConfirm(rl, question, defaultYes)  → Promise<boolean>
 *   askChoice(rl, question, choices, defaultIndex) → Promise<number>
 */

"use strict";

/**
 * Prompts the user with a yes/no question.
 * Pressing Enter accepts the default.
 *
 * @param {import('readline').Interface} rl
 * @param {string}  question    - Question text (no trailing "?")
 * @param {boolean} [defaultYes=true] - Default answer when user presses Enter
 * @returns {Promise<boolean>}
 */
function askConfirm(rl, question, defaultYes = true) {
    const hint = defaultYes ? "[Y/n]" : "[y/N]";
    return new Promise((resolve) => {
        rl.question(`${question} ${hint}: `, (input) => {
            const val = (input || "").trim().toLowerCase();
            if (val === "") return resolve(defaultYes);
            resolve(val === "y" || val === "yes");
        });
    });
}

/**
 * Displays a numbered list and returns the 0-based index of the user's choice.
 * Pressing Enter accepts the default index.
 *
 * @param {import('readline').Interface} rl
 * @param {string}   question      - Descriptive question shown above the list
 * @param {string[]} choices       - Array of choice labels (displayed 1-based)
 * @param {number}   [defaultIndex=0] - 0-based index to use when user presses Enter
 * @returns {Promise<number>} 0-based index of selected choice
 */
function askChoice(rl, question, choices, defaultIndex = 0) {
    return new Promise((resolve) => {
        function ask() {
            console.log(`\n${question}`);
            choices.forEach((c, i) => {
                const marker = i === defaultIndex ? "●" : "○";
                console.log(`  ${marker} ${i + 1}. ${c}`);
            });
            console.log(`  (Press Enter to select option ${defaultIndex + 1})`);

            rl.question("> ", (input) => {
                const val = (input || "").trim();
                if (val === "") return resolve(defaultIndex);

                const num = parseInt(val, 10);
                if (isNaN(num) || num < 1 || num > choices.length) {
                    console.log(`  ❌ Please enter a number between 1 and ${choices.length}.`);
                    return ask();
                }
                resolve(num - 1);
            });
        }
        ask();
    });
}

module.exports = { askConfirm, askChoice };
