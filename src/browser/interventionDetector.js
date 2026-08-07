/**
 * Intervention Detector Subsystem
 * Analyzes active DOM snapshot, page content, elements, and URL for human intervention triggers:
 * Login, CAPTCHA, OTP, Cloudflare challenges, 2FA, OAuth screens, and Permission dialogs.
 */

'use strict';

/**
 * Analyzes active page DOM data or snapshot for intervention triggers.
 * @param {import('playwright').Page|object} pageOrSnapshot - Playwright Page object or snapshot
 * @returns {Promise<{ interventionDetected: boolean, category: string|null, confidence: number, reason: string|null, recommendation: string|null, requiresHuman: boolean, canResume: boolean }>}
 */
async function detect(pageOrSnapshot) {
  let url = '';
  let title = '';
  let bodyText = '';
  let hasPasswordInput = false;
  let hasCaptchaElement = false;
  let hasOtpInput = false;
  let hasCloudflareTitle = false;
  let hasOAuthTitle = false;

  // Case A: Playwright Page object passed
  if (pageOrSnapshot && typeof pageOrSnapshot.evaluate === 'function') {
    try {
      url = pageOrSnapshot.url() || '';
      title = (await pageOrSnapshot.title()) || '';

      const evalData = await pageOrSnapshot.evaluate(() => {
        function isVisible(el) {
          const s = window.getComputedStyle(el);
          return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
        }

        const text = (document.body?.innerText || '').toLowerCase();
        const hasPwd = Array.from(document.querySelectorAll('input[type="password"]')).some(isVisible);

        const hasCap = Array.from(document.querySelectorAll(
          '.g-recaptcha, .h-captcha, .cf-turnstile, iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], img[src*="captcha"], #captcha'
        )).some(isVisible);

        const hasOtp = Array.from(document.querySelectorAll('input')).some((el) => {
          if (!isVisible(el)) return false;
          const name = (el.name || '').toLowerCase();
          const id = (el.id || '').toLowerCase();
          const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase();
          const placeholder = (el.placeholder || '').toLowerCase();
          return name.includes('otp') || name.includes('2fa') || name.includes('code') ||
                 id.includes('otp') || id.includes('2fa') || id.includes('code') ||
                 autocomplete.includes('one-time-code') || placeholder.includes('code');
        });

        return { text: text.slice(0, 5000), hasPwd, hasCap, hasOtp };
      });

      bodyText = evalData.text;
      hasPasswordInput = evalData.hasPwd;
      hasCaptchaElement = evalData.hasCap;
      hasOtpInput = evalData.hasOtp;
    } catch (err) {
      // Ignore evaluation errors if page was navigating
    }
  } else if (pageOrSnapshot && pageOrSnapshot.page) {
    // Case B: Snapshot object passed
    title = pageOrSnapshot.page.title || '';
    url = pageOrSnapshot.page.url || '';
    bodyText = (pageOrSnapshot.pageText || '').toLowerCase();
    hasPasswordInput = (pageOrSnapshot.inputs || []).some((i) => i.type === 'password');
  }

  const titleLower = title.toLowerCase();
  const urlLower = url.toLowerCase();

  hasCloudflareTitle = titleLower.includes('just a moment') ||
                       titleLower.includes('checking your browser') ||
                       titleLower.includes('attention required!') ||
                       bodyText.includes('enable cookies and reload') ||
                       bodyText.includes('verify you are human');

  hasOAuthTitle = titleLower.includes('sign in with google') ||
                  titleLower.includes('authorize application') ||
                  titleLower.includes('sign in to your microsoft account') ||
                  urlLower.includes('accounts.google.com/o/oauth') ||
                  urlLower.includes('login.microsoftonline.com');

  // 1. CAPTCHA Detection
  if (hasCaptchaElement || bodyText.includes('verify you are human') || bodyText.includes('please solve the captcha')) {
    return {
      interventionDetected: true,
      category: 'CAPTCHA',
      confidence: 0.95,
      reason: 'CAPTCHA challenge detected on the page.',
      recommendation: 'Please solve the CAPTCHA in the visible browser window and invoke browser_resume.',
      requiresHuman: true,
      canResume: true,
    };
  }

  // 2. Cloudflare Anti-Bot Challenge
  if (hasCloudflareTitle) {
    return {
      interventionDetected: true,
      category: 'CLOUDFLARE',
      confidence: 0.95,
      reason: 'Cloudflare browser verification challenge active.',
      recommendation: 'Please complete the Cloudflare verification in the visible browser and invoke browser_resume.',
      requiresHuman: true,
      canResume: true,
    };
  }

  // 3. OTP / 2FA Verification
  if (hasOtpInput || bodyText.includes('enter the 6-digit code') || bodyText.includes('two-factor authentication') || bodyText.includes('enter verification code')) {
    return {
      interventionDetected: true,
      category: 'OTP',
      confidence: 0.90,
      reason: 'One-Time Password (OTP) or 2FA verification requested.',
      recommendation: 'Please enter your OTP/verification code in the browser and invoke browser_resume.',
      requiresHuman: true,
      canResume: true,
    };
  }

  // 4. OAuth Consent / Authorization Screen
  if (hasOAuthTitle || urlLower.includes('/oauth/authorize')) {
    return {
      interventionDetected: true,
      category: 'OAUTH',
      confidence: 0.90,
      reason: 'OAuth third-party account authorization screen detected.',
      recommendation: 'Please approve the OAuth authorization in the browser and invoke browser_resume.',
      requiresHuman: true,
      canResume: true,
    };
  }

  // 5. Login Required
  if (hasPasswordInput || bodyText.includes('enter your password') || titleLower.includes('sign in') || titleLower.includes('log in')) {
    return {
      interventionDetected: true,
      category: 'LOGIN_REQUIRED',
      confidence: 0.85,
      reason: 'Account authentication or login required.',
      recommendation: 'Please sign in to your account in the visible browser window and invoke browser_resume.',
      requiresHuman: true,
      canResume: true,
    };
  }

  // 6. Email / Phone Verification
  if (bodyText.includes('verify your email') || bodyText.includes('check your inbox') || bodyText.includes('verify your phone number')) {
    return {
      interventionDetected: true,
      category: 'EMAIL_VERIFICATION',
      confidence: 0.80,
      reason: 'Email or phone number verification requested.',
      recommendation: 'Please complete the verification link/code in your inbox or phone and invoke browser_resume.',
      requiresHuman: true,
      canResume: true,
    };
  }

  // No intervention detected
  return {
    interventionDetected: false,
    category: null,
    confidence: 0.0,
    reason: null,
    recommendation: null,
    requiresHuman: false,
    canResume: true,
  };
}

module.exports = {
  detect,
};
