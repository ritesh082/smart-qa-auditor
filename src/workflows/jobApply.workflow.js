'use strict';

/**
 * AI Job Apply Workflow.
 * Defines the sequence of steps for automated job applications.
 * Uses the reusable WorkflowEngine — never calls Playwright directly.
 */

const { executeWorkflow } = require('./workflow.engine');

/**
 * Placeholder for Cover Letter Generator.
 * Returns mock text tailored to job details.
 * @param {string} jobTitle
 * @param {string} applicantName
 * @returns {string}
 */
function generateCoverLetter(jobTitle = 'Software Engineer', applicantName = 'Candidate') {
  return `Dear Hiring Manager,\n\nI am writing to express my strong interest in the ${jobTitle} position. With my technical expertise and background, I am confident in contributing effectively to your team.\n\nSincerely,\n${applicantName}`;
}

/**
 * Runs the end-to-end Job Apply Workflow.
 * @param {object} params
 * @param {string} params.jobUrl - Target job posting URL
 * @param {{ name: string, email: string }} params.applicant - Applicant details
 * @param {string} params.resumePath - Local path to resume file
 * @param {boolean} [params.triggerHumanCheck=false] - Whether to simulate human intervention
 * @returns {Promise<object>} Structured execution report
 */
async function runJobApplyWorkflow(params = {}) {
  const {
    jobUrl,
    applicant = { name: 'John Doe', email: 'john@example.com' },
    resumePath,
    triggerHumanCheck = false,
  } = params;

  const steps = [
    // 1. Open Job URL
    {
      name: 'Open Job URL',
      action: 'goto',
      params: { url: jobUrl },
    },
    // 2. Read Page
    {
      name: 'Read Page',
      action: 'read',
    },
    // 3. Detect & Click Apply Button
    {
      name: 'Detect and Click Apply Button',
      handler: async (ctx, step, browser) => {
        const snap = ctx.lastSnapshot;
        const applyBtn = snap.buttons.find(b =>
          /apply/i.test(b.text)
        ) || snap.buttons[0];

        if (!applyBtn) {
          throw new Error('No Apply button found on page.');
        }

        ctx.applyBtnId = applyBtn.id;
        await browser.find(applyBtn.id);
        await browser.click(applyBtn.id);
      },
    },
    // 4. Read Application Form
    {
      name: 'Read Application Form',
      action: 'read',
    },
    // 5. Fill Fields
    {
      name: 'Fill Fields',
      handler: async (ctx, step, browser) => {
        const snap = ctx.lastSnapshot;
        const nameInput = snap.inputs.find(i => /name/i.test(i.name) || /name/i.test(i.placeholder)) || snap.inputs[0];
        const emailInput = snap.inputs.find(i => /email/i.test(i.name) || /email/i.test(i.placeholder)) || snap.inputs[1];

        if (nameInput) {
          await browser.type(nameInput.id, applicant.name);
        }
        if (emailInput) {
          await browser.type(emailInput.id, applicant.email);
        }
      },
    },
    // 6. Resume Upload
    {
      name: 'Resume Upload',
      handler: async (ctx, step, browser) => {
        const snap = ctx.lastSnapshot;
        const fileInput = snap.inputs.find(i => i.type === 'file');
        if (!fileInput) {
          throw new Error('No file input found for resume upload.');
        }
        if (!resumePath) {
          throw new Error('No resumePath provided to workflow.');
        }
        await browser.upload(fileInput.id, resumePath);
      },
    },
    // 7. Generate Cover Letter
    {
      name: 'Generate Cover Letter',
      handler: async (ctx) => {
        ctx.coverLetterText = generateCoverLetter('Software Engineer', applicant.name);
      },
    },
    // 8. Fill Cover Letter
    {
      name: 'Fill Cover Letter',
      handler: async (ctx, step, browser) => {
        const snap = ctx.lastSnapshot;
        const coverInput = snap.inputs.find(i => /cover/i.test(i.name) || /cover/i.test(i.placeholder)) ||
                           snap.inputs.find(i => i.type === 'textarea');
        if (coverInput) {
          await browser.type(coverInput.id, ctx.coverLetterText);
        }
      },
    },
    // 9. Review Page
    {
      name: 'Review Page',
      action: 'read',
    },
    // 10. If required -> Human Verification
    {
      name: 'Human Verification',
      handler: async (ctx, step, browser) => {
        if (triggerHumanCheck) {
          const askRes = await browser.askHuman({
            reason: 'Human verification required for job application',
            question: 'Please review details and click Continue to proceed.',
          });
          ctx.humanIntervention = askRes;
          await browser.resume();
        }
      },
    },
    // 11. Submit
    {
      name: 'Submit Application',
      handler: async (ctx, step, browser) => {
        // Refresh snapshot if invalidated by previous actions
        const snap = await browser.read();
        const submitBtn = snap.buttons.find(b =>
          /submit/i.test(b.text) || /send/i.test(b.text)
        ) || snap.buttons[snap.buttons.length - 1];

        if (!submitBtn) {
          throw new Error('No Submit button found on application form.');
        }

        await browser.click(submitBtn.id);
      },
    },
    // 12. Wait
    {
      name: 'Wait for Completion',
      action: 'wait',
      params: { ms: 500 },
    },
  ];

  return executeWorkflow('AI Job Apply Workflow', steps, { jobUrl, applicant, resumePath });
}

module.exports = {
  generateCoverLetter,
  runJobApplyWorkflow,
};
