/**
 * AI Validator Subsystem
 * Verifies post-action DOM state transitions and page updates.
 * Evaluates whether actions succeeded, URL changed, or errors appeared on page.
 */

'use strict';

/**
 * Validates post-action state transition.
 * @param {{ previousSnapshot: object|null, currentSnapshot: object|null, actionType: string, targetId?: string }} params
 * @returns {{ success: boolean, stateChanged: boolean, errorDetected: boolean, message: string }}
 */
function validateAction({ previousSnapshot, currentSnapshot, actionType, targetId = null }) {
  if (!currentSnapshot || !currentSnapshot.page) {
    return {
      success: false,
      stateChanged: false,
      errorDetected: true,
      message: 'Validation failed: Current snapshot is missing or invalid.',
    };
  }

  const prevUrl = previousSnapshot?.page?.url || '';
  const currUrl = currentSnapshot?.page?.url || '';
  const urlChanged = prevUrl !== '' && currUrl !== '' && prevUrl !== currUrl;

  const text = (currentSnapshot.pageText || '').toLowerCase();
  const hasPageError = text.includes('this field is required') ||
                       text.includes('invalid input') ||
                       text.includes('error occurred') ||
                       text.includes('please fix the errors');

  if (hasPageError) {
    return {
      success: false,
      stateChanged: urlChanged,
      errorDetected: true,
      message: 'Validation warning: Validation error message detected on page.',
    };
  }

  switch (actionType) {
    case 'goto':
      return {
        success: !!currentSnapshot.page.url,
        stateChanged: true,
        errorDetected: false,
        message: `Navigation validated. Current URL: "${currUrl}"`,
      };

    case 'click': {
      const prevHeadings = (previousSnapshot?.headings || []).map((h) => h.text).join('|');
      const currHeadings = (currentSnapshot?.headings || []).map((h) => h.text).join('|');
      const headingsChanged = prevHeadings !== currHeadings;
      const stateChanged = urlChanged || headingsChanged;

      return {
        success: true,
        stateChanged,
        errorDetected: false,
        message: stateChanged ? 'Click validated: Page state or URL updated.' : 'Click performed, page state unchanged.',
      };
    }

    case 'type':
      return {
        success: true,
        stateChanged: true,
        errorDetected: false,
        message: `Type action completed on ${targetId || 'input'}.`,
      };

    case 'upload':
      return {
        success: true,
        stateChanged: true,
        errorDetected: false,
        message: `File upload completed on ${targetId || 'input'}.`,
      };

    default:
      return {
        success: true,
        stateChanged: true,
        errorDetected: false,
        message: `Action "${actionType}" completed.`,
      };
  }
}

module.exports = {
  validateAction,
};
