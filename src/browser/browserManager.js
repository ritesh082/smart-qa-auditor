/**
 * Browser manager — creates and disposes of Playwright browser instances.
 * All browser tools share a single managed instance via this module.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { chromium, firefox, webkit } = require('playwright');
const logger = require('../utils/logger');
const browserProvider = require('./browserProvider');
const providerManager = require('../providers/providerManager');
const browserProfiles = require('./browserProfiles');

let browser        = null; // Browser instance (or null if persistent context)
let context        = null; // BrowserContext instance
let page           = null; // single active page shared across tools
let snapshot       = null; // latest Browser Snapshot from read()
let elementMap     = new Map(); // stable ID → { type, locator, text? }
const actionHistory = [];   // in-memory action log (max 100)

let currentBrowser = null; // Provider metadata { id, name, engine, executablePath, channel }
let currentProfile = null; // Profile name e.g. 'Default'
let isPersistent   = false; // true if persistent context in use

let isTracing    = false; // true if Playwright tracing is active
let currentTrace = null;  // active trace info: { name, outputDir, path, filename, startTime, options }
let lastTrace    = null;  // completed trace info: { name, outputDir, path, filename, startTime, stopTime, durationMs, sizeBytes }
let lastStorageState = null; // metadata of last saved/loaded storage state

let isRecordingVideo = false; // true if video recording is active
let currentVideo      = null;  // active video info: { name, outputDir, path, filename, startTime, backend }
let lastVideo         = null;  // completed video info: { name, outputDir, path, filename, startTime, stopTime, durationMs, sizeBytes, backend }
let lastInspectedElement = null; // metadata of last inspected element attributes
let lastCodeExecution    = null; // metadata of last code execution result
let lastRecoveredLocator = null; // metadata of last self-healing locator recovery
let lastAssertion        = null; // metadata of last assertion
const assertionHistory   = [];   // capped to max 100
const assertionStats     = { totalAssertions: 0, passedAssertions: 0, failedAssertions: 0, totalTimeMs: 0 };
let lastEvidence         = null; // metadata of last evidence folder
let evidenceCount        = 0;    // total evidence collections
let lastFailureId        = null; // failure deduplication key
const consoleLogs        = [];   // capped error & warning console logs
const networkErrors      = [];   // capped failed / 4xx / 5xx requests

const SUPPORTED_ASSERTIONS = [
  'text', 'visible', 'hidden', 'enabled', 'disabled',
  'checked', 'unchecked', 'value', 'url', 'title',
  'count', 'attribute', 'css',
];

const DYNAMIC_RETRY_ASSERTIONS = new Set([
  'text', 'visible', 'hidden', 'value', 'count', 'attribute', 'css',
]);

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

function recordAction(action, elementId, duration, result, meta = {}) {
  const isSuccess = result === 'success';
  let category = meta.category;
  if (!category) {
    if (isSuccess) {
      category = meta.recovered ? 'RECOVERED' : (meta.retryCount > 0 ? 'RETRY_SUCCESS' : 'SUCCESS');
    } else {
      category = meta.isValidationError ? 'ACTUAL_BUG' : 'TEMPORARY_TIMING_ISSUE';
    }
  }

  actionHistory.push({
    timestamp: new Date().toISOString(),
    action,
    elementId: elementId || null,
    duration,
    result,
    category,
    recovered: !!meta.recovered,
    retryCount: meta.retryCount || 0,
  });
  if (actionHistory.length > 100) {
    actionHistory.shift();
  }
}

function getActionHistory() {
  return [...actionHistory];
}

/**
 * Micro-recheck logic to prevent false positive timing failures during visibility & state checks.
 */
async function checkElementStateWithMicroRecheck(locator, stateCheck = 'visible', timeoutMs = 500) {
  if (!locator) return false;
  if (stateCheck === 'visible') {
    let ok = await locator.isVisible().catch(() => false);
    if (!ok) {
      await locator.waitFor({ state: 'visible', timeout: timeoutMs }).catch(() => {});
      ok = await locator.isVisible().catch(() => false);
    }
    return ok;
  }
  if (stateCheck === 'enabled') {
    let ok = await locator.isEnabled().catch(() => false);
    if (!ok) {
      await locator.waitFor({ state: 'attached', timeout: timeoutMs }).catch(() => {});
      ok = await locator.isEnabled().catch(() => false);
    }
    return ok;
  }
  if (stateCheck === 'editable') {
    let ok = await locator.isEditable().catch(() => false);
    if (!ok) {
      await locator.waitFor({ state: 'attached', timeout: timeoutMs }).catch(() => {});
      ok = await locator.isEditable().catch(() => false);
    }
    return ok;
  }
  return false;
}

/**
 * Re-locates a stale Playwright element reference from elementMap metadata once.
 */
function recoverStaleElementLocator(id) {
  const entry = elementMap.get(id);
  if (!entry || !page || page.isClosed()) return null;
  const selector = SELECTORS[entry.type];
  if (!selector) return null;
  const freshLocator = page.locator(selector).nth(entry._idx ?? 0);
  entry.locator = freshLocator;
  elementMap.set(id, entry);
  return freshLocator;
}

/**
 * Adaptive waiting strategy.
 * Automatically chooses optimal wait strategy: domcontentloaded -> load -> networkidle (with safe fallback).
 */
async function adaptiveWait(options = {}) {
  if (!page || page.isClosed()) {
    throw new ValidationError('No page available.');
  }
  const t0 = Date.now();
  const baseTimeout = options.timeout || 5000;
  let achievedState = 'domcontentloaded';

  try {
    await page.waitForLoadState('domcontentloaded', { timeout: Math.min(baseTimeout, 3000) });
  } catch (_) {}

  try {
    await page.waitForLoadState('load', { timeout: Math.min(baseTimeout, 3000) });
    achievedState = 'load';
  } catch (_) {}

  try {
    await page.waitForLoadState('networkidle', { timeout: 1500 });
    achievedState = 'networkidle';
  } catch (_) {}

  const elapsed = Date.now() - t0;
  logger.info(`adaptiveWait complete in ${elapsed}ms (state: ${achievedState})`);
  return { state: achievedState, elapsed };
}

// Base selectors — must match page.evaluate() queries in read()
const SELECTORS = {
  button: 'button,[role="button"],input[type="button"],input[type="submit"]',
  input:  'input,textarea,select',
  link:   'a[href]',
  form:   'form',
};

// ── State ──────────────────────────────────────────────────────────────────
// Tracks observable browser metadata. Never exposes Playwright objects.

const DEFAULT_STATE = Object.freeze({
  browserRunning:     false,
  pageOpen:           false,
  pageLoaded:         false,
  currentUrl:         null,
  currentTitle:       null,
  lastNavigationTime: null,
  lastReadTime:       null,
  paused:             false,
  pauseReason:        null,
  pauseTime:          null,
});

let state = { ...DEFAULT_STATE };

/**
 * Returns true if the environment explicitly requested headless execution.
 * Default is false (visible mode for Human-in-the-Loop automation).
 * @returns {boolean}
 */
function isHeadless() {
  return process.env.BROWSER_HEADLESS === 'true';
}

/**
 * Returns the human-readable browser mode: 'headless' or 'visible'.
 * @returns {'headless' | 'visible'}
 */
function getBrowserMode() {
  return isHeadless() ? 'headless' : 'visible';
}

/**
 * Returns true when a browser instance is already running.
 * @returns {boolean}
 */
function isRunning() {
  return state.browserRunning;
}

/**
 * Returns metadata of current browser provider.
 * @returns {{ id: string, name: string, engine: string, executablePath: string|null }}
 */
function getCurrentBrowser() {
  return currentBrowser || browserProvider.getDefaultBrowser();
}

/**
 * Returns current profile name.
 * @returns {string}
 */
function getCurrentProfile() {
  return currentProfile || 'Default';
}

/**
 * Returns the active Playwright page object.
 * @returns {import('playwright').Page|null}
 */
function getPage() {
  return page;
}

/**
 * Updates pause state flags.
 * @param {boolean} paused
 * @param {string|null} [reason=null]
 */
async function setPaused(paused, reason = null) {
  state.paused = !!paused;
  state.pauseReason = paused ? reason : null;
  state.pauseTime = paused ? new Date().toISOString() : null;
}

/**
 * Returns a safe, shallow copy of the current browser state.
 * No Playwright objects are included.
 * @returns {{ browserRunning, pageOpen, pageLoaded, currentUrl, currentTitle, lastNavigationTime, lastReadTime, browserMode, currentBrowser, browserExecutable, currentProfile, persistentSession }}
 */
function getState() {
  const cb = getCurrentBrowser();
  const avgTime = assertionStats.totalAssertions > 0
    ? Math.round(assertionStats.totalTimeMs / assertionStats.totalAssertions)
    : 0;

  return {
    ...state,
    browserMode: getBrowserMode(),
    currentBrowser: cb.id,
    browserExecutable: cb.executablePath,
    currentProfile: getCurrentProfile(),
    persistentSession: isPersistent,
    tracingActive: isTracing,
    currentTrace: currentTrace ? { ...currentTrace } : null,
    lastTrace: lastTrace ? { ...lastTrace } : null,
    lastStorageState: lastStorageState ? { ...lastStorageState } : null,
    videoRecordingActive: isRecordingVideo,
    currentVideo: currentVideo ? { ...currentVideo } : null,
    lastVideo: lastVideo ? { ...lastVideo } : null,
    lastInspectedElement: lastInspectedElement ? { ...lastInspectedElement } : null,
    lastCodeExecution: lastCodeExecution ? { ...lastCodeExecution } : null,
    lastRecoveredLocator: lastRecoveredLocator ? { ...lastRecoveredLocator } : null,
    lastAssertion: lastAssertion ? { ...lastAssertion } : null,
    assertionHistory: [...assertionHistory],
    assertionStatistics: {
      totalAssertions: assertionStats.totalAssertions,
      passedAssertions: assertionStats.passedAssertions,
      failedAssertions: assertionStats.failedAssertions,
      averageExecutionTimeMs: avgTime,
    },
    lastEvidence: lastEvidence ? { ...lastEvidence } : null,
    evidenceCount,
    activeProvider: providerManager.getActiveProviderName(),
    lastProviderCall: providerManager.getLastCall(),
    providerHistory: providerManager.getHistory(),
    providerStatistics: providerManager.getStatistics(),
  };
}

