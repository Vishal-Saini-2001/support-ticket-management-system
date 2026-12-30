const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DEFAULT_TIMEOUT_MS = 4 * 60 * 1000; // 4 minutes

/**
 * Extracts generated text from a Gemini Interactions API response.
 * Scans `steps` for `model_output` entries and collects text content blocks.
 * @param {object} payload
 * @returns {string}
 */
function extractTextFromInteractionResponse(payload) {
  if (!payload || typeof payload !== 'object') {
    return '';
  }

  const steps = Array.isArray(payload.steps) ? payload.steps : [];
  const textParts = [];

  for (const step of steps) {
    if (!step || step.type !== 'model_output') {
      continue;
    }

    const contentBlocks = Array.isArray(step.content) ? step.content : [];
    for (const block of contentBlocks) {
      if (block && block.type === 'text' && typeof block.text === 'string') {
        const trimmed = block.text.trim();
        if (trimmed) {
          textParts.push(trimmed);
        }
      }
    }
  }

  return textParts.join('\n\n').trim();
}

/**
 * Maps an HTTP error status from Gemini to a safe, user-friendly ApiError.
 * Never exposes API keys, headers, or raw upstream response internals.
 * @param {number} status
 * @param {object} options
 * @returns {ApiError}
 */
function mapGeminiHttpError(status, { model, upstreamStatus, upstreamMessage }) {
  if (!env.isTest) {
    console.error('[GeminiService] Upstream HTTP error:', {
      status,
      model,
      upstreamStatus: upstreamStatus || undefined,
      upstreamMessage: upstreamMessage || undefined,
    });
  }

  if (status === 401 || status === 403) {
    return new ApiError(
      502,
      'AI service authentication failed. Please check the backend Gemini API configuration.'
    );
  }

  if (status === 429) {
    return new ApiError(
      429,
      'AI service quota or rate limit exceeded. Please try again later.'
    );
  }

  if (status === 404) {
    return new ApiError(
      502,
      'The configured AI model is unavailable. Please verify GEMINI_MODEL on the server.'
    );
  }

  if (status === 400) {
    return new ApiError(502, 'AI service could not process the request.');
  }

  if (status >= 500) {
    return new ApiError(
      502,
      'The AI service is temporarily unavailable. Please try again later.'
    );
  }

  return new ApiError(502, 'Failed to generate an AI response. Please try again later.');
}

/**
 * Sends a single stateless text generation request to the Gemini Interactions API.
 * Performs no automatic retries to conserve Free-tier quota.
 * @param {object} params
 * @param {string} params.input
 * @param {string} [params.systemInstruction]
 * @param {number} [params.temperature]
 * @param {number} [params.maxOutputTokens]
 * @param {string} [params.thinkingLevel]
 * @param {number} [params.timeoutMs]
 * @returns {Promise<{ text: string, model: string }>}
 */
async function generateText({
  input,
  systemInstruction,
  temperature = 0.4,
  maxOutputTokens = 4096,
  thinkingLevel = 'low',
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const apiKey = (env.gemini.apiKey || '').trim();
  const model = (env.gemini.model || 'gemini-4-hydrogen').trim();

  if (!apiKey) {
    throw new ApiError(
      503,
      'AI features are not configured. Please set GEMINI_API_KEY in the backend environment.'
    );
  }

  if (!input || typeof input !== 'string' || !input.trim()) {
    throw new ApiError(400, 'AI prompt input cannot be empty.');
  }

  const generationConfig = {
    temperature,
    max_output_tokens: maxOutputTokens,
  };

  if (thinkingLevel && typeof thinkingLevel === 'string') {
    generationConfig.thinking_level = thinkingLevel;
  }

  const requestBody = {
    model,
    input: input.trim(),
    store: false,
    generation_config: generationConfig,
  };

  if (systemInstruction && typeof systemInstruction === 'string' && systemInstruction.trim()) {
    requestBody.system_instruction = systemInstruction.trim();
  }

  let response;
  try {
    response = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const isTimeout =
      error?.name === 'TimeoutError' ||
      error?.name === 'AbortError' ||
      error?.code === 'ABORT_ERR';

    if (!env.isTest) {
      console.error('[GeminiService] Request failed:', {
        name: error?.name,
        message: error?.message,
        model,
      });
    }

    if (isTimeout) {
      throw new ApiError(504, 'The AI request timed out. Please try again.');
    }

    throw new ApiError(502, 'Could not connect to the AI service. Please try again later.');
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw mapGeminiHttpError(response.status, {
      model,
      upstreamStatus: payload?.error?.status,
      upstreamMessage:
        typeof payload?.error?.message === 'string'
          ? payload.error.message.slice(0, 200)
          : undefined,
    });
  }

  if (!payload || typeof payload !== 'object') {
    throw new ApiError(502, 'The AI service returned an invalid response.');
  }

  if (payload.status === 'failed' || payload.status === 'cancelled') {
    if (!env.isTest) {
      console.error('[GeminiService] Interaction did not complete:', {
        status: payload.status,
        model,
      });
    }
    throw new ApiError(502, 'The AI service could not complete the request. Please try again.');
  }

  const text = extractTextFromInteractionResponse(payload);
  if (!text) {
    if (!env.isTest) {
      console.error('[GeminiService] Empty model output received:', {
        model,
        status: payload.status,
        hasSteps: Array.isArray(payload.steps),
        stepTypes: Array.isArray(payload.steps)
          ? payload.steps.map((step) => step?.type || 'unknown')
          : [],
        usage: payload.usage || undefined,
      });
    }
    throw new ApiError(502, 'The AI service returned an empty response. Please try again.');
  }

  return { text, model };
}

module.exports = {
  GEMINI_INTERACTIONS_URL,
  extractTextFromInteractionResponse,
  generateText,
};
