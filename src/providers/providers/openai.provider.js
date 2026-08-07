'use strict';

const IProvider = require('../base.provider');
const prompts = require('../prompts/openai.prompts');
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
 * OpenAIProvider: Real OpenAI SDK integration extending IProvider.
 * Adheres strictly to the standardized provider response schema.
 * SDK, models, API endpoints, and JSON mode are encapsulated here only.
 */
class OpenAIProvider extends IProvider {
  constructor() {
    super('openai');
    this.model = process.env.OPENAI_MODEL || 'gpt-5.5';
    this.apiKey = process.env.OPENAI_API_KEY || null;
    this.openaiClient = null;
    this._tel = createTelemetryState();
    this.initClient();
  }

  initClient() {
    this.apiKey = process.env.OPENAI_API_KEY || null;
    this.model = process.env.OPENAI_MODEL || 'gpt-5.5';
    if (!this.apiKey) {
      this.openaiClient = null;
      return;
    }
    try {
      const OpenAI = require('openai');
      this.openaiClient = new OpenAI({ apiKey: this.apiKey });
    } catch (_) {
      this.openaiClient = null;
    }
  }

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
        message: 'OPENAI_API_KEY environment variable is not set',
      };
    }

    const startTime = Date.now();
    try {
      const res = await this._executeOperation('healthCheck', {
        system: 'Return JSON: {"status":"healthy"}',
        user: 'ping',
      }, {});
      const latency = Date.now() - startTime;
      return {
        success: res.success,
        provider: this.name,
        status: res.success ? 'HEALTHY' : 'ERROR',
        model: this.model,
        latency,
        message: res.success ? 'OpenAI API connection verified' : res.error,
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

  async _executeOperation(operationName, promptTemplate, params) {
    const startTime = Date.now();
    this.initClient();

    recordRequest(this._tel, operationName, params);

    if (!this.apiKey) {
      const executionTimeMs = Date.now() - startTime;
      const env = buildEnvelope(this.name, false, operationName, null, { model: this.model }, executionTimeMs, 'OPENAI_API_KEY environment variable is not set', this._tel);
      this._tel.lastResponse = env;
      return env;
    }

    const systemPrompt = typeof promptTemplate.system === 'string' ? promptTemplate.system : 'Return JSON ONLY';
    const userPrompt = typeof promptTemplate.user === 'function' ? promptTemplate.user(params) : String(promptTemplate.user || '');

    let parsedData = null;
    let tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    let attempts = 0;
    let lastError = null;

    try {
      const retryResult = await withRetry(async () => {
        const raw = await this._callApi(systemPrompt, userPrompt);
        const data = parseJsonStrict(raw.content, 'OpenAI');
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
      env = buildEnvelope(this.name, false, operationName, null, { model: this.model, retries: attempts }, executionTimeMs, lastError.message || String(lastError), this._tel);
    } else {
      env = buildEnvelope(this.name, true, operationName, parsedData, { model: this.model, tokens: tokenUsage, totalTokensAccumulated: this._tel.totalTokens, retries: attempts }, executionTimeMs, null, this._tel);
    }

    this._tel.lastResponse = env;
    return env;
  }

  async _callApi(systemPrompt, userPrompt) {
    if (this.openaiClient) {
      const response = await this.openaiClient.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      });
      const choice = response.choices && response.choices[0];
      const content = choice ? choice.message.content : '{}';
      const usage = response.usage ? {
        promptTokens: response.usage.prompt_tokens || 0,
        completionTokens: response.usage.completion_tokens || 0,
        totalTokens: response.usage.total_tokens || 0,
      } : { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
      return { content, usage };
    }
    return this._callHttps(systemPrompt, userPrompt);
  }

  _callHttps(systemPrompt, userPrompt) {
    return new Promise((resolve, reject) => {
      const https = require('https');
      const payload = JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      });
      const options = {
        hostname: 'api.openai.com',
        path: '/v1/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 10000,
      };
      const req = https.request(options, res => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const err = new Error(`OpenAI API HTTP ${res.statusCode}: ${data}`);
            err.status = res.statusCode;
            return reject(err);
          }
          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.message?.content || '{}';
            const usage = {
              promptTokens: parsed.usage?.prompt_tokens || 0,
              completionTokens: parsed.usage?.completion_tokens || 0,
              totalTokens: parsed.usage?.total_tokens || 0,
            };
            resolve({ content, usage });
          } catch (pErr) { reject(pErr); }
        });
      });
      req.on('error', err => reject(err));
      req.on('timeout', () => { req.destroy(new Error('OpenAI API request timed out')); });
      req.write(payload);
      req.end();
    });
  }

  getTelemetry() {
    return buildTelemetryReport(this.name, this.model, Boolean(this.apiKey), this._tel);
  }
}

module.exports = OpenAIProvider;
