'use strict';

const IProvider = require('../base.provider');
const prompts = require('../prompts/claude.prompts');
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
 * ClaudeProvider: Real Anthropic Claude SDK integration extending IProvider.
 * Adheres strictly to the standardized provider response schema.
 * SDK, models, API endpoints are encapsulated here only.
 * ProviderManager and BrowserManager are completely unaware of Anthropic SDK details.
 */
class ClaudeProvider extends IProvider {
  constructor() {
    super('claude');
    this.model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-5';
    this.apiKey = process.env.ANTHROPIC_API_KEY || null;
    this.anthropicClient = null;
    this._tel = createTelemetryState();
    this.initClient();
  }

  initClient() {
    this.apiKey = process.env.ANTHROPIC_API_KEY || null;
    this.model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-5';
    if (!this.apiKey) {
      this.anthropicClient = null;
      return;
    }
    try {
      const Anthropic = require('@anthropic-ai/sdk');
      this.anthropicClient = new Anthropic({ apiKey: this.apiKey });
    } catch (_) {
      this.anthropicClient = null;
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
        message: 'ANTHROPIC_API_KEY environment variable is not set',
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
        message: res.success ? 'Anthropic Claude API connection verified' : res.error,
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
        'ANTHROPIC_API_KEY environment variable is not set',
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

    let parsedData = null;
    let tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    let attempts = 0;
    let lastError = null;

    try {
      const retryResult = await withRetry(async () => {
        const raw = await this._callApi(systemPrompt, userPrompt);
        const data = parseJsonStrict(raw.content, 'Claude');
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

  async _callApi(systemPrompt, userPrompt) {
    if (this.anthropicClient) {
      return this._callSdk(systemPrompt, userPrompt);
    }
    return this._callHttps(systemPrompt, userPrompt);
  }

  async _callSdk(systemPrompt, userPrompt) {
    const response = await this.anthropicClient.messages.create({
      model: this.model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    });

    // Extract text content from the content block array
    const contentBlock = response.content && response.content[0];
    const content = (contentBlock && contentBlock.type === 'text')
      ? contentBlock.text
      : '{}';

    const usage = response.usage ? {
      promptTokens: response.usage.input_tokens || 0,
      completionTokens: response.usage.output_tokens || 0,
      totalTokens: (response.usage.input_tokens || 0) + (response.usage.output_tokens || 0),
    } : { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    return { content, usage };
  }

  _callHttps(systemPrompt, userPrompt) {
    return new Promise((resolve, reject) => {
      const https = require('https');
      const payload = JSON.stringify({
        model: this.model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      });

      const options = {
        hostname: 'api.anthropic.com',
        path: '/v1/messages',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 15000,
      };

      const req = https.request(options, res => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const err = new Error(`Anthropic API HTTP ${res.statusCode}: ${data}`);
            err.status = res.statusCode;
            return reject(err);
          }
          try {
            const parsed = JSON.parse(data);
            const contentBlock = parsed.content && parsed.content[0];
            const content = (contentBlock && contentBlock.type === 'text')
              ? contentBlock.text
              : '{}';
            const usage = {
              promptTokens: parsed.usage?.input_tokens || 0,
              completionTokens: parsed.usage?.output_tokens || 0,
              totalTokens: (parsed.usage?.input_tokens || 0) + (parsed.usage?.output_tokens || 0),
            };
            resolve({ content, usage });
          } catch (pErr) { reject(pErr); }
        });
      });

      req.on('error', err => reject(err));
      req.on('timeout', () => { req.destroy(new Error('Anthropic API request timed out')); });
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

module.exports = ClaudeProvider;
