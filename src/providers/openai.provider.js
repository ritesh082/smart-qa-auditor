'use strict';

const IProvider = require('./base.provider');
const prompts = require('./prompts/openai.prompts');

/**
 * OpenAIProvider: Real OpenAI SDK integration extending IProvider.
 * Adheres strictly to the standardized provider response schema.
 */
class OpenAIProvider extends IProvider {
  constructor() {
    super('openai');
    this.model = process.env.OPENAI_MODEL || 'gpt-5.5';
    this.apiKey = process.env.OPENAI_API_KEY || null;

    // Telemetry & Statistics
    this.lastRequest = null;
    this.lastResponse = null;
    this.totalPromptTokens = 0;
    this.totalCompletionTokens = 0;
    this.totalTokens = 0;
    this.totalRequests = 0;
    this.totalLatencyMs = 0;

    this.openaiClient = null;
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
    return this.executeOperation('generateTestCases', prompts.generateTestCases, params);
  }

  async analyzeFailure(params = {}) {
    return this.executeOperation('analyzeFailure', prompts.analyzeFailure, params);
  }

  async summarizeReport(params = {}) {
    return this.executeOperation('summarizeReport', prompts.summarizeReport, params);
  }

  async healthCheck() {
    this.initClient();
    const hasKey = Boolean(this.apiKey);

    if (!hasKey) {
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
      const res = await this.executeOperation('healthCheck', {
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

  /**
   * Internal operation runner with prompt formatting, retries, token tracking, and normalized envelope output.
   */
  async executeOperation(operationName, promptTemplate, params) {
    const startTime = Date.now();
    this.initClient();

    this.lastRequest = {
      operation: operationName,
      params,
      timestamp: new Date().toISOString(),
    };

    if (!this.apiKey) {
      const executionTimeMs = Date.now() - startTime;
      const failEnvelope = this.createEnvelope(false, operationName, null, { model: this.model }, executionTimeMs, 'OPENAI_API_KEY environment variable is not set');
      this.lastResponse = failEnvelope;
      return failEnvelope;
    }

    const systemPrompt = typeof promptTemplate.system === 'string' ? promptTemplate.system : 'Return JSON ONLY';
    const userPrompt = typeof promptTemplate.user === 'function' ? promptTemplate.user(params) : String(promptTemplate.user || '');

    const maxRetries = 2; // Maximum 2 retries (3 total attempts)
    let attempt = 0;
    let lastError = null;
    let parsedData = null;
    let tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    while (attempt <= maxRetries) {
      try {
        const rawResult = await this.callOpenAiApi(systemPrompt, userPrompt);
        parsedData = this.parseJsonStrict(rawResult.content);
        tokenUsage = rawResult.usage;
        this.recordTokenUsage(tokenUsage);
        lastError = null;
        break; // Success!
      } catch (err) {
        lastError = err;
        const isRetriable = this.isRetriableError(err);
        if (!isRetriable || attempt >= maxRetries) {
          break; // Do NOT retry
        }
        attempt += 1;
        await new Promise(r => setTimeout(r, attempt * 300)); // exponential backoff delay
      }
    }

    const executionTimeMs = Date.now() - startTime;
    this.totalRequests += 1;
    this.totalLatencyMs += executionTimeMs;

    if (lastError) {
      const errorEnvelope = this.createEnvelope(
        false,
        operationName,
        null,
        { model: this.model, retries: attempt },
        executionTimeMs,
        lastError.message || String(lastError)
      );
      this.lastResponse = errorEnvelope;
      return errorEnvelope;
    }

    const successEnvelope = this.createEnvelope(
      true,
      operationName,
      parsedData,
      {
        model: this.model,
        tokens: tokenUsage,
        totalTokensAccumulated: this.totalTokens,
        retries: attempt,
      },
      executionTimeMs,
      null
    );

    this.lastResponse = successEnvelope;
    return successEnvelope;
  }

  async callOpenAiApi(systemPrompt, userPrompt) {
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

    return this.callOpenAiHttps(systemPrompt, userPrompt);
  }

  callOpenAiHttps(systemPrompt, userPrompt) {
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
          } catch (pErr) {
            reject(pErr);
          }
        });
      });

      req.on('error', err => reject(err));
      req.on('timeout', () => { req.destroy(new Error('OpenAI API request timed out')); });
      req.write(payload);
      req.end();
    });
  }

  isRetriableError(err) {
    if (!err) return false;
    const status = err.status || err.statusCode;
    if (status === 429) return true; // Rate limits
    if (status >= 500 && status <= 599) return true; // Temporary server errors
    if (err.message && (err.message.includes('timed out') || err.message.includes('ECONNRESET') || err.message.includes('ENOTFOUND'))) {
      return true; // Network failures
    }
    return false; // Do NOT retry 400, 401, or JSON parsing errors
  }

  parseJsonStrict(contentStr) {
    if (!contentStr) throw new Error('Empty response content from OpenAI');
    let cleaned = contentStr.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    }
    return JSON.parse(cleaned);
  }

  recordTokenUsage(usage) {
    const p = usage.promptTokens || 0;
    const c = usage.completionTokens || 0;
    const t = usage.totalTokens || (p + c);
    this.totalPromptTokens += p;
    this.totalCompletionTokens += c;
    this.totalTokens += t;
  }

  createEnvelope(success, operation, data, metadata, executionTimeMs, error) {
    return {
      success,
      provider: this.name,
      operation,
      data,
      metadata: {
        ...metadata,
        tokenStats: {
          promptTokens: this.totalPromptTokens,
          completionTokens: this.totalCompletionTokens,
          totalTokens: this.totalTokens,
        },
      },
      executionTimeMs,
      error,
    };
  }

  getTelemetry() {
    const avgLatency = this.totalRequests > 0 ? Math.round(this.totalLatencyMs / this.totalRequests) : 0;
    return {
      model: this.model,
      apiKeyConfigured: Boolean(this.apiKey),
      totalRequests: this.totalRequests,
      promptTokens: this.totalPromptTokens,
      completionTokens: this.totalCompletionTokens,
      totalTokens: this.totalTokens,
      averageLatencyMs: avgLatency,
      lastRequest: this.lastRequest,
      lastResponse: this.lastResponse,
    };
  }
}

module.exports = OpenAIProvider;
