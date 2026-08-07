'use strict';

const IProvider = require('../base.provider');
const prompts = require('../prompts/gemini.prompts');
const { parseJsonStrict } = require('../utils/jsonParser');
const { withRetry } = require('../utils/retry');
const {
  createTelemetryState,
  recordTokenUsage,
  recordRequest,
  recordLatency,
  buildEnvelope,
  buildTelemetryReport,
} = require('../utils/telemetry');

/**
 * GeminiProvider: Real Google GenAI SDK integration extending IProvider.
 * Adheres strictly to the standardized provider response schema.
 * SDK, models, API endpoints, and JSON mode are encapsulated here only.
 * ProviderManager and BrowserManager are completely unaware of Google GenAI details.
 *
 * API Shape (Gemini generateContent):
 *   POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
 *   Response: { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: {...} }
 */
class GeminiProvider extends IProvider {
  constructor() {
    super('gemini');
    this.model = process.env.GEMINI_MODEL || 'gemini-2.5-pro';
    this.apiKey = process.env.GEMINI_API_KEY || null;
    this.genaiClient = null;
    this._tel = createTelemetryState();
    this.initClient();
  }

  initClient() {
    this.apiKey = process.env.GEMINI_API_KEY || null;
    this.model = process.env.GEMINI_MODEL || 'gemini-2.5-pro';
    if (!this.apiKey) {
      this.genaiClient = null;
      return;
    }
    try {
      const { GoogleGenAI } = require('@google/genai');
      this.genaiClient = new GoogleGenAI({ apiKey: this.apiKey });
    } catch (_) {
      this.genaiClient = null;
    }
  }

  // ──────────────────────────────────────────────────────────
  // Public IProvider contract methods
  // ──────────────────────────────────────────────────────────

  async generateTestCases(params = {}) {
    return this._executeOperation('generateTestCases', prompts.generateTestCases, params);
  }

  async analyzeFailure(params = {}) {
    return this._executeOperation('analyzeFailure', prompts.analyzeFailure, params);
  }

  async summarizeReport(params = {}) {
    return this._executeOperation('summarizeReport', prompts.summarizeReport, params);
  }

  async healthCheck() {
    this.initClient();

    if (!this.apiKey) {
      return {
        success: false,
        provider: this.name,
        status: 'NOT_CONFIGURED',
        model: this.model,
        latency: 0,
        message: 'GEMINI_API_KEY environment variable is not set',
      };
    }

    const startTime = Date.now();
    try {
      const res = await this._executeOperation('healthCheck', {
        system: 'Return JSON only: {"status":"healthy"}',
        user: () => 'ping',
      }, {});
      const latency = Date.now() - startTime;
      return {
        success: res.success,
        provider: this.name,
        status: res.success ? 'HEALTHY' : 'ERROR',
        model: this.model,
        latency,
        message: res.success ? 'Google Gemini API connection verified' : res.error,
      };
    } catch (err) {
      return {
        success: false,
        provider: this.name,
        status: 'ERROR',
        model: this.model,
        latency: Date.now() - startTime,
        message: `Health check failed: ${err.message}`,
      };
    }
  }

  // ──────────────────────────────────────────────────────────
  // Internal operation runner
  // ──────────────────────────────────────────────────────────

