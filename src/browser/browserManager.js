/**
 * Browser manager — creates and disposes of Playwright browser instances.
 * All browser tools share a single managed instance via this module.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const logger = require('../utils/logger');

let browser    = null;
let context    = null;
let page       = null;      // single active page shared across tools
let snapshot   = null;      // latest Browser Snapshot from read()
let elementMap = new Map(); // stable ID → { type, locator, text? }
const actionHistory = [];   // in-memory action log (max 100)

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

function recordAction(action, elementId, duration, result) {
  actionHistory.push({
    timestamp: new Date().toISOString(),
    action,
    elementId: elementId || null,
    duration,
    result,
  });
  if (actionHistory.length > 100) {
    actionHistory.shift();
  }
}

function getActionHistory() {
  return [...actionHistory];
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
 * Returns true when a browser instance is already running.
 * @returns {boolean}
 */
function isRunning() {
  return state.browserRunning;
}

/**
 * Returns a safe, shallow copy of the current browser state.
 * No Playwright objects are included.
 * @returns {{ browserRunning, pageOpen, pageLoaded, currentUrl, currentTitle, lastNavigationTime, lastReadTime }}
 */
function getState() {
  return { ...state };
}

/**
 * Launches the browser if it is not already running.
 * Does NOT create a context or page — use getContext() / newPage() for that.
 * @returns {Promise<void>}
 */
async function launch() {
  if (browser) return; // already running, nothing to do
  browser = await chromium.launch({
    headless: process.env.BROWSER_HEADLESS !== 'false',
  });
  state.browserRunning = true;
  logger.info('Chromium browser launched');
}

/**
 * Returns the active browser context, creating it (and the browser if needed).
 * @returns {Promise<import('playwright').BrowserContext>}
 */
