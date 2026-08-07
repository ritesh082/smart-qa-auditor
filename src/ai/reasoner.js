/**
 * AI Reasoner Subsystem
 * Generic semantic DOM heuristic analyzer.
 * Evaluates Browser Snapshots without website-specific hardcoding,
 * classifying page state, element candidates, and target action confidence.
 */

'use strict';

/**
 * Classifies page category based on semantic snapshot features.
 * @param {object} snapshot - Browser Snapshot from browserManager.read()
 * @returns {{ category: string, confidence: number, rationale: string }}
 */
function classifyPage(snapshot) {
  if (!snapshot || !snapshot.page) {
    return { category: 'UNKNOWN', confidence: 0.0, rationale: 'Invalid or empty snapshot' };
  }

  const title = (snapshot.page.title || '').toLowerCase();
  const url = (snapshot.page.url || '').toLowerCase();
  const text = (snapshot.pageText || '').toLowerCase();
  const inputs = snapshot.inputs || [];
  const buttons = snapshot.buttons || [];

  // 1. Success / Confirmation Page
  if (
    text.includes('application submitted') ||
    text.includes('thank you for applying') ||
    text.includes('submission complete') ||
    text.includes('successfully sent') ||
    title.includes('confirmation') ||
    title.includes('thank you')
  ) {
    return {
      category: 'CONFIRMATION_PAGE',
      confidence: 0.95,
      rationale: 'Confirmation or thank-you message found in page content.',
    };
  }

  // 2. Authentication / Login Page
  const hasPasswordInput = inputs.some((i) => (i.type || '').toLowerCase() === 'password');
  if (hasPasswordInput || text.includes('enter your password') || title.includes('sign in') || title.includes('log in')) {
    return {
      category: 'LOGIN_PAGE',
      confidence: 0.90,
      rationale: 'Password input or login prompt present on page.',
    };
  }

  // 3. Application Form / Form Fill Page
  const isFormPage = inputs.length > 0 || buttons.some((b) => /submit|apply|continue|next/i.test(b.text || ''));
  if (isFormPage || text.includes('apply for') || text.includes('application form')) {
    return {
      category: 'APPLICATION_FORM',
      confidence: 0.85,
      rationale: 'Interactive form inputs and submission buttons detected.',
    };
  }

  return {
    category: 'GENERAL_PAGE',
    confidence: 0.70,
    rationale: 'Standard content page.',
  };
}

/**
 * Finds the best matching button candidate based on semantic intent keywords.
 * @param {object} snapshot
 * @param {string[]} keywords - e.g. ['apply', 'submit', 'continue', 'next']
 * @returns {{ button: object|null, confidence: number }}
 */
function findButtonByIntent(snapshot, keywords = []) {
  const buttons = snapshot?.buttons || [];
  if (buttons.length === 0 || keywords.length === 0) {
    return { button: null, confidence: 0.0 };
  }

  const lowerKeywords = keywords.map((k) => k.toLowerCase());

  let bestCandidate = null;
  let highestScore = 0;

  for (const btn of buttons) {
    const btnText = (btn.text || '').toLowerCase().trim();
    let score = 0;

    for (const kw of lowerKeywords) {
      if (btnText === kw) {
        score += 1.0;
      } else if (btnText.includes(kw)) {
        score += 0.7;
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestCandidate = btn;
    }
  }

  const confidence = Math.min(1.0, highestScore);
  return {
    button: bestCandidate,
    confidence,
  };
}

/**
 * Finds the best matching input element candidate based on semantic label keywords.
 * @param {object} snapshot
 * @param {string[]} keywords - e.g. ['email', 'username', 'name', 'phone']
 * @returns {{ input: object|null, confidence: number }}
 */
function findInputByLabel(snapshot, keywords = []) {
  const inputs = snapshot?.inputs || [];
  if (inputs.length === 0 || keywords.length === 0) {
    return { input: null, confidence: 0.0 };
  }

  const lowerKeywords = keywords.map((k) => k.toLowerCase());

  let bestCandidate = null;
  let highestScore = 0;

  for (const input of inputs) {
    const placeholder = (input.placeholder || '').toLowerCase();
    const id = (input.id || '').toLowerCase();

    let score = 0;
    for (const kw of lowerKeywords) {
      if (placeholder.includes(kw) || id.includes(kw)) {
        score += 0.8;
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestCandidate = input;
    }
  }

  const confidence = Math.min(1.0, highestScore);
  return {
    input: bestCandidate,
    confidence,
  };
}

/**
 * Finds a file input element for uploads.
 * @param {object} snapshot
 * @returns {object|null}
 */
function findFileInput(snapshot) {
  const inputs = snapshot?.inputs || [];
  return inputs.find((i) => (i.type || '').toLowerCase() === 'file') || null;
}

module.exports = {
  classifyPage,
  findButtonByIntent,
  findInputByLabel,
  findFileInput,
};
