'use strict';

/**
 * jsonParser utility.
 * Parses strict JSON from AI provider responses.
 * Strips markdown code fences before parsing.
 */

function parseJsonStrict(contentStr, providerName) {
  if (!contentStr) {
    throw new Error(`Empty response content from ${providerName || 'provider'}`);
  }
  let cleaned = contentStr.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
  }
  return JSON.parse(cleaned);
}

module.exports = { parseJsonStrict };
