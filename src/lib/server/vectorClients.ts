// Server-only: lazily created Pinecone/OpenAI clients.
// Created on first use (after auth), so a missing key gives a clear error instead of
// crashing the route module for every caller.
import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from 'openai';
import { recordUsage, type AiFeature, type UsageContext } from './usage';

export const INDEX_NAME = 'casebuddy-cases';
export const EMBEDDING_MODEL = 'text-embedding-3-small';

let pinecone: Pinecone | null = null;
let openai: OpenAI | null = null;

export function getPineconeIndex() {
  if (!pinecone) {
    if (!process.env.PINECONE_API_KEY) throw new Error('PINECONE_API_KEY is not configured');
    pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  }
  return pinecone.Index(INDEX_NAME);
}

/** Embeds text with OpenAI; logged to aiUsage under `feature` when `usage` is given. */
export async function embed(
  text: string,
  log?: { usage: UsageContext; feature: Extract<AiFeature, 'similar-cases' | 'index-case'> }
): Promise<number[]> {
  if (!openai) {
    if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  const started = Date.now();
  const attempt = { provider: 'openai' as const, model: EMBEDDING_MODEL, reasoningTokens: 0, outputTokens: 0 };
  try {
    const response = await openai.embeddings.create({ model: EMBEDDING_MODEL, input: text });
    const latencyMs = Date.now() - started;
    if (log) {
      await recordUsage(log.usage, {
        feature: log.feature,
        ok: true,
        error: null,
        latencyMs,
        attempts: [{ ...attempt, ok: true, error: null, latencyMs, inputTokens: response.usage?.prompt_tokens ?? 0 }],
      });
    }
    return response.data[0].embedding;
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message = err instanceof Error ? err.message : String(err);
    if (log) {
      await recordUsage(log.usage, {
        feature: log.feature,
        ok: false,
        error: message.slice(0, 200),
        latencyMs,
        attempts: [{ ...attempt, ok: false, error: message.slice(0, 200), latencyMs, inputTokens: 0 }],
      });
    }
    throw err;
  }
}