/**
 * Launches the requested browser and profile.
 * Supports persistent contexts for user profiles and reuses running browser instances.
 * @param {{ browser?: string, profile?: string, headless?: boolean, reuseExisting?: boolean }} [options={}]
 * @returns {Promise<void>}
 */
async function launch(options = {}) {
  // 1. Browser reuse check
  if ((browser || context) && options.reuseExisting !== false) {
    logger.info(`Reusing existing running browser instance (${getCurrentBrowser().name})`);
    return;
  }

  // 2. Resolve browser provider & options
  const requestedBrowser = options.browser || 'default';
  const provider = browserProvider.getProvider(requestedBrowser);
  currentBrowser = provider;

  const profileName = options.profile || 'Default';
  currentProfile = profileName;

  const headlessMode = typeof options.headless === 'boolean' ? options.headless : isHeadless();

  // 3. Resolve Playwright engine
  const pwEngine = provider.engine === 'firefox' ? firefox : chromium;

  // 4. If explicit profile requested, attempt persistent launch
  if (options.profile) {
    const { userDataDir } = browserProfiles.getProfilePath(provider.id, profileName);
    const lockCheck = browserProfiles.isProfileLocked(userDataDir);

    if (!lockCheck.isLocked) {
      logger.info(`Launching ${provider.name} (profile: ${profileName}, mode: ${headlessMode ? 'headless' : 'visible'})...`);

      try {
        const launchArgs = [`--profile-directory=${profileName}`];
        const persistentOptions = {
          headless: headlessMode,
          viewport: { width: 1280, height: 800 },
          args: launchArgs,
        };

        if (provider.executablePath) {
          persistentOptions.executablePath = provider.executablePath;
        } else if (provider.channel) {
          persistentOptions.channel = provider.channel;
        }

        context = await pwEngine.launchPersistentContext(userDataDir, persistentOptions);
        isPersistent = true;
        browser = null;

        const pages = context.pages();
        page = pages.length > 0 ? pages[0] : null;

        state.browserRunning = true;
        state.pageOpen = false;
        logger.info(`${provider.name} launched successfully with persistent profile "${profileName}".`);
        return;
      } catch (err) {
        logger.warn(`Persistent profile launch failed for ${provider.name} (${err.message}). Falling back to standard launch...`);
      }
    } else {
      logger.warn(`Browser profile "${profileName}" for ${provider.name} is currently locked by another process (${path.basename(lockCheck.lockFile)}). Falling back to standard launch...`);
    }
  }

  // 5. Standard launch (fast, reliable fallback)
  logger.info(`Launching ${provider.name} (mode: ${headlessMode ? 'headless' : 'visible'})...`);
  const stdOptions = {
    headless: headlessMode,
  };
  if (provider.channel) {
    stdOptions.channel = provider.channel;
  }

  browser = await pwEngine.launch(stdOptions);
  isPersistent = false;
  context = null;
  page = null;

  state.browserRunning = true;
  state.pageOpen = false;
  logger.info(`${provider.name} launched successfully via standard launch.`);
}

/**
 * Returns the active browser context, creating it (and browser if needed).
 * @returns {Promise<import('playwright').BrowserContext>}
 */
async function getContext(options = {}) {
  if (!context && !browser) {
    await launch(options);
  }

  if (!context && browser) {
    const ctxOptions = {
      viewport: { width: 1280, height: 800 },
    };
    if (options.storageState || options.storageStatePath) {
      ctxOptions.storageState = options.storageState || options.storageStatePath;
    }
    if (options.recordVideoDir || options.recordVideo) {
      ctxOptions.recordVideo = {
        dir: options.recordVideoDir || options.recordVideo,
        size: { width: 1280, height: 800 },
      };
    }
    context = await browser.newContext(ctxOptions);
    logger.info('Browser context created');
  }

  return context;
}

/**
 * Opens a new page in the managed context.
 * @returns {Promise<import('playwright').Page>}
 */
async function newPage() {
  const ctx = await getContext();
  const newPg = await ctx.newPage();
  page = newPg;
  state.pageOpen = true;
  attachPageEventListeners(page);
  logger.info('New page created');
  return newPg;
}

/**
 * Navigates the active page to the given URL.
 * Creates the page (and browser/context) if not already open.
 * @param {string} url
 * @returns {Promise<{ title: string, url: string }>}
 */
async function goto(url, options = {}) {
  if (!page || page.isClosed()) {
    page = await newPage();
    attachPageEventListeners(page);
  }

  let attempt = 0;
  const maxRetries = 1;
  let lastError = null;

  while (attempt <= maxRetries) {
    try {
      const timeout = (options.timeout || 10000) * (attempt > 0 ? 1.5 : 1.0);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
      await adaptiveWait({ timeout: 5000 }).catch(() => {});
      break;
    } catch (err) {
      lastError = err;
      attempt++;
      if (attempt > maxRetries) {
        logger.error(`goto(${url}) failed after retry: ${err.message}`);
        throw lastError;
      }
      logger.warn(`Retrying goto(${url}) with adaptive wait and timeout escalation...`);
    }
  }

  logger.info(`Navigated to ${url}`);

  const title    = await page.title();
  const finalUrl = page.url();

  state.browserRunning     = true;
  state.pageOpen           = true;
  state.pageLoaded         = true;
  state.currentUrl         = finalUrl;
  state.currentTitle       = title;
  state.lastNavigationTime = new Date().toISOString();

  // Navigation invalidates the previous snapshot
  snapshot = null;
  elementMap.clear();

  return { title, url: finalUrl };
}

/**
 * Captures a structured Browser Snapshot and rebuilds the element map.
 * The _idx field tracks each element's position in the full querySelectorAll
 * result so Playwright can re-locate it with locator.nth(_idx) later.
 * @returns {Promise<{ page, state, headings, buttons, inputs, links, forms, pageText, timestamp }>}
 */
async function read() {
  if (!page || page.isClosed()) {
    throw new Error('No page available.');
  }

  const title = await page.title();
  const url   = page.url();

  const raw = await page.evaluate(() => {
    function visible(el) {
      const s = window.getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    }
    function makeId(prefix, n) {
      return `${prefix}_${String(n).padStart(3, '0')}`;
    }

    const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
      .filter(visible)
      .map(el => ({ level: el.tagName.toLowerCase(), text: el.innerText.trim() }))
      .filter(h => h.text);

    const allButtons = Array.from(
      document.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"]')
    );
    const buttons = allButtons
      .filter(visible)
      .map((el, i) => ({
        _idx:     allButtons.indexOf(el),
        id:       makeId('BTN', i + 1),
        text:     (el.innerText || el.value || '').trim(),
        disabled: !!el.disabled,
      }))
      .filter(b => b.text);

    const allInputs = Array.from(document.querySelectorAll('input,textarea,select'));
    const inputs = allInputs
      .filter(el => el.type !== 'hidden' && visible(el))
      .map((el, i) => ({
        _idx:        allInputs.indexOf(el),
        id:          makeId('INPUT', i + 1),
        type:        el.type || el.tagName.toLowerCase(),
        name:        el.name || '',
        placeholder: el.placeholder || '',
      }));

    const allLinks = Array.from(document.querySelectorAll('a[href]'));
    const links = allLinks
      .map((el, i) => ({ _idx: i, id: makeId('LINK', i + 1), text: el.innerText.trim(), href: el.href }))
      .filter(l => l.text && l.href)
      .slice(0, 50);

    const allForms = Array.from(document.querySelectorAll('form'));
    const forms = allForms
      .filter(visible)
      .map((el, i) => ({
        _idx:   allForms.indexOf(el),
        id:     makeId('FORM', i + 1),
        action: el.action || '',
        method: (el.method || 'get').toLowerCase(),
      }));

    const seen = new Set();
    const pageText = (document.body.innerText || '')
      .split('\n')
      .map(l => l.replace(/\s+/g, ' ').trim())
      .filter(l => l && !seen.has(l) && seen.add(l))
      .join(' ')
      .slice(0, 5000);

    return { headings, buttons, inputs, links, forms, pageText };
  });

  // Build element map in Node.js land: stable ID → Playwright locator
  elementMap.clear();
  for (const btn of raw.buttons) {
    elementMap.set(btn.id, { type: 'button', locator: page.locator(SELECTORS.button).nth(btn._idx), text: btn.text, _idx: btn._idx });
  }
  for (const inp of raw.inputs) {
    elementMap.set(inp.id, { type: 'input',  locator: page.locator(SELECTORS.input).nth(inp._idx), _idx: inp._idx });
  }
  for (const lnk of raw.links) {
    elementMap.set(lnk.id, { type: 'link',   locator: page.locator(SELECTORS.link).nth(lnk._idx),  text: lnk.text, _idx: lnk._idx });
  }
  for (const frm of raw.forms) {
    elementMap.set(frm.id, { type: 'form',   locator: page.locator(SELECTORS.form).nth(frm._idx), _idx: frm._idx });
  }

  state.lastReadTime = new Date().toISOString();

  // Strip internal _idx before building the clean public snapshot
  const strip = arr => arr.map(({ _idx, ...rest }) => rest);

  snapshot = {
    page:      { title, url },
    state:     getState(),
    headings:  raw.headings,
    buttons:   strip(raw.buttons),
    inputs:    strip(raw.inputs),
    links:     strip(raw.links),
    forms:     strip(raw.forms),
    pageText:  raw.pageText,
    timestamp: state.lastReadTime,
  };

  return snapshot;
}

