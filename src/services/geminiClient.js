import dotenv from 'dotenv';

dotenv.config();

export const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-flash-latest'
];

/**
 * Custom exception pitched when all configured Gemini API keys / models fail.
 */
export class GeminiFallbackError extends Error {
  constructor(message, { attempts = [], status = null, code = 'GEMINI_ALL_KEYS_FAILED' } = {}) {
    super(message);
    this.name = 'GeminiFallbackError';
    this.code = code;
    this.status = status;
    this.attempts = attempts;
  }
}

function cleanKey(raw) {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function maskKey(key) {
  if (!key) return '(empty)';
  return key.length <= 4 ? '***' : `...${key.slice(-4)}`;
}

/**
 * Collect Gemini API keys in priority order from environment variables.
 * Supports:
 * - GEMINI_API_KEY="key1" or "key1,key2,key3"
 * - GEMINI_API_KEYS="key1,key2,key3"
 * - GEMINI_API_KEY_1, GEMINI_API_KEY_2, GEMINI_API_KEY_3, ... (sorted numerically)
 * - GEMINI_FALLBACK_KEY / GEMINI_FALLBACK_KEYS (comma-separated)
 */
export function getGeminiApiKeys() {
  const keys = [];
  const seen = new Set();

  const pushKeys = (rawValue) => {
    if (!rawValue) return;
    for (const part of String(rawValue).split(/[\n,;]+/)) {
      const cleaned = cleanKey(part);
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        keys.push(cleaned);
      }
    }
  };

  // 1. Primary key (or comma-separated list)
  pushKeys(process.env.GEMINI_API_KEY);

  // 2. Comma-separated list variable
  pushKeys(process.env.GEMINI_API_KEYS);

  // 3. Numbered fallback keys: GEMINI_API_KEY_1, GEMINI_API_KEY_2, ...
  const numberedEnvVars = Object.keys(process.env)
    .map((name) => {
      const match = name.match(/^GEMINI_API_KEY_(\d+)$/);
      return match ? { name, index: Number(match[1]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);

  for (const { name } of numberedEnvVars) {
    pushKeys(process.env[name]);
  }

  // 4. Optional explicit fallback env vars
  pushKeys(process.env.GEMINI_FALLBACK_KEY);
  pushKeys(process.env.GEMINI_FALLBACK_KEYS);

  return keys;
}

export function hasGeminiApiKey() {
  return getGeminiApiKeys().length > 0;
}

function extractErrorMessage(rawText) {
  if (!rawText) return 'Empty error response';
  try {
    const parsed = JSON.parse(rawText);
    return parsed?.error?.message || parsed?.message || rawText.slice(0, 300);
  } catch {
    return rawText.slice(0, 300);
  }
}

function extractCandidateText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return '';
  const nonThoughtText = parts
    .filter((part) => typeof part?.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('')
    .trim();
  if (nonThoughtText) return nonThoughtText;
  return String(parts[0]?.text || '').trim();
}

function isInvalidKeyError(status, message) {
  if (status === 401 || status === 403) return true;
  return /API_KEY_INVALID|API key not valid|API key expired|PERMISSION_DENIED/i.test(message || '');
}

/**
 * Call Gemini generateContent with sequential API key fallback and model fallback.
 *
 * Strategy:
 * - Tries each model in priority order across all configured keys (key #1 -> key #2 -> ...).
 * - On 401/403 or invalid key errors, marks that key dead for the rest of this call and jumps to the next key.
 * - On 404 (model not found), skips remaining keys for that model and jumps to the next model.
 * - On 429 (quota/rate limit), 5xx, timeout, network error, or empty response, jumps to the next key.
 * - Throws GeminiFallbackError detailing every attempted key/model if all fail.
 */
export async function callGeminiGenerateContent({
  body,
  models = DEFAULT_GEMINI_MODELS,
  timeoutMs = 15000,
  context = 'Gemini'
}) {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw new GeminiFallbackError(
      `[${context}] No Gemini API keys configured. Set GEMINI_API_KEY, GEMINI_API_KEYS, or GEMINI_API_KEY_1..N in .env.`,
      { code: 'GEMINI_NO_KEYS' }
    );
  }

  const modelList = Array.isArray(models) && models.length > 0 ? models : DEFAULT_GEMINI_MODELS;
  const attempts = [];
  const invalidKeyIndexes = new Set();
  let lastStatus = null;

  for (const modelName of modelList) {
    for (let i = 0; i < keys.length; i++) {
      if (invalidKeyIndexes.has(i)) continue;

      const apiKey = keys[i];
      const keyLabel = `key #${i + 1} (${maskKey(apiKey)})`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: controller.signal
          }
        );

        clearTimeout(timeoutId);

        if (response.ok) {
          let data;
          try {
            data = await response.json();
          } catch (parseErr) {
            const reason = `Invalid JSON response: ${parseErr.message}`;
            attempts.push({ keyIndex: i + 1, keyHint: maskKey(apiKey), model: modelName, status: response.status, reason });
            console.warn(`⚠️ [${context}] ${keyLabel} on ${modelName} returned invalid JSON; trying next key.`);
            continue;
          }

          const text = extractCandidateText(data);
          if (text) {
            return {
              text,
              data,
              model: modelName,
              keyIndex: i + 1,
              keyHint: maskKey(apiKey),
              attempts
            };
          }

          const finishReason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || 'empty_candidate';
          const reason = `Empty response text (${finishReason})`;
          attempts.push({ keyIndex: i + 1, keyHint: maskKey(apiKey), model: modelName, status: response.status, reason });
          console.warn(`⚠️ [${context}] ${keyLabel} on ${modelName} returned empty text (${finishReason}); trying next key.`);
          continue;
        }

        const errText = await response.text();
        const reason = extractErrorMessage(errText);
        lastStatus = response.status;
        attempts.push({ keyIndex: i + 1, keyHint: maskKey(apiKey), model: modelName, status: response.status, reason });

        if (response.status === 404) {
          console.warn(`⚠️ [${context}] Model ${modelName} not found (404): ${reason}. Skipping to next model.`);
          break;
        }

        if (isInvalidKeyError(response.status, reason)) {
          invalidKeyIndexes.add(i);
          console.warn(`⚠️ [${context}] ${keyLabel} rejected (${response.status}): ${reason}. Skipping this key and trying next.`);
          continue;
        }

        console.warn(`⚠️ [${context}] ${keyLabel} on ${modelName} failed (${response.status}): ${reason}. Seeking next key.`);
      } catch (err) {
        clearTimeout(timeoutId);
        const isTimeout = err?.name === 'AbortError';
        const reason = isTimeout ? `Request timed out after ${timeoutMs}ms` : (err?.message || 'Network error');
        attempts.push({ keyIndex: i + 1, keyHint: maskKey(apiKey), model: modelName, status: isTimeout ? 408 : null, reason });
        if (isTimeout) lastStatus = 408;
        console.warn(`⚠️ [${context}] ${keyLabel} on ${modelName} exception: ${reason}. Seeking next key.`);
      }
    }
  }

  const summary = attempts
    .map((a) => `key #${a.keyIndex} (${a.keyHint})/${a.model} [${a.status ?? 'ERR'}]: ${a.reason}`)
    .join(' | ');

  const error = new GeminiFallbackError(
    `[${context}] All ${keys.length} Gemini API key(s) failed across ${modelList.length} model(s). Details: ${summary || 'No attempts executed'}`,
    { attempts, status: lastStatus }
  );
  console.error(`❌ ${error.message}`);
  throw error;
}
