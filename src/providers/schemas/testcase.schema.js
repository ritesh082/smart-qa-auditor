'use strict';

/**
 * testcase.schema.js
 * Canonical schema definition and validator for generateTestCases responses.
 */

const TESTCASE_SCHEMA = {
  type: 'object',
  required: ['feature', 'scenarios'],
  properties: {
    feature: { type: 'string' },
    scenarios: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title', 'priority', 'steps'],
        properties: {
          title: { type: 'string' },
          priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
          steps: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

/**
 * Validates a parsed test case object against the canonical schema.
 * Returns { valid, errors }.
 */
function validateTestCases(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['Response must be a JSON object'] };
  }
  if (typeof obj.feature !== 'string') errors.push('Missing or invalid "feature" string');
  if (!Array.isArray(obj.scenarios)) {
    errors.push('Missing or invalid "scenarios" array');
  } else {
    obj.scenarios.forEach((s, i) => {
      if (typeof s.title !== 'string') errors.push(`scenarios[${i}].title must be a string`);
      if (!['High', 'Medium', 'Low'].includes(s.priority)) errors.push(`scenarios[${i}].priority must be High|Medium|Low`);
      if (!Array.isArray(s.steps)) errors.push(`scenarios[${i}].steps must be an array`);
    });
  }
  return { valid: errors.length === 0, errors };
}

module.exports = { TESTCASE_SCHEMA, validateTestCases };