async function getContext() {
  if (!browser) {
    await launch();
  }

  if (!context) {
    context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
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
  return ctx.newPage();
}

/**
 * Navigates the active page to the given URL.
 * Creates the page (and browser/context) if not already open.
 * @param {string} url
 * @returns {Promise<{ title: string, url: string }>}
 */
async function goto(url) {
  if (!page || page.isClosed()) {
    page = await newPage();
    state.pageOpen = true;
    logger.info('New page created');
  }

  await page.goto(url, { waitUntil: 'load' });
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
    elementMap.set(btn.id, { type: 'button', locator: page.locator(SELECTORS.button).nth(btn._idx), text: btn.text });
  }
  for (const inp of raw.inputs) {
    elementMap.set(inp.id, { type: 'input',  locator: page.locator(SELECTORS.input).nth(inp._idx) });
  }
  for (const lnk of raw.links) {
    elementMap.set(lnk.id, { type: 'link',   locator: page.locator(SELECTORS.link).nth(lnk._idx),  text: lnk.text });
  }
  for (const frm of raw.forms) {
    elementMap.set(frm.id, { type: 'form',   locator: page.locator(SELECTORS.form).nth(frm._idx) });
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
    recordAction('click', id, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('click', id, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }
  if (!snapshot) {
    recordAction('click', id, Date.now() - t0, 'failure');
    throw new ValidationError('No snapshot available. Call browser.read() first.');
  }
  const entry = elementMap.get(id);
  if (!entry) {
    recordAction('click', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" not found in snapshot.`);
  }

  const locator = entry.locator;
  const [isVis, isEn] = await Promise.all([
    locator.isVisible().catch(() => false),
    locator.isEnabled().catch(() => false),
  ]);

  if (!isVis) {
    recordAction('click', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" is not visible.`);
  }
  if (!isEn) {
    recordAction('click', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" is disabled.`);
  }

  let attempt = 0;
  const maxRetries = 2;
  let lastError = null;

  while (attempt <= maxRetries) {
    try {
      if (attempt > 0) {
        logger.warn(`Retrying click(${id}), attempt ${attempt} of ${maxRetries}`);
      }
      await locator.scrollIntoViewIfNeeded();
      await locator.click();
      await page.waitForLoadState('load', { timeout: 5000 }).catch(() => {});

      const url   = page.url();
      const title = await page.title();
      state.currentUrl   = url;
      state.currentTitle = title;

      // Invalidate snapshot — DOM may have changed
      snapshot = null;
      elementMap.clear();

      const elapsed = Date.now() - t0;
      logger.info(`click(${id}) done in ${elapsed}ms — url: ${url}${attempt > 0 ? ` (retries: ${attempt})` : ''}`);
      recordAction('click', id, elapsed, 'success');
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
  recordAction('click', id, elapsed, 'failure');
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
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }
  if (!snapshot) {
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError('No snapshot available. Call browser.read() first.');
  }
  const entry = elementMap.get(id);
  if (!entry) {
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" not found in snapshot.`);
  }
  if (entry.type !== 'input') {
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" is not a typeable input.`);
  }

  const locator = entry.locator;
  const [isVis, isEd] = await Promise.all([
    locator.isVisible().catch(() => false),
    locator.isEditable().catch(() => false),
  ]);

  if (!isVis) {
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" is not visible.`);
  }
  if (!isEd) {
    recordAction('type', id, Date.now() - t0, 'failure');
    throw new ValidationError(`Element "${id}" is not editable.`);
  }

  let attempt = 0;
  const maxRetries = 1;
  let lastError = null;

  while (attempt <= maxRetries) {
    try {
      if (attempt > 0) {
        logger.warn(`Retrying type(${id}), attempt ${attempt} of ${maxRetries}`);
      }
      await locator.scrollIntoViewIfNeeded();
      await locator.fill(text); // fill() clears existing value then types

      const elapsed = Date.now() - t0;
      logger.info(`type(${id}) done in ${elapsed}ms${attempt > 0 ? ` (retries: ${attempt})` : ''}`);
      recordAction('type', id, elapsed, 'success');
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
  recordAction('type', id, elapsed, 'failure');
  throw lastError;
}

/**
 * Waits for a duration (ms), navigation, or a specific load state.
 * @param {{ ms?: number, navigation?: boolean, loadState?: string, timeout?: number }} options
 * @returns {Promise<{ elapsed: number }>}
 */
async function wait(options = {}) {
  const t0 = Date.now();
  if (!state.browserRunning) {
    recordAction('wait', null, Date.now() - t0, 'failure');
    throw new ValidationError('Browser is not running.');
  }
  if (!page || page.isClosed()) {
    recordAction('wait', null, Date.now() - t0, 'failure');
    throw new ValidationError('No page available.');
  }

  try {
    if (typeof options.ms === 'number') {
      await page.waitForTimeout(options.ms);
      logger.info(`Waited ${options.ms}ms`);
    } else if (options.navigation) {
      await page.waitForLoadState('load', { timeout: options.timeout || 10000 });
      logger.info('Waited for navigation/load');
    } else if (options.loadState) {
      await page.waitForLoadState(options.loadState, { timeout: options.timeout || 10000 });
      logger.info(`Waited for loadState: ${options.loadState}`);
    }

    const elapsed = Date.now() - t0;
    logger.info(`wait() complete in ${elapsed}ms`);
    recordAction('wait', null, elapsed, 'success');
    return { elapsed };
  } catch (err) {
    const elapsed = Date.now() - t0;
    logger.error(`wait() failed in ${elapsed}ms: ${err.message}`);
    recordAction('wait', null, elapsed, 'failure');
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
    process.stdout.write('\x07');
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
 * Closes the browser and resets all internal state.
 */
async function close() {
  if (browser) {
    await browser.close();
    browser    = null;
    context    = null;
    page       = null;
    snapshot   = null;
    elementMap.clear();
    actionHistory.length = 0;
    state = { ...DEFAULT_STATE };
    logger.info('Browser closed');
  }
}

module.exports = {
  ValidationError,
  isRunning, getState, getActionHistory,
  launch, getContext, newPage,
  goto, read, find, click, type, wait,
  waitForNavigation, waitForLoadState,
  askHuman, resume, upload, download,
  close,
};
