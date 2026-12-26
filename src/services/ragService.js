import dotenv from 'dotenv';
import { getEmbedding } from './embeddingService.js';
import { ingestEmbedding, queryTopK, fetchAllForUser, removeEmbeddingBySourceId } from './vectorStoreService.js';
import { callGeminiGenerateContent, hasGeminiApiKey } from './geminiClient.js';

dotenv.config();

export { removeEmbeddingBySourceId };

export async function ingestTextForRag({ userId = 'default_user', sourceId = null, text = '' }) {
  const embedding = await getEmbedding(text);
  return ingestEmbedding({ userId, sourceId, text, embedding });
}

// Expose callLLM for agent usage with Gemini and OpenAI support
export async function callLLM(prompt, maxTokens = 512) {
  // 1. Google Gemini Flash (with multi-key and model fallback)
  if (hasGeminiApiKey()) {
    try {
      const result = await callGeminiGenerateContent({
        timeoutMs: 20000,
        context: 'Gemini RAG LLM',
        body: {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            temperature: 0.2
          }
        }
      });
      if (result.text) return result.text.trim();
    } catch (e) {
      console.error('❌ Gemini LLM fallback exhausted:', e.message);
    }
  }

  // 2. OpenAI fallback
  if (process.env.OPENAI_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY.trim()}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{ role: 'system', content: prompt }],
          max_tokens: maxTokens
        }),
        signal: controller.signal
      });
      if (res.ok) {
        const d = await res.json();
        const content = d?.choices?.[0]?.message?.content?.trim();
        if (content) return content;
      }
    } catch (e) {
      console.warn('⚠️ OpenAI LLM call failed:', e.message);
    } finally {
      clearTimeout(timer);
    }
  }

  // Deterministic fallback
  return prompt.slice(0, Math.min(1000, prompt.length));
}

export async function queryRag({ userId = 'default_user', query = '', k = 4 }) {
  const qEmb = await getEmbedding(query);
  const results = await queryTopK({ userId, queryEmbedding: qEmb, k });
  const contextText = results.results.map(r => `- ${r.text}`).join('\n');

  const prompt = `You are an expert Personal Finance and Investment AI Advisor for LigthsON. Answer the user's question clearly, concisely, and actionably.
If the question is about investments, portfolio allocation, mutual funds, stocks, FD/RD, savings, or FIRE planning, provide structured, friendly guidance.

User's Financial Context:
${contextText || 'No recorded history available.'}

User Question: ${query}

Provide a helpful, direct 2-3 paragraph answer with bullet points if appropriate.`;
  const summary = await callLLM(prompt, 512);
  return { results: results.results, summary, answer: summary };
}

export async function summarizeFullHistory({ userId = 'default_user' }) {
  const items = await fetchAllForUser(userId);
  const combined = items.map(i => i.text).join('\n');
  const prompt = `You are a financial advisor. Create a concise summary of the user's spending history below. Mention total recorded records, top spend categories, and 2 helpful tips.\n\nTransactions:\n${combined || 'No transactions recorded yet.'}`;
  const summary = await callLLM(prompt, 1024);
  return { count: items.length, summary, answer: summary };
}