/**
 * Finds an element in the latest snapshot by stable ID.
 * Uses the cached element map — does NOT re-read the DOM.
 * @param {string} id - e.g. "BTN_001"
 * @returns {Promise<{ id, type, text, visible, enabled }>}
 */
async function find(id) {
  if (!snapshot)         throw new Error('No snapshot available. Call browser.read() first.');
  const entry = elementMap.get(id);
  if (!entry)            throw new Error(`Element "${id}" not found. Call browser.read() to refresh.`);

  const locator = entry.locator;
  const [isVis, isEn] = await Promise.all([
    locator.isVisible().catch(() => false),
    locator.isEnabled().catch(() => false),
  ]);
  const text = entry.text ?? (await locator.textContent().catch(() => '')).trim();

  logger.info(`find(${id}) — visible:${isVis} enabled:${isEn}`);
  return { id, type: entry.type, text, visible: isVis, enabled: isEn };
}

/**
 * Clicks an element by stable ID.
 * Validates visibility and enabled state, scrolls into view, clicks with retry up to 2 times,
 * then waits for any navigation to settle.
 * Invalidates snapshot after click (DOM may have changed).
 * @param {string} id
 * @returns {Promise<{ id, url, title }>}
 */
async function click(id) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('click', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('click', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('No page available.');
  }
  if (!snapshot) {
    recordAction('click', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('No snapshot available. Call browser.read() first.');
  }
  let entry = elementMap.get(id);
  if (!entry) {
    recordAction('click', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" not found in snapshot.`);
  }

  // False positive reduction: Micro-recheck element state with grace period
  let isVis = await checkElementStateWithMicroRecheck(entry.locator, 'visible', 500);
  let isEn  = await checkElementStateWithMicroRecheck(entry.locator, 'enabled', 500);

  if (!isVis) {
    recordAction('click', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" is not visible.`);
  }
  if (!isEn) {
    recordAction('click', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" is disabled.`);
  }

  let attempt = 0;
  const maxRetries = 2;
  let lastError = null;
  let isRecovered = false;

  while (attempt <= maxRetries) {
    try {
      if (attempt > 0) {
        logger.warn(`Retrying click(${id}), attempt ${attempt} of ${maxRetries}`);
        // Automatic stale element recovery
        recoverStaleElementLocator(id);
        entry = elementMap.get(id);
        isRecovered = true;
      }

      const activeLocator = entry.locator;
      const timeoutMs = 3000 * Math.min(attempt + 1, 3); // Safe timeout escalation

      await activeLocator.scrollIntoViewIfNeeded({ timeout: timeoutMs }).catch(() => {});
      await activeLocator.click({ timeout: timeoutMs });

      // Adaptive navigation stabilization
      await adaptiveWait({ timeout: 3000 }).catch(() => {});

      const url   = page.url();
      const title = await page.title();
      state.currentUrl   = url;
      state.currentTitle = title;

      // Invalidate snapshot — DOM may have changed
      snapshot = null;
      elementMap.clear();

      const elapsed = Date.now() - t0;
      logger.info(`click(${id}) done in ${elapsed}ms — url: ${url}${attempt > 0 ? ` (retries: ${attempt})` : ''}`);
      recordAction('click', id, elapsed, 'success', { recovered: isRecovered, retryCount: attempt });
      return { id, url, title };
    } catch (err) {
      lastError = err;
      if (err instanceof ValidationError) {
        break;
      }
      attempt++;
      if (attempt > maxRetries) {
        logger.error(`click(${id}) failed after ${maxRetries} retries: ${err.message}`);
      }
    }
  }

  const elapsed = Date.now() - t0;
  recordAction('click', id, elapsed, 'failure', { isValidationError: false, retryCount: attempt });
  throw lastError;
}

/**
 * Types text into an input by stable ID. Clears existing value first.
 * @param {string} id
 * @param {string} text
 * @returns {Promise<{ id, text }>}
 */
async function type(id, text) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('No page available.');
  }
  if (!snapshot) {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('No snapshot available. Call browser.read() first.');
  }
  let entry = elementMap.get(id);
  if (!entry) {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" not found in snapshot.`);
  }
  if (entry.type !== 'input') {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" is not a typeable input.`);
  }

  let isVis = await checkElementStateWithMicroRecheck(entry.locator, 'visible', 500);
  let isEd  = await checkElementStateWithMicroRecheck(entry.locator, 'editable', 500);

  if (!isVis) {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" is not visible.`);
  }
  if (!isEd) {
    recordAction('type', id, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError(`Element "${id}" is not editable.`);
  }

  let attempt = 0;
  const maxRetries = 1;
  let lastError = null;
  let isRecovered = false;

  while (attempt <= maxRetries) {
    try {
      if (attempt > 0) {
        logger.warn(`Retrying type(${id}), attempt ${attempt} of ${maxRetries}`);
        recoverStaleElementLocator(id);
        entry = elementMap.get(id);
        isRecovered = true;
      }
      const activeLocator = entry.locator;
      const timeoutMs = 3000 * (attempt + 1);

      await activeLocator.scrollIntoViewIfNeeded({ timeout: timeoutMs }).catch(() => {});
      await activeLocator.fill(text, { timeout: timeoutMs });

      const elapsed = Date.now() - t0;
      logger.info(`type(${id}) done in ${elapsed}ms${attempt > 0 ? ` (retries: ${attempt})` : ''}`);
      recordAction('type', id, elapsed, 'success', { recovered: isRecovered, retryCount: attempt });
      return { id, text };
    } catch (err) {
      lastError = err;
      if (err instanceof ValidationError) {
        break;
      }
      attempt++;
      if (attempt > maxRetries) {
        logger.error(`type(${id}) failed after ${maxRetries} retry: ${err.message}`);
      }
    }
  }

  const elapsed = Date.now() - t0;
  recordAction('type', id, elapsed, 'failure', { isValidationError: false, retryCount: attempt });
  throw lastError;
}

/**
 * Waits for a duration (ms), navigation, or a specific load state.
 * Supports adaptive wait options.
 * @param {{ ms?: number, navigation?: boolean, loadState?: string, timeout?: number, adaptive?: boolean }} options
 * @returns {Promise<{ elapsed: number }>}
 */
async function wait(options = {}) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('wait', null, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('wait', null, Date.now() - t0, 'failure', { isValidationError: true });
    throw new ValidationError('No page available.');
  }

  try {
    if (typeof options.ms === 'number') {
      await page.waitForTimeout(options.ms);
      logger.info(`Waited ${options.ms}ms`);
    } else if (options.adaptive) {
      await adaptiveWait(options);
    } else if (options.navigation) {
      await adaptiveWait({ timeout: options.timeout || 10000 });
      logger.info('Waited for navigation/load (adaptive)');
    } else if (options.loadState) {
      await page.waitForLoadState(options.loadState, { timeout: options.timeout || 10000 }).catch(async () => {
        await page.waitForLoadState('domcontentloaded', { timeout: 3000 }).catch(() => {});
      });
      logger.info(`Waited for loadState: ${options.loadState}`);
    }

    const elapsed = Date.now() - t0;
    logger.info(`wait() complete in ${elapsed}ms`);
    recordAction('wait', null, elapsed, 'success');
    return { elapsed };
  } catch (err) {
    const elapsed = Date.now() - t0;
    logger.error(`wait() failed in ${elapsed}ms: ${err.message}`);
    recordAction('wait', null, elapsed, 'failure', { isValidationError: false });
    throw err;
  }
}

async function waitForNavigation(options = {}) {
  return wait({ navigation: true, ...options });
}

async function waitForLoadState(loadState, options = {}) {
  return wait({ loadState, ...options });
}

/**
 * Pauses browser workflow and prompts human user.
 * Captures state, URL, title, snapshot, and screenshot without destroying browser or element map.
 * @param {{ reason: string, question: string }} options
 */
async function askHuman(options = {}) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('askHuman', null, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('askHuman', null, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }

  const reason = options.reason || 'Human intervention requested';
  const question = options.question || 'Please review and press Continue.';

  // Play system buzzer beep
  try {
    process.stderr.write('\x07');
  } catch (_) {}

  logger.warn(`HUMAN INTERVENTION REQUIRED — Reason: ${reason} | Question: ${question}`);

  // Ensure screenshots directory exists
  const screenshotsDir = path.resolve(__dirname, '../../screenshots');
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const screenshotFilename = `screenshot_${timestampStr}.png`;
  const screenshotPath = path.join(screenshotsDir, screenshotFilename);

  await page.screenshot({ path: screenshotPath, fullPage: true });
  logger.info(`Screenshot captured and saved to ${screenshotPath}`);

  state.paused = true;
  state.pauseReason = reason;
  state.pauseTime = new Date().toISOString();

  const currentUrl = page.url();
  const currentTitle = await page.title();
  state.currentUrl = currentUrl;
  state.currentTitle = currentTitle;

  const elapsed = Date.now() - t0;
  recordAction('askHuman', null, elapsed, 'success');

  return {
    success: true,
    paused: true,
    reason,
    question,
    screenshotPath,
    currentUrl,
    currentTitle,
  };
}

/**
 * Resumes paused browser workflow.
 */
async function resume() {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('resume', null, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('resume', null, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }

  state.paused = false;
  state.pauseReason = null;
  state.pauseTime = null;

  logger.info('Workflow resumed from human pause.');
  const elapsed = Date.now() - t0;
  recordAction('resume', null, elapsed, 'success');

  return {
    success: true,
    paused: false,
    message: 'Workflow resumed.',
  };
}

/**
 * Uploads a file to an <input type="file"> element by stable ID.
 * @param {string} id
 * @param {string} filePath
 */
async function upload(id, filePath) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('upload', id, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('upload', id, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }
  if (!snapshot) {
    recordAction('upload', id, Date.now() - t0, 'failure');
    throw new ValidationError('No snapshot available. Call browser.read() first.');
  }

  const entry = elementMap.get(id);
  if (!entry) {
    recordAction('upload', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" not found in snapshot.`);
  }

  if (!fs.existsSync(filePath)) {
    recordAction('upload', id, Date.now() - t0, 'failure');
    throw new ValidationError(`File not found at path "${filePath}".`);
  }

  const locator = entry.locator;
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await locator.setInputFiles(filePath);

  const elapsed = Date.now() - t0;
  logger.info(`upload(${id}) file "${filePath}" complete in ${elapsed}ms`);
  recordAction('upload', id, elapsed, 'success');

  return {
    success: true,
    id,
    filePath,
    message: 'File uploaded.',
  };
}

/**
 * Waits for a file download and saves it into the downloads/ directory.
 * @param {Function | { trigger?: Function, timeout?: number }} triggerFnOrOptions
 */
async function download(triggerFnOrOptions = {}) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('download', null, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('download', null, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }

  let options = {};
  let triggerFn = null;
  if (typeof triggerFnOrOptions === 'function') {
    triggerFn = triggerFnOrOptions;
  } else if (typeof triggerFnOrOptions === 'object' && triggerFnOrOptions !== null) {
    options = triggerFnOrOptions;
    if (typeof options.trigger === 'function') {
      triggerFn = options.trigger;
    }
  }

  const downloadsDir = path.resolve(__dirname, '../../downloads');
  if (!fs.existsSync(downloadsDir)) {
    fs.mkdirSync(downloadsDir, { recursive: true });
  }

  const downloadPromise = page.waitForEvent('download', { timeout: options.timeout || 30000 });

  if (triggerFn) {
    await triggerFn();
  }

  const dl = await downloadPromise;
  const filename = dl.suggestedFilename();
  const savePath = path.join(downloadsDir, filename);
  await dl.saveAs(savePath);

  const stats = fs.statSync(savePath);
  const elapsed = Date.now() - t0;

  logger.info(`download complete — file: "${filename}" saved to ${savePath} (${stats.size} bytes) in ${elapsed}ms`);
  recordAction('download', null, elapsed, 'success');

  return {
    filename,
    path: savePath,
    size: stats.size,
  };
}

/**
 * Starts Playwright execution trace recording on active context.
 * Gracefully handles cases where tracing is already active or context needs creation.
 * @param {{ name?: string, outputDir?: string, screenshots?: boolean, snapshots?: boolean, sources?: boolean, title?: string }} [options={}]
 * @returns {Promise<{ success: boolean, active: boolean, message: string, trace: object }>}
 */
async function startTrace(options = {}) {
  if (isTracing && currentTrace) {
    logger.warn('startTrace() called but tracing is already active.');
    return {
      success: true,
      active: true,
      message: 'Tracing is already active.',
      trace: { ...currentTrace },
    };
  }

  const ctx = await getContext();
  if (!ctx) {
    throw new ValidationError('Failed to acquire browser context for tracing.');
  }

  const name = options.name || 'trace';
  const outputDir = options.outputDir || options.dir || path.resolve(__dirname, '../../traces');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `trace_${name}_${timestampStr}.zip`;
  const targetPath = path.join(outputDir, filename);

  const startOptions = {
    screenshots: options.screenshots !== false,
    snapshots: options.snapshots !== false,
    sources: options.sources !== false,
    title: options.title || name,
  };

  await ctx.tracing.start(startOptions);

  isTracing = true;
  currentTrace = {
    name,
    outputDir,
    path: targetPath,
    filename,
    startTime: new Date().toISOString(),
    startOptions,
  };

  logger.info(`Tracing started: ${targetPath}`);
  return {
    success: true,
    active: true,
    message: 'Tracing started successfully.',
    trace: { ...currentTrace },
  };
}

/**
 * Stops Playwright execution trace recording and flushes trace zip archive.
 * Gracefully handles cases where tracing is not active.
 * @param {{ path?: string }} [options={}]
 * @returns {Promise<{ success: boolean, active: boolean, message: string, trace?: object }>}
 */
async function stopTrace(options = {}) {
  if (!isTracing || !context) {
    logger.warn('stopTrace() called but tracing is not active.');
    return {
      success: false,
      active: false,
      message: 'Tracing is not active.',
    };
  }

  const traceInfo = currentTrace;
  const targetPath = options.path || traceInfo.path;
  const targetDir = path.dirname(targetPath);

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  await context.tracing.stop({ path: targetPath });

  isTracing = false;
  currentTrace = null;

  const stopTime = new Date().toISOString();
  let sizeBytes = 0;
  if (fs.existsSync(targetPath)) {
    const stats = fs.statSync(targetPath);
    sizeBytes = stats.size;
  }

  const durationMs = traceInfo ? Date.now() - new Date(traceInfo.startTime).getTime() : 0;

  lastTrace = {
    ...traceInfo,
    path: targetPath,
    filename: path.basename(targetPath),
    stopTime,
    durationMs,
    sizeBytes,
  };

  logger.info(`Tracing stopped and saved to ${targetPath} (${sizeBytes} bytes)`);
  return {
    success: true,
    active: false,
    message: 'Tracing stopped successfully.',
    trace: { ...lastTrace },
  };
}

/**
 * Saves current browser storage state (cookies, localStorage, and best-effort sessionStorage).
 * Uses Playwright native context.storageState() as primary mechanism.
 * @param {{ name?: string, path?: string, outputDir?: string, dir?: string }} [options={}]
 * @returns {Promise<{ success: boolean, path: string, filename: string, cookiesCount: number, localStorageOriginsCount: number, sizeBytes: number, timestamp: string }>}
 */
async function saveStorageState(options = {}) {
  const ctx = await getContext();
  if (!ctx) {
    throw new ValidationError('No active browser context for storage state save.');
  }

  const name = options.name || 'default';
  const outputDir = options.outputDir || options.dir || path.resolve(__dirname, '../../storage');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  let targetPath = options.path;
  if (!targetPath) {
    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `storage_state_${name}_${timestampStr}.json`;
    targetPath = path.join(outputDir, filename);
  } else {
    const targetDir = path.dirname(targetPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
  }

  const stateData = await ctx.storageState({ path: targetPath });

  // Best-effort localStorage & sessionStorage capture if page is active
  if (page && !page.isClosed()) {
    try {
      const localItems = await page.evaluate(() => {
        const items = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k !== null) {
            items.push({ name: k, value: localStorage.getItem(k) });
          }
        }
        return items;
      }).catch(() => []);

      const sessionItems = await page.evaluate(() => {
        const items = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k !== null) {
            items.push({ name: k, value: sessionStorage.getItem(k) });
          }
        }
        return items;
      }).catch(() => []);

      if ((localItems && localItems.length > 0) || (sessionItems && sessionItems.length > 0)) {
        let origin = 'null';
        try {
          origin = page.url() && page.url() !== 'about:blank' ? new URL(page.url()).origin : 'null';
        } catch (_) {}

        if (!stateData.origins) stateData.origins = [];
        let originEntry = stateData.origins.find(o => o.origin === origin || (origin === 'null' && o.origin === 'null'));
        if (!originEntry) {
          originEntry = { origin, localStorage: [], sessionStorage: [] };
          stateData.origins.push(originEntry);
        }
        if (localItems && localItems.length > 0) {
          originEntry.localStorage = localItems;
        }
        if (sessionItems && sessionItems.length > 0) {
          originEntry.sessionStorage = sessionItems;
        }
        fs.writeFileSync(targetPath, JSON.stringify(stateData, null, 2), 'utf-8');
      }
    } catch (_) {}
  }

  const stats = fs.statSync(targetPath);
  const cookiesCount = stateData.cookies ? stateData.cookies.length : 0;
  const localStorageOriginsCount = stateData.origins ? stateData.origins.length : 0;

  lastStorageState = {
    path: targetPath,
    filename: path.basename(targetPath),
    cookiesCount,
    localStorageOriginsCount,
    sizeBytes: stats.size,
    timestamp: new Date().toISOString(),
  };

  logger.info(`Storage state saved to ${targetPath} (${cookiesCount} cookies, ${stats.size} bytes)`);
  return {
    success: true,
    path: targetPath,
    filename: path.basename(targetPath),
    cookiesCount,
    localStorageOriginsCount,
    sizeBytes: stats.size,
    timestamp: lastStorageState.timestamp,
  };
}

/**
 * Restores browser storage state (cookies, localStorage, best-effort sessionStorage) into context.
 * Gracefully handles missing state files.
 * @param {{ path?: string, filename?: string, dir?: string } | string} [options={}]
 * @returns {Promise<{ success: boolean, loaded: boolean, message: string, path?: string, cookiesCount?: number }>}
 */
async function loadStorageState(options = {}) {
  let targetPath = typeof options === 'string' ? options : (options.path || options.filename);
  const outputDir = (typeof options === 'object' && options !== null) ? (options.outputDir || options.dir) : null;
  const resolvedDir = outputDir || path.resolve(__dirname, '../../storage');

  if (!targetPath && lastStorageState) {
    targetPath = lastStorageState.path;
  }

  if (!targetPath) {
    logger.warn('loadStorageState() called but no storage state path provided.');
    return {
      success: false,
      loaded: false,
      message: 'No storage state path specified.',
    };
  }

  if (!path.isAbsolute(targetPath) && !fs.existsSync(targetPath)) {
    targetPath = path.join(resolvedDir, targetPath);
  }

  if (!fs.existsSync(targetPath)) {
    logger.warn(`loadStorageState() file not found: ${targetPath}`);
    return {
      success: false,
      loaded: false,
      message: `Storage state file not found at path "${targetPath}".`,
    };
  }

  const ctx = await getContext();
  if (!ctx) {
    throw new ValidationError('Failed to acquire browser context for storage load.');
  }

  const raw = fs.readFileSync(targetPath, 'utf-8');
  const stateData = JSON.parse(raw);

  // 1. Native Playwright addCookies
  if (stateData.cookies && Array.isArray(stateData.cookies) && stateData.cookies.length > 0) {
    await ctx.addCookies(stateData.cookies);
  }

  // 2. Best-effort localStorage & sessionStorage restoration
  if (stateData.origins && Array.isArray(stateData.origins) && stateData.origins.length > 0) {
    await ctx.addInitScript((origins) => {
      try {
        for (const entry of origins) {
          if (Array.isArray(entry.localStorage)) {
            for (const item of entry.localStorage) {
              try { localStorage.setItem(item.name, item.value); } catch (_) {}
            }
          }
          if (Array.isArray(entry.sessionStorage)) {
            for (const item of entry.sessionStorage) {
              try { sessionStorage.setItem(item.name, item.value); } catch (_) {}
            }
          }
        }
      } catch (_) {}
    }, stateData.origins).catch(() => {});

    if (page && !page.isClosed()) {
      await page.evaluate((origins) => {
        try {
          for (const entry of origins) {
            if (Array.isArray(entry.localStorage)) {
              for (const item of entry.localStorage) {
                try { localStorage.setItem(item.name, item.value); } catch (_) {}
              }
            }
            if (Array.isArray(entry.sessionStorage)) {
              for (const item of entry.sessionStorage) {
                try { sessionStorage.setItem(item.name, item.value); } catch (_) {}
              }
            }
          }
        } catch (_) {}
      }, stateData.origins).catch(() => {});
    }
  }

  const cookiesCount = stateData.cookies ? stateData.cookies.length : 0;
  lastStorageState = {
    path: targetPath,
    filename: path.basename(targetPath),
    cookiesCount,
    localStorageOriginsCount: stateData.origins ? stateData.origins.length : 0,
    sizeBytes: fs.statSync(targetPath).size,
    timestamp: new Date().toISOString(),
  };

  logger.info(`Storage state loaded from ${targetPath} (${cookiesCount} cookies restored)`);
  return {
    success: true,
    loaded: true,
    message: 'Storage state loaded successfully.',
    path: targetPath,
    filename: path.basename(targetPath),
    cookiesCount,
  };
}

/**
 * Starts browser video recording on active page/context.
 * Automatically selects primary page.screencast API or falls back to BrowserContext recordVideo.
 * Gracefully handles double-start calls and auto-creates context/page if needed.
 * @param {{ name?: string, path?: string, outputDir?: string, dir?: string, width?: number, height?: number }} [options={}]
 * @returns {Promise<{ success: boolean, recording: boolean, message: string, video: object }>}
 */
async function startVideoRecording(options = {}) {
  if (isRecordingVideo && currentVideo) {
    logger.warn('startVideoRecording() called but video recording is already active.');
    return {
      success: true,
      recording: true,
      message: 'Video recording is already active.',
      video: { ...currentVideo },
    };
  }

  const name = options.name || 'recording';
  const outputDir = options.outputDir || options.dir || path.resolve(__dirname, '../../videos');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  let targetPath = options.path;
  if (!targetPath) {
    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `video_${name}_${timestampStr}.webm`;
    targetPath = path.join(outputDir, filename);
  } else {
    const targetDir = path.dirname(targetPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
  }

  let backend = 'screencast';

  if (!page || page.isClosed()) {
    page = await newPage();
  }

  if (page && page.screencast && typeof page.screencast.start === 'function') {
    try {
      await page.screencast.start({
        path: targetPath,
        size: {
          width: options.width || 1280,
          height: options.height || 800,
        },
      });
      backend = 'screencast';
    } catch (err) {
      logger.warn(`page.screencast.start failed (${err.message}). Falling back to recordVideo.`);
      backend = 'recordVideo';
    }
  } else {
    backend = 'recordVideo';
  }

  if (backend === 'recordVideo' && !context) {
    await getContext({ recordVideoDir: outputDir });
  }

  isRecordingVideo = true;
  currentVideo = {
    name,
    outputDir,
    path: targetPath,
    filename: path.basename(targetPath),
    startTime: new Date().toISOString(),
    backend,
  };

  logger.info(`Video recording started (${backend}): ${targetPath}`);
  return {
    success: true,
    recording: true,
    message: 'Video recording started successfully.',
    video: { ...currentVideo },
  };
}

/**
 * Stops browser video recording and saves WebM file.
 * Gracefully handles calls when recording is not active.
 * @param {{ path?: string }} [options={}]
 * @returns {Promise<{ success: boolean, recording: boolean, message: string, video?: object }>}
 */
async function stopVideoRecording(options = {}) {
  if (!isRecordingVideo || !currentVideo) {
    logger.warn('stopVideoRecording() called but video recording is not active.');
    return {
      success: false,
      recording: false,
      message: 'Video recording is not active.',
    };
  }

  const videoInfo = currentVideo;
  const targetPath = options.path || videoInfo.path;

  if (videoInfo.backend === 'screencast' && page && !page.isClosed() && page.screencast && typeof page.screencast.stop === 'function') {
    await page.screencast.stop().catch(err => {
      logger.warn(`Failed to stop screencast gracefully: ${err.message}`);
    });
  } else if (page && !page.isClosed() && page.video()) {
    try {
      const v = page.video();
      if (v) {
        await v.saveAs(targetPath).catch(() => {});
      }
    } catch (_) {}
  }

  isRecordingVideo = false;
  currentVideo = null;

  const stopTime = new Date().toISOString();
  let sizeBytes = 0;
  if (fs.existsSync(targetPath)) {
    const stats = fs.statSync(targetPath);
    sizeBytes = stats.size;
  }

  const durationMs = videoInfo ? Date.now() - new Date(videoInfo.startTime).getTime() : 0;

  lastVideo = {
    ...videoInfo,
    path: targetPath,
    filename: path.basename(targetPath),
    stopTime,
    durationMs,
    sizeBytes,
  };

  logger.info(`Video recording stopped and saved to ${targetPath} (${sizeBytes} bytes)`);
  return {
    success: true,
    recording: false,
    message: 'Video recording stopped successfully.',
    video: { ...lastVideo },
  };
}

/**
 * Inspects comprehensive DOM attributes, properties, ARIA roles, data-* attributes, and computed styles of an element by stable ID or selector.
 * Strictly read-only evaluation via native Playwright locator.evaluate().
 * @param {string} idOrSelector Stable element ID (e.g. BTN_001) or CSS selector
 * @returns {Promise<object>} Detailed element attribute inspection metadata
 */
async function inspectElementAttributes(idOrSelector) {
  if (!state.browserRunning) {
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    throw new ValidationError('No page available.');
  }
  if (!idOrSelector) {
    throw new ValidationError('Element ID or selector is required.');
  }

  let locator = null;
  let elementId = null;

  const entry = elementMap.get(idOrSelector);
  if (entry && entry.locator) {
    locator = entry.locator;
    elementId = idOrSelector;
  } else {
    locator = page.locator(idOrSelector).first();
  }

  const count = await locator.count().catch(() => 0);
  if (count === 0) {
    logger.warn(`inspectElementAttributes: Element "${idOrSelector}" not found on active page.`);
    return {
      success: false,
      found: false,
      elementId: elementId || null,
      target: idOrSelector,
      message: `Element "${idOrSelector}" not found on active page.`,
    };
  }

  try {
    const attributesData = await locator.evaluate((el) => {
      const getAttr = (attr) => el.getAttribute(attr);

      const dataAttributes = {};
      if (el.dataset) {
        for (const [k, v] of Object.entries(el.dataset)) {
          dataAttributes[k] = v;
        }
      } else if (el.attributes) {
        for (let i = 0; i < el.attributes.length; i++) {
          const a = el.attributes[i];
          if (a.name && a.name.startsWith('data-')) {
            const key = a.name.slice(5);
            dataAttributes[key] = a.value;
          }
        }
      }

      const computed = window.getComputedStyle ? window.getComputedStyle(el) : null;

      return {
        id: el.id || null,
        className: el.className || null,
        tagName: el.tagName ? el.tagName.toLowerCase() : null,
        textContent: el.textContent ? el.textContent.trim() : null,
        innerText: el.innerText ? el.innerText.trim() : null,
        role: getAttr('role') || null,
        ariaLabel: getAttr('aria-label') || null,
        ariaLabelledby: getAttr('aria-labelledby') || null,
        ariaDescribedby: getAttr('aria-describedby') || null,
        placeholder: getAttr('placeholder') || el.placeholder || null,
        title: getAttr('title') || el.title || null,
        name: getAttr('name') || el.name || null,
        value: typeof el.value !== 'undefined' ? el.value : null,
        href: getAttr('href') || el.href || null,
        src: getAttr('src') || el.src || null,
        alt: getAttr('alt') || el.alt || null,
        type: getAttr('type') || el.type || null,
        disabled: !!el.disabled || getAttr('disabled') !== null,
        readonly: !!el.readOnly || getAttr('readonly') !== null,
        required: !!el.required || getAttr('required') !== null,
        checked: typeof el.checked === 'boolean' ? el.checked : null,
        selected: typeof el.selected === 'boolean' ? el.selected : null,
        dataAttributes,
        computedStyles: computed ? {
          display: computed.display || null,
          visibility: computed.visibility || null,
          opacity: computed.opacity || null,
        } : null,
      };
    });

    const result = {
      success: true,
      found: true,
      elementId: elementId || null,
      target: idOrSelector,
      attributes: attributesData,
      timestamp: new Date().toISOString(),
    };

    lastInspectedElement = result;
    logger.info(`Inspected attributes for "${idOrSelector}" (tag: ${attributesData.tagName}, id: ${attributesData.id})`);
    return result;
  } catch (err) {
    logger.warn(`inspectElementAttributes failed for "${idOrSelector}": ${err.message}`);
    return {
      success: false,
      found: false,
      elementId: elementId || null,
      target: idOrSelector,
      message: `Failed to inspect element "${idOrSelector}": ${err.message}`,
    };
  }
}

/**
 * Executes an async Playwright code snippet against active { browser, context, page }.
 * Compiled strictly via AsyncFunction without eval(), shadowing sensitive Node globals.
 * @param {string|Function} code Async code snippet or function
 * @param {object} options Execution options e.g. { timeoutMs: 5000 }
 * @returns {Promise<object>} Structured execution result { success, result, executionTimeMs, error }
 */
async function executePlaywrightCode(code, options = {}) {
  const startTime = Date.now();
  const timeoutMs = options.timeoutMs || 5000;

  if (!state.browserRunning) {
    const res = {
      success: false,
      result: null,
      executionTimeMs: Date.now() - startTime,
      error: 'Browser is not running.',
    };
    lastCodeExecution = res;
    return res;
  }
  if (!page || page.isClosed()) {
    const res = {
      success: false,
      result: null,
      executionTimeMs: Date.now() - startTime,
      error: 'No page available.',
    };
    lastCodeExecution = res;
    return res;
  }
  if (!code) {
    const res = {
      success: false,
      result: null,
      executionTimeMs: Date.now() - startTime,
      error: 'Code parameter is required.',
    };
    lastCodeExecution = res;
    return res;
  }

  let compiledFn;
  let codeStr = typeof code === 'string' ? code.trim() : code.toString();

  try {
    if (typeof code === 'function') {
      compiledFn = code;
    } else {
      let bodyStr = codeStr;
      if (codeStr.startsWith('async') || codeStr.includes('=>')) {
        bodyStr = `
          const fn = ${codeStr};
          return await fn({ browser, context, page });
        `;
      } else if (!codeStr.includes('return')) {
        bodyStr = `return await (${codeStr});`;
      }

      compiledFn = new AsyncFunction(
        'scope',
        'process',
        'require',
        'module',
        'exports',
        '__dirname',
        '__filename',
        `
          const { browser, context, page } = scope;
          ${bodyStr}
        `
      );
    }
  } catch (syntaxErr) {
    const res = {
      success: false,
      result: null,
      executionTimeMs: Date.now() - startTime,
      error: `SyntaxError: ${syntaxErr.message}`,
    };
    lastCodeExecution = res;
    return res;
  }

  try {
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`Code execution timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    const executionPromise = (async () => {
      if (typeof code === 'function') {
        return await compiledFn({ browser, context, page });
      } else {
        return await compiledFn({ browser, context, page }, undefined, undefined, undefined, undefined, undefined, undefined);
      }
    })();

    const resultVal = await Promise.race([executionPromise, timeoutPromise]).finally(() => {
      clearTimeout(timeoutId);
    });

    const executionTimeMs = Date.now() - startTime;
    const res = {
      success: true,
      result: typeof resultVal !== 'undefined' ? resultVal : null,
      executionTimeMs,
      error: null,
    };
    lastCodeExecution = res;
    logger.info(`executePlaywrightCode succeeded in ${executionTimeMs}ms`);
    return res;
  } catch (runtimeErr) {
    const executionTimeMs = Date.now() - startTime;
    const res = {
      success: false,
      result: null,
      executionTimeMs,
      error: runtimeErr.message,
    };
    lastCodeExecution = res;
    logger.warn(`executePlaywrightCode failed in ${executionTimeMs}ms: ${runtimeErr.message}`);
    return res;
  }
}

/**
 * Attempts single-pass deterministic self-healing recovery for a failed/broken locator.
 * @param {string} originalIdOrSelector Failed stable element ID (e.g. BTN_001) or CSS selector
 * @param {object} expectedHints Target attributes e.g. { dataTestid, id, name, ariaLabel, labelText, placeholder, role, visibleText }
 * @returns {Promise<object>} Structured recovery result { success, originalLocator, recoveredLocator, confidence, recoveryReason, strategyUsed }
 */
async function recoverLocator(originalIdOrSelector, expectedHints = {}) {
  if (!state.browserRunning) {
    const res = {
      success: false,
      originalLocator: originalIdOrSelector,
      recoveredLocator: null,
      confidence: 0,
      recoveryReason: 'Browser is not running.',
      strategyUsed: 'none',
    };
    lastRecoveredLocator = res;
    return res;
  }
  if (!page || page.isClosed()) {
    const res = {
      success: false,
      originalLocator: originalIdOrSelector,
      recoveredLocator: null,
      confidence: 0,
      recoveryReason: 'No page available.',
      strategyUsed: 'none',
    };
    lastRecoveredLocator = res;
    return res;
  }
  if (!originalIdOrSelector) {
    const res = {
      success: false,
      originalLocator: null,
      recoveredLocator: null,
      confidence: 0,
      recoveryReason: 'Original locator parameter is required.',
      strategyUsed: 'none',
    };
    lastRecoveredLocator = res;
    return res;
  }

  const entry = elementMap.get(originalIdOrSelector);
  const hints = {
    dataTestid: expectedHints.dataTestid || (entry ? entry.dataTestid : null),
    id: expectedHints.id || (entry ? entry.id : null),
    name: expectedHints.name || (entry ? entry.name : null),
    ariaLabel: expectedHints.ariaLabel || (entry ? entry.ariaLabel : null),
    labelText: expectedHints.labelText || (entry ? entry.labelText : null),
    placeholder: expectedHints.placeholder || (entry ? entry.placeholder : null),
    role: expectedHints.role || (entry ? entry.role || entry.type : null),
    visibleText: expectedHints.visibleText || (entry ? entry.text : null),
  };

  const candidates = await page.evaluate((targetHints) => {
    const interactiveSelectors = 'button, input, select, textarea, a[href], [role="button"], [role="link"], [role="checkbox"], [role="option"], [data-testid], [data-test-id]';
    const elements = Array.from(document.querySelectorAll(interactiveSelectors));

    return elements.map((el, index) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const isVisible = rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
      const isEnabled = !el.disabled && el.getAttribute('aria-disabled') !== 'true';

      const getAttr = (a) => el.getAttribute(a);

      let labelText = null;
      if (el.id) {
        const lbl = document.querySelector(`label[for="${el.id}"]`);
        if (lbl) labelText = lbl.textContent.trim();
      }
      if (!labelText && el.closest('label')) {
        labelText = el.closest('label').textContent.trim();
      }

      const dataTestid = getAttr('data-testid') || getAttr('data-test-id') || getAttr('data-test') || (el.dataset ? el.dataset.testid : null);

      return {
        domIndex: index,
        tagName: el.tagName ? el.tagName.toLowerCase() : '',
        id: el.id || null,
        name: getAttr('name') || null,
        dataTestid: dataTestid || null,
        ariaLabel: getAttr('aria-label') || null,
        labelText: labelText || null,
        placeholder: getAttr('placeholder') || el.placeholder || null,
        role: getAttr('role') || null,
        visibleText: el.innerText ? el.innerText.trim() : (el.textContent ? el.textContent.trim() : null),
        isVisible,
        isEnabled,
        inForm: !!el.closest('form'),
      };
    });
  }, hints).catch(() => []);

  let bestCandidate = null;
  let maxScore = 0;
  let bestStrategy = 'none';
  let bestReason = '';

  for (const c of candidates) {
    if (!c.isVisible || !c.isEnabled) {
      continue;
    }

    let score = 0;
    let strategy = 'none';
    let reason = '';

    if (hints.dataTestid && c.dataTestid && c.dataTestid === hints.dataTestid) {
      score = 1.00;
      strategy = 'data-testid';
      reason = `Matched data-testid attribute ('${c.dataTestid}')`;
    } else if (hints.id && c.id && c.id === hints.id) {
      score = 0.95;
      strategy = 'id';
      reason = `Matched element id ('${c.id}')`;
    } else if (hints.name && c.name && c.name === hints.name) {
      score = 0.90;
      strategy = 'name';
      reason = `Matched name attribute ('${c.name}')`;
    } else if (hints.ariaLabel && c.ariaLabel && c.ariaLabel === hints.ariaLabel) {
      score = 0.88;
      strategy = 'aria-label';
      reason = `Matched aria-label attribute ('${c.ariaLabel}')`;
    } else if (hints.labelText && c.labelText && c.labelText === hints.labelText) {
      score = 0.85;
      strategy = 'label-text';
      reason = `Matched associated label text ('${c.labelText}')`;
    } else if (hints.placeholder && c.placeholder && c.placeholder === hints.placeholder) {
      score = 0.82;
      strategy = 'placeholder';
      reason = `Matched placeholder attribute ('${c.placeholder}')`;
    } else if (hints.role && c.role && c.role === hints.role) {
      score = 0.80;
      strategy = 'role';
      reason = `Matched ARIA role ('${c.role}')`;
    } else if (hints.visibleText && c.visibleText && c.visibleText === hints.visibleText) {
      score = 0.80;
      strategy = 'visible-text';
      reason = `Matched visible text ('${c.visibleText}')`;
    }

    if (score > maxScore) {
      maxScore = score;
      bestCandidate = c;
      bestStrategy = strategy;
      bestReason = reason;
    } else if (score === maxScore && score > 0) {
      if (c.inForm && !bestCandidate.inForm) {
        bestCandidate = c;
        bestStrategy = strategy;
        bestReason = reason;
      } else if (c.inForm === bestCandidate.inForm && c.domIndex < bestCandidate.domIndex) {
        bestCandidate = c;
        bestStrategy = strategy;
        bestReason = reason;
      }
    }
  }

  if (!bestCandidate || maxScore < 0.80) {
    const res = {
      success: false,
      originalLocator: originalIdOrSelector,
      recoveredLocator: null,
      confidence: maxScore,
      recoveryReason: `No valid candidate found with confidence >= 0.80 (highest score: ${maxScore}).`,
      strategyUsed: 'none',
    };
    lastRecoveredLocator = res;
    logger.warn(`recoverLocator failed for "${originalIdOrSelector}": confidence ${maxScore} < 0.80`);
    return res;
  }

  let recoveredLocatorStr = '';
  if (bestCandidate.dataTestid) {
    recoveredLocatorStr = `[data-testid="${bestCandidate.dataTestid}"]`;
  } else if (bestCandidate.id) {
    recoveredLocatorStr = `#${bestCandidate.id}`;
  } else if (bestCandidate.name) {
    recoveredLocatorStr = `[name="${bestCandidate.name}"]`;
  } else if (bestCandidate.placeholder) {
    recoveredLocatorStr = `[placeholder="${bestCandidate.placeholder}"]`;
  } else {
    recoveredLocatorStr = `${bestCandidate.tagName}:has-text("${bestCandidate.visibleText || bestCandidate.ariaLabel || ''}")`;
  }

  try {
    const recoveredLocatorObj = page.locator(recoveredLocatorStr).first();
    const isReady = await recoveredLocatorObj.waitFor({ state: 'visible', timeout: 1000 }).then(() => true).catch(() => false);

    if (!isReady) {
      const res = {
        success: false,
        originalLocator: originalIdOrSelector,
        recoveredLocator: recoveredLocatorStr,
        confidence: maxScore,
        recoveryReason: `Recovered locator "${recoveredLocatorStr}" failed single retry verification.`,
        strategyUsed: bestStrategy,
      };
      lastRecoveredLocator = res;
      return res;
    }

    if (entry) {
      entry.locator = recoveredLocatorObj;
    }

    const res = {
      success: true,
      originalLocator: originalIdOrSelector,
      recoveredLocator: recoveredLocatorStr,
      confidence: maxScore,
      recoveryReason: bestReason,
      strategyUsed: bestStrategy,
    };
    lastRecoveredLocator = res;
    logger.info(`recoverLocator succeeded for "${originalIdOrSelector}" -> "${recoveredLocatorStr}" (strategy: ${bestStrategy}, confidence: ${maxScore})`);
    return res;
  } catch (err) {
    const res = {
      success: false,
      originalLocator: originalIdOrSelector,
      recoveredLocator: recoveredLocatorStr,
      confidence: maxScore,
      recoveryReason: `Single retry failed: ${err.message}`,
      strategyUsed: bestStrategy,
    };
    lastRecoveredLocator = res;
    return res;
  }
}

/**
 * Asserts a condition against active page or DOM element.
 * Standard structured JSON return; failures NEVER crash BrowserManager.
 * @param {object} condition Condition object e.g. { type: 'text', target: 'BTN_001', expected: 'Click Me' }
 * @param {object} options Options e.g. { timeoutMs: 2000, pollIntervalMs: 100 }
 * @returns {Promise<object>} Structured result { success, assertionType, target, expected, actual, executionTimeMs, message }
 */
async function assertCondition(condition, options = {}) {
  const startTime = Date.now();
  const timeoutMs = options.timeoutMs || 2000;
  const pollIntervalMs = options.pollIntervalMs || 100;

  if (!state.browserRunning) {
    return await recordAssertionResult({
      success: false,
      assertionType: condition ? condition.type : 'unknown',
      target: condition ? condition.target : null,
      expected: condition ? condition.expected : null,
      actual: null,
      executionTimeMs: Date.now() - startTime,
      message: 'Browser is not running.',
    });
  }
  if (!page || page.isClosed()) {
    return await recordAssertionResult({
      success: false,
      assertionType: condition ? condition.type : 'unknown',
      target: condition ? condition.target : null,
      expected: condition ? condition.expected : null,
      actual: null,
      executionTimeMs: Date.now() - startTime,
      message: 'No page available.',
    });
  }
  if (!condition || typeof condition !== 'object') {
    return await recordAssertionResult({
      success: false,
      assertionType: 'unknown',
      target: null,
      expected: null,
      actual: null,
      executionTimeMs: Date.now() - startTime,
      message: 'Condition object parameter is required.',
    });
  }

  const type = condition.type ? String(condition.type).toLowerCase() : '';
  if (!SUPPORTED_ASSERTIONS.includes(type)) {
    return await recordAssertionResult({
      success: false,
      assertionType: type || 'unknown',
      target: condition.target || null,
      expected: condition.expected !== undefined ? condition.expected : null,
      actual: null,
      executionTimeMs: Date.now() - startTime,
      message: `Invalid assertion type "${type}". Supported types: ${SUPPORTED_ASSERTIONS.join(', ')}`,
    });
  }

  const canRetry = DYNAMIC_RETRY_ASSERTIONS.has(type);
  const deadline = startTime + (canRetry ? timeoutMs : 0);

  let lastEvalResult = null;

  while (true) {
    lastEvalResult = await evaluateSingleAssertion(type, condition);

    if (lastEvalResult.success || !canRetry || Date.now() >= deadline) {
      break;
    }

    await new Promise(r => setTimeout(r, pollIntervalMs));
  }

  const executionTimeMs = Date.now() - startTime;
  const resultObj = {
    success: lastEvalResult.success,
    assertionType: type,
    target: condition.target || null,
    expected: condition.expected !== undefined ? condition.expected : true,
    actual: lastEvalResult.actual,
    executionTimeMs,
    message: lastEvalResult.message,
  };

  return await recordAssertionResult(resultObj);
}

/**
 * Single evaluation pass for a single assertion type.
 */
async function evaluateSingleAssertion(type, condition) {
  const target = condition.target;

  if (type === 'url') {
    const currentUrl = page.url();
    const expected = condition.expected;
    const match = typeof expected === 'string' ? currentUrl.includes(expected) : expected instanceof RegExp ? expected.test(currentUrl) : currentUrl === expected;
    return {
      success: match,
      actual: currentUrl,
      message: match ? `URL matched "${expected}"` : `Expected URL to contain "${expected}", got "${currentUrl}"`,
    };
  }

  if (type === 'title') {
    const currentTitle = await page.title().catch(() => '');
    const expected = condition.expected;
    const match = typeof expected === 'string' ? currentTitle.includes(expected) : expected instanceof RegExp ? expected.test(currentTitle) : currentTitle === expected;
    return {
      success: match,
      actual: currentTitle,
      message: match ? `Title matched "${expected}"` : `Expected title to contain "${expected}", got "${currentTitle}"`,
    };
  }

  if (!target) {
    return {
      success: false,
      actual: null,
      message: `Target element ID or selector is required for "${type}" assertion.`,
    };
  }

  let locator = null;
  const entry = elementMap.get(target);
  if (entry && entry.locator) {
    locator = entry.locator;
  } else {
    locator = page.locator(target);
  }

  if (type === 'count') {
    const cnt = await locator.count().catch(() => 0);
    const expectedCount = Number(condition.expected);
    const match = cnt === expectedCount;
    return {
      success: match,
      actual: cnt,
      message: match ? `Element count matched ${expectedCount}` : `Expected element count ${expectedCount}, got ${cnt}`,
    };
  }

  const count = await locator.count().catch(() => 0);
  if (count === 0 && type !== 'hidden') {
    return {
      success: false,
      actual: 'not_found',
      message: `Target element "${target}" not found on active page.`,
    };
  }

  const firstLoc = locator.first();

  try {
    if (type === 'visible') {
      const isVis = await firstLoc.isVisible().catch(() => false);
      return {
        success: isVis,
        actual: isVis ? 'visible' : 'hidden',
        message: isVis ? `Element "${target}" is visible.` : `Expected element "${target}" to be visible.`,
      };
    }

    if (type === 'hidden') {
      const isVis = count > 0 ? await firstLoc.isVisible().catch(() => false) : false;
      const isHidden = !isVis;
      return {
        success: isHidden,
        actual: isHidden ? 'hidden' : 'visible',
        message: isHidden ? `Element "${target}" is hidden.` : `Expected element "${target}" to be hidden.`,
      };
    }

    if (type === 'enabled') {
      const isEn = await firstLoc.isEnabled().catch(() => false);
      return {
        success: isEn,
        actual: isEn ? 'enabled' : 'disabled',
        message: isEn ? `Element "${target}" is enabled.` : `Expected element "${target}" to be enabled.`,
      };
    }

    if (type === 'disabled') {
      const isDis = await firstLoc.isDisabled().catch(() => false);
      return {
        success: isDis,
        actual: isDis ? 'disabled' : 'enabled',
        message: isDis ? `Element "${target}" is disabled.` : `Expected element "${target}" to be disabled.`,
      };
    }

    if (type === 'checked') {
      const isChk = await firstLoc.isChecked().catch(() => false);
      return {
        success: isChk,
        actual: isChk ? 'checked' : 'unchecked',
        message: isChk ? `Element "${target}" is checked.` : `Expected element "${target}" to be checked.`,
      };
    }

    if (type === 'unchecked') {
      const isChk = await firstLoc.isChecked().catch(() => false);
      const isUnchk = !isChk;
      return {
        success: isUnchk,
        actual: isUnchk ? 'unchecked' : 'checked',
        message: isUnchk ? `Element "${target}" is unchecked.` : `Expected element "${target}" to be unchecked.`,
      };
    }

    if (type === 'text') {
      const actualText = await firstLoc.textContent().then(t => (t ? t.trim() : '')).catch(() => '');
      const expected = condition.expected;
      const match = typeof expected === 'string' ? actualText.includes(expected) : actualText === expected;
      return {
        success: match,
        actual: actualText,
        message: match ? `Text matched "${expected}"` : `Expected text "${expected}", got "${actualText}"`,
      };
    }

    if (type === 'value') {
      const actualVal = await firstLoc.inputValue().catch(() => '');
      const expected = condition.expected;
      const match = actualVal === expected || (typeof expected === 'string' && actualVal.includes(expected));
      return {
        success: match,
        actual: actualVal,
        message: match ? `Value matched "${expected}"` : `Expected value "${expected}", got "${actualVal}"`,
      };
    }

    if (type === 'attribute') {
      const attrName = condition.name;
      if (!attrName) {
        return { success: false, actual: null, message: 'Attribute name parameter is required for attribute assertion.' };
      }
      const actualAttr = await firstLoc.getAttribute(attrName).catch(() => null);
      const expected = condition.expected;
      const match = actualAttr === expected || (typeof expected === 'string' && actualAttr && actualAttr.includes(expected));
      return {
        success: match,
        actual: actualAttr,
        message: match ? `Attribute "${attrName}" matched "${expected}"` : `Expected attribute "${attrName}" to be "${expected}", got "${actualAttr}"`,
      };
    }

    if (type === 'css') {
      const propName = condition.name;
      if (!propName) {
        return { success: false, actual: null, message: 'CSS property name parameter is required for css assertion.' };
      }
      const actualStyle = await firstLoc.evaluate((el, p) => window.getComputedStyle(el)[p], propName).catch(() => null);
      const expected = condition.expected;
      const match = actualStyle === expected || (typeof expected === 'string' && actualStyle && actualStyle.includes(expected));
      return {
        success: match,
        actual: actualStyle,
        message: match ? `CSS property "${propName}" matched "${expected}"` : `Expected CSS property "${propName}" to be "${expected}", got "${actualStyle}"`,
      };
    }
  } catch (err) {
    return {
      success: false,
      actual: null,
      message: `Failed to evaluate "${type}" assertion on "${target}": ${err.message}`,
    };
  }

  return { success: false, actual: null, message: `Unsupported assertion type "${type}".` };
}

/**
 * Records assertion result in statistics and history (max 100).
 */
async function recordAssertionResult(result) {
  lastAssertion = result;
  assertionStats.totalAssertions += 1;
  assertionStats.totalTimeMs += result.executionTimeMs || 0;
  if (result.success) {
    assertionStats.passedAssertions += 1;
  } else {
    assertionStats.failedAssertions += 1;
  }

  assertionHistory.push(result);
  if (assertionHistory.length > 100) {
    assertionHistory.shift();
  }

  if (result.success) {
    logger.info(`assert(${result.assertionType}) passed in ${result.executionTimeMs}ms: ${result.message}`);
  } else {
    logger.warn(`assert(${result.assertionType}) failed in ${result.executionTimeMs}ms: ${result.message}`);
    // Auto-trigger evidence collection on assertion failure
    await collectEvidence({ trigger: 'assertion_failure' }).catch(() => {});
  }

  return result;
}

/**
 * Attaches console error/warning and network error listeners to page.
 */
function attachPageEventListeners(p) {
  if (!p) return;
  p.on('console', msg => {
    try {
      const type = msg.type();
      if (type === 'error' || type === 'warning') {
        consoleLogs.push({ type, text: msg.text(), location: msg.location() });
        if (consoleLogs.length > 200) consoleLogs.shift();
      }
    } catch (_) {}
  });

  p.on('pageerror', err => {
    try {
      consoleLogs.push({ type: 'error', text: err.message || String(err) });
      if (consoleLogs.length > 200) consoleLogs.shift();
    } catch (_) {}
  });

  p.on('requestfailed', req => {
    try {
      networkErrors.push({ url: req.url(), method: req.method(), failure: req.failure() ? req.failure().errorText : 'Failed' });
      if (networkErrors.length > 200) networkErrors.shift();
    } catch (_) {}
  });

  p.on('response', res => {
    try {
      const status = res.status();
      if (status >= 400) {
        networkErrors.push({ url: res.url(), status, statusText: res.statusText() });
        if (networkErrors.length > 200) networkErrors.shift();
      }
    } catch (_) {}
  });
}

/**
 * Collects complete test evidence on failure.
 * Guaranteed NEVER to throw an exception.
 */
async function collectEvidence(options = {}) {
  try {
    const failureKey = options.failureId || (options.trigger === 'manual' ? null : options.workflowStep ? `wf_${options.workflowStep}` : (lastAssertion && !lastAssertion.success) ? `assert_${lastAssertion.assertionType}_${lastAssertion.executionTimeMs}_${lastAssertion.message}` : null);
    if (failureKey && failureKey === lastFailureId) {
      logger.info(`collectEvidence skipped duplicate trigger: ${failureKey}`);
      return lastEvidence;
    }
    if (failureKey) {
      lastFailureId = failureKey;
    }

    const timestamp = new Date().toISOString();
    const folderName = `evidence_${timestamp.replace(/[:.]/g, '-')}`;
    const evidenceDir = options.outputDir || path.resolve(process.cwd(), 'evidence', folderName);

    if (!fs.existsSync(evidenceDir)) {
      fs.mkdirSync(evidenceDir, { recursive: true });
    }

    let screenshotPath = null;
    let domPath = null;
    let pageUrl = null;
    let pageTitle = null;

    if (page && !page.isClosed()) {
      pageUrl = page.url();
      try {
        pageTitle = await page.title();
      } catch (_) {}

      // 2. screenshot.png
      try {
        const sPath = path.join(evidenceDir, 'screenshot.png');
        await page.screenshot({ path: sPath, fullPage: false });
        screenshotPath = sPath;
      } catch (err) {
        logger.warn(`Failed to capture screenshot during evidence collection: ${err.message}`);
      }

      // 3. dom.html
      try {
        const dPath = path.join(evidenceDir, 'dom.html');
        const content = await page.content();
        fs.writeFileSync(dPath, content, 'utf8');
        domPath = dPath;
      } catch (err) {
        logger.warn(`Failed to save DOM HTML snapshot during evidence collection: ${err.message}`);
      }
    }

    // 6 & 7. trace & video paths (references only, no file copy)
    const traceFile = (currentTrace && currentTrace.path) || (lastTrace && lastTrace.path) || null;
    const videoFile = (currentVideo && currentVideo.path) || (lastVideo && lastVideo.path) || null;

    const metadata = {
      timestamp,
      workflowStep: options.workflowStep || null,
      url: pageUrl || state.currentUrl || null,
      title: pageTitle || state.currentTitle || null,
      assertion: lastAssertion ? { ...lastAssertion } : null,
      locatorRecovery: lastRecoveredLocator ? { ...lastRecoveredLocator } : null,
      screenshot: screenshotPath,
      domSnapshot: domPath,
      consoleErrors: [...consoleLogs],
      networkErrors: [...networkErrors],
      traceFile,
      videoFile,
    };

    // 1. metadata.json (mandatory)
    const metaPath = path.join(evidenceDir, 'metadata.json');
    try {
      fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2), 'utf8');
    } catch (err) {
      logger.warn(`Failed to write metadata.json during evidence collection: ${err.message}`);
    }

    const evidenceObj = {
      directory: evidenceDir,
      metadataFile: metaPath,
      screenshotFile: screenshotPath,
      domSnapshotFile: domPath,
      metadata,
    };

    lastEvidence = evidenceObj;
    evidenceCount += 1;

    pruneOldEvidenceFolders();

    logger.info(`Test evidence collected cleanly at ${evidenceDir}`);
    return evidenceObj;
  } catch (globalErr) {
    logger.warn(`Global evidence collection error handled cleanly: ${globalErr.message}`);
    return null;
  }
}

