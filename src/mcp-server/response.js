'use strict';

/**
 * Shared MCP response helper.
 * Formats standardized success and error payloads for all MCP tool handlers.
 */

/**
 * Formats a successful MCP tool response.
 * @param {object|string} payload
 * @returns {{ content: Array<{ type: string, text: string }> }}
 */
function successResult(payload) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  return {
    content: [
      {
        type: 'text',
        text,
      },
    ],
  };
}

/**
 * Formats an error MCP tool response conforming to official MCP spec (isError: true).
 * @param {string|object} error
 * @returns {{ content: Array<{ type: string, text: string }>, isError: boolean }}
 */
function errorResult(error) {
  let payload;
  if (typeof error === 'string') {
    payload = { success: false, message: error };
  } else if (error && typeof error === 'object') {
    if (error.message) {
      payload = { success: false, message: error.message };
    } else {
      payload = { success: false, ...error };
    }
  } else {
    payload = { success: false, message: 'Unknown error occurred.' };
  }

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
    isError: true,
  };
}

module.exports = {
  successResult,
  errorResult,
};
