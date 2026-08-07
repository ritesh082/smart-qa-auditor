'use strict';

/**
 * failure.schema.js
 * Canonical schema definition and validator for analyzeFailure responses.
 */

const FAILURE_SCHEMA = {
  type: 'object',
  required: ['rootCause', 'severity', 'confidence', 'recommendation'],
  properties: {
    rootCause: { type: 'string' },
    severity: { type: 'string', enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    recommendation: { type: 'string' },
  },
};

const VALID_SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/**
 * Validates a parsed failure analysis object against the canonical schema.
 * Returns { valid, errors }.
 */
function validateFailureAnalysis(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['Response must be a JSON object'] };
  }
  if (typeof obj.rootCause !== 'string') errors.push('Missing or invalid "rootCause" string');
  if (!VALID_SEVERITIES.includes(obj.severity)) errors.push(`"severity" must be one of ${VALID_SEVERITIES.join('|')}`);
  if (typeof obj.confidence !== 'number' || obj.confidence < 0 || obj.confidence > 1) {
    errors.push('"confidence" must be a number between 0 and 1');
  }
  if (typeof obj.recommendation !== 'string') errors.push('Missing or invalid "recommendation" string');
  return { valid: errors.length === 0, errors };
}

module.exports = { FAILURE_SCHEMA, validateFailureAnalysis };