/**
 * Prunes evidence folders keeping only the latest 100.
 */
function pruneOldEvidenceFolders() {
  try {
    const parentDir = path.resolve(process.cwd(), 'evidence');
    if (!fs.existsSync(parentDir)) return;

    const items = fs.readdirSync(parentDir)
      .map(name => {
        const full = path.join(parentDir, name);
        try {
          const stat = fs.statSync(full);
          return { name, full, isDir: stat.isDirectory(), mtime: stat.mtimeMs };
        } catch (_) { return null; }
      })
      .filter(x => x && x.isDir);

    if (items.length > 100) {
      items.sort((a, b) => a.mtime - b.mtime);
      const toRemove = items.slice(0, items.length - 100);
      for (const item of toRemove) {
        fs.rmSync(item.full, { recursive: true, force: true });
      }
    }
  } catch (err) {
    logger.warn(`Failed to prune old evidence folders: ${err.message}`);
  }
}

/**
 * Closes the browser and resets all internal state.
 */
async function close() {
  if (isRecordingVideo) {
    await stopVideoRecording().catch(err => {
      logger.warn(`Failed to stop video recording cleanly during close: ${err.message}`);
    });
  }
  if (isTracing && context) {
    await stopTrace().catch(err => {
      logger.warn(`Failed to stop tracing cleanly during close: ${err.message}`);
    });
  }
  if (context || browser) {
    if (context) {
      await context.close().catch(() => {});
    }
    if (browser) {
      await browser.close().catch(() => {});
    }
    browser              = null;
    context              = null;
    page                 = null;
    snapshot             = null;
    currentBrowser       = null;
    currentProfile       = null;
    isPersistent         = false;
    isTracing            = false;
    currentTrace         = null;
    lastTrace            = null;
    lastStorageState     = null;
    isRecordingVideo     = false;
    currentVideo         = null;
    lastVideo            = null;
    lastInspectedElement = null;
    lastCodeExecution    = null;
    lastRecoveredLocator = null;
    lastAssertion        = null;
    assertionHistory.length = 0;
    assertionStats.totalAssertions = 0;
    assertionStats.passedAssertions = 0;
    assertionStats.failedAssertions = 0;
    assertionStats.totalTimeMs = 0;
    lastEvidence         = null;
    evidenceCount        = 0;
    lastFailureId        = null;
    consoleLogs.length   = 0;
    networkErrors.length = 0;
    providerManager.resetState();
    elementMap.clear();
    actionHistory.length = 0;
    state = { ...DEFAULT_STATE };
    logger.info('Browser closed');
  }
}

module.exports = {
  ValidationError,
  isRunning, getState, getActionHistory,
  isHeadless, getBrowserMode,
  getCurrentBrowser, getCurrentProfile,
  getPage, setPaused,
  launch, getContext, newPage,
  goto, read, find, click, type, wait, adaptiveWait,
  waitForNavigation, waitForLoadState,
  askHuman, resume, upload, download,
  startTrace, stopTrace,
  saveStorageState, loadStorageState,
  startVideoRecording, stopVideoRecording,
  inspectElementAttributes,
  executePlaywrightCode,
  recoverLocator,
  assert: assertCondition,
  collectEvidence,
  close,
};

