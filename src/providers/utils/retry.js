'use strict';

/**
 * retry utility.
 * Deterministic retry policy shared across all AI providers.
 *
 * Retry only on:
 *   - HTTP 429 (rate limit)
 *   - HTTP 5xx (temporary server errors)
 *   - Network failures (ECONNRESET, ENOTFOUND, timeout)
 *
 * Do NOT retry on:
 *   - HTTP 401, 400 (auth/bad request)
 *   - JSON parse errors
 *   - Any other errors
 */

const MAX_RETRIES = 2;
const BASE_DELAY_MS = 300;

function isRetriableError(err) {
  if (!err) return false;
  const status = err.status || err.statusCode;
  if (status === 429) return true;
  if (status >= 500 && status <= 599) return true;
  if (
    err.message &&
    (err.message.includes('timed out') ||
      err.message.includes('ECONNRESET') ||
      err.message.includes('ENOTFOUND'))
  ) {
    return true;
  }
  return false;
}

/**
 * Executes an async function with retry.
 * @param {Function} fn - async function to retry
 * @param {object} [options]
 * @param {number} [options.maxRetries=2]
 * @param {number} [options.baseDelayMs=300]
 * @returns {Promise<{result, attempts}>}
 */
async function withRetry(fn, options = {}) {
  const maxRetries = options.maxRetries !== undefined ? options.maxRetries : MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs !== undefined ? options.baseDelayMs : BASE_DELAY_MS;

  let attempt = 0;
  let lastError = null;

  while (attempt <= maxRetries) {
    try {
      const result = await fn();
      return { result, attempts: attempt };
    } catch (err) {
      lastError = err;
      if (!isRetriableError(err) || attempt >= maxRetries) {
        break;
      }
      attempt += 1;
      await new Promise(r => setTimeout(r, attempt * baseDelayMs));
    }
  }

  // Re-throw the last error with attempt count attached
  lastError.attempts = attempt;
  throw lastError;
}

module.exports = { withRetry, isRetriableError, MAX_RETRIES };