  async _executeOperation(operationName, promptTemplate, params) {
    const startTime = Date.now();
    this.initClient();

    recordRequest(this._tel, operationName, params);

    if (!this.apiKey) {
      const executionTimeMs = Date.now() - startTime;
      const env = buildEnvelope(
        this.name, false, operationName, null,
        { model: this.model },
        executionTimeMs,
        'GEMINI_API_KEY environment variable is not set',
        this._tel
      );
      this._tel.lastResponse = env;
      return env;
    }

    const systemPrompt = typeof promptTemplate.system === 'string'
      ? promptTemplate.system
      : 'Return JSON ONLY';
    const userPrompt = typeof promptTemplate.user === 'function'
      ? promptTemplate.user(params)
      : String(promptTemplate.user || '');

    // Gemini combines system + user into a single prompt string
    const fullPrompt = `${systemPrompt}\n\n${userPrompt}`;

    let parsedData = null;
    let tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    let attempts = 0;
    let lastError = null;

    try {
      const retryResult = await withRetry(async () => {
        const raw = await this._callApi(fullPrompt);
        const data = parseJsonStrict(raw.content, 'Gemini');
        return { data, usage: raw.usage };
      });
      parsedData = retryResult.result.data;
      tokenUsage = retryResult.result.usage;
      attempts = retryResult.attempts;
      recordTokenUsage(this._tel, tokenUsage);
    } catch (err) {
      lastError = err;
      attempts = err.attempts || 0;
    }

    const executionTimeMs = Date.now() - startTime;
    recordLatency(this._tel, executionTimeMs);

    let env;
    if (lastError) {
      env = buildEnvelope(
        this.name, false, operationName, null,
        { model: this.model, retries: attempts },
        executionTimeMs,
        lastError.message || String(lastError),
        this._tel
      );
    } else {
      env = buildEnvelope(
        this.name, true, operationName, parsedData,
        {
          model: this.model,
          tokens: tokenUsage,
          totalTokensAccumulated: this._tel.totalTokens,
          retries: attempts,
        },
        executionTimeMs,
        null,
        this._tel
      );
    }

    this._tel.lastResponse = env;
    return env;
  }

  // ──────────────────────────────────────────────────────────
  // API transport — SDK first, HTTPS fallback
  // ──────────────────────────────────────────────────────────

  async _callApi(fullPrompt) {
    if (this.genaiClient) {
      return this._callSdk(fullPrompt);
    }
    return this._callHttps(fullPrompt);
  }

  async _callSdk(fullPrompt) {
    const response = await this.genaiClient.models.generateContent({
      model: this.model,
      contents: fullPrompt,
    });

    // Normalize response — SDK returns a response object with .text property
    const content = (response && typeof response.text === 'string')
      ? response.text
      : (response && response.candidates && response.candidates[0]
          ? (response.candidates[0].content.parts[0].text || '{}')
          : '{}');

    const meta = response && response.usageMetadata;
    const usage = meta ? {
      promptTokens: meta.promptTokenCount || 0,
      completionTokens: meta.candidatesTokenCount || 0,
      totalTokens: meta.totalTokenCount || (meta.promptTokenCount || 0) + (meta.candidatesTokenCount || 0),
    } : { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    return { content, usage };
  }

  _callHttps(fullPrompt) {
    return new Promise((resolve, reject) => {
      const https = require('https');
      const payload = JSON.stringify({
        contents: [{ parts: [{ text: fullPrompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      });

      // Use the v1beta REST endpoint with API key query parameter
      const path = `/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${this.apiKey}`;

      const options = {
        hostname: 'generativelanguage.googleapis.com',
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 15000,
      };

      const req = https.request(options, res => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const err = new Error(`Gemini API HTTP ${res.statusCode}: ${data}`);
            err.status = res.statusCode;
            return reject(err);
          }
          try {
            const parsed = JSON.parse(data);
            const candidate = parsed.candidates && parsed.candidates[0];
            const content = (candidate && candidate.content && candidate.content.parts && candidate.content.parts[0])
              ? candidate.content.parts[0].text || '{}'
              : '{}';
            const meta = parsed.usageMetadata || {};
            const usage = {
              promptTokens: meta.promptTokenCount || 0,
              completionTokens: meta.candidatesTokenCount || 0,
              totalTokens: meta.totalTokenCount || (meta.promptTokenCount || 0) + (meta.candidatesTokenCount || 0),
            };
            resolve({ content, usage });
          } catch (pErr) { reject(pErr); }
        });
      });

      req.on('error', err => reject(err));
      req.on('timeout', () => { req.destroy(new Error('Gemini API request timed out')); });
      req.write(payload);
      req.end();
    });
  }

  // ──────────────────────────────────────────────────────────
  // Telemetry exposure
  // ──────────────────────────────────────────────────────────

  getTelemetry() {
    return buildTelemetryReport(this.name, this.model, Boolean(this.apiKey), this._tel);
  }
}

module.exports = GeminiProvider;
