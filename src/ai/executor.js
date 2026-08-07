/**
 * AI Executor Subsystem
 * Action Dispatch Bridge that maps AI reasoning decisions into concrete browserManager calls.
 */

'use strict';

const browserManager = require('../browser/browserManager');
const logger = require('../utils/logger');

/**
 * Executes a single AI browser action.
 * @param {string} action - Action name ('goto'|'read'|'find'|'click'|'type'|'upload'|'wait'|'askHuman'|'resume')
 * @param {object} [params={}] - Parameters required for action
 * @returns {Promise<{ success: boolean, data: any, duration: number, error: string|null }>}
 */
async function executeAction(action, params = {}) {
  const t0 = Date.now();
  logger.info(`AI Executor: Dispatching action "${action}" with params:`, JSON.stringify(params));

  try {
    let resultData = null;

    switch (action) {
      case 'goto':
        resultData = await browserManager.goto(params.url);
        break;

      case 'read':
        resultData = await browserManager.read();
        break;

      case 'find':
        resultData = await browserManager.find(params.id);
        break;

      case 'click':
        resultData = await browserManager.click(params.id);
        break;

      case 'type':
        resultData = await browserManager.type(params.id, params.text);
        break;

      case 'upload':
        resultData = await browserManager.upload(params.id, params.filePath);
        break;

      case 'wait':
        resultData = await browserManager.wait(params.durationMs || params);
        break;

      case 'askHuman':
        resultData = await browserManager.askHuman(params);
        break;

      case 'resume':
        resultData = await browserManager.resume();
        break;

      default:
        throw new Error(`Unsupported AI executor action: "${action}"`);
    }

    const duration = Date.now() - t0;
    return {
      success: true,
      data: resultData,
      duration,
      error: null,
    };
  } catch (err) {
    const duration = Date.now() - t0;
    logger.error(`AI Executor: Action "${action}" failed (${err.message})`);
    return {
      success: false,
      data: null,
      duration,
      error: err.message,
    };
  }
}

module.exports = {
  executeAction,
};
