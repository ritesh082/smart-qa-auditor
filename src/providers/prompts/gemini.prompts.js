'use strict';

/**
 * Prompt Template Layer for Gemini Provider.
 * Keeps system and user prompt definitions separate from business logic.
 */
module.exports = {
  generateTestCases: {
    system: 'You are an expert QA Automation Architect. Return STRICT JSON ONLY. No markdown formatting, no backticks, no explanatory text.',
    user: (params) => `Generate comprehensive QA test scenarios for the feature below.

Feature Name: ${params.featureName || 'Web Page Feature'}
Description: ${params.featureDescription || 'Interactive Web Element'}
Acceptance Criteria: ${params.acceptanceCriteria || 'Must perform cleanly'}
Test Data: ${JSON.stringify(params.testData || {})}

Return a JSON object matching this structure exactly:
{
  "feature": "${params.featureName || 'Web Page Feature'}",
  "scenarios": [
    {
      "title": "Scenario Name",
      "priority": "High|Medium|Low",
      "steps": ["Step 1 description", "Step 2 description"]
    }
  ]
}`,
  },

  analyzeFailure: {
    system: 'You are an expert QA Infrastructure Engineer. Return STRICT JSON ONLY. No markdown formatting, no backticks, no explanatory text.',
    user: (params) => `Analyze the following browser automation failure and diagnose the root cause.

Failed Step: ${JSON.stringify(params.failedStep || {})}
Expected Result: ${params.expected || 'Step completion'}
Actual Result: ${params.actual || params.error || 'Execution failed'}
Evidence: ${JSON.stringify(params.evidence || {})}
Assertion Info: ${JSON.stringify(params.assertion || {})}
Logs: ${JSON.stringify(params.logs || [])}

Return a JSON object matching this structure exactly:
{
  "rootCause": "Detailed description of the failure cause",
  "severity": "CRITICAL|HIGH|MEDIUM|LOW",
  "confidence": 0.95,
  "recommendation": "Actionable step to fix the failure"
}`,
  },

  summarizeReport: {
    system: 'You are a Lead QA Director. Return STRICT JSON ONLY. No markdown formatting, no backticks, no explanatory text.',
    user: (params) => `Summarize the following QA Workflow execution report.

Report Data: ${JSON.stringify(params || {})}

Return a JSON object matching this structure exactly:
{
  "overallResult": "COMPLETED|FAILED|DEGRADED",
  "criticalIssues": ["Issue description if any"],
  "recommendations": ["Recommendation item 1"]
}`,
  },
};
