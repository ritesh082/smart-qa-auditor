'use strict';

/**
 * report.schema.js
 * Canonical schema definition and validator for summarizeReport responses.
 */

const REPORT_SCHEMA = {
  type: 'object',
  required: ['overallResult', 'criticalIssues', 'recommendations'],
  properties: {
    overallResult: { type: 'string', enum: ['COMPLETED', 'FAILED', 'DEGRADED'] },
    criticalIssues: { type: 'array', items: { type: 'string' } },
    recommendations: { type: 'array', items: { type: 'string' } },
  },
};

const VALID_RESULTS = ['COMPLETED', 'FAILED', 'DEGRADED'];

/**
 * Validates a parsed report summary object against the canonical schema.
 * Returns { valid, errors }.
 */
function validateReportSummary(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['Response must be a JSON object'] };
  }
  if (!VALID_RESULTS.includes(obj.overallResult)) {
    errors.push(`"overallResult" must be one of ${VALID_RESULTS.join('|')}`);
  }
  if (!Array.isArray(obj.criticalIssues)) errors.push('"criticalIssues" must be an array');
  if (!Array.isArray(obj.recommendations)) errors.push('"recommendations" must be an array');
  return { valid: errors.length === 0, errors };
}

module.exports = { REPORT_SCHEMA, validateReportSummary };
