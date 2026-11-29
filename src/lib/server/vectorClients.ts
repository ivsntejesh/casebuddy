// Server-only: lazily created Pinecone/OpenAI clients.
// Created on first use (after auth), so a missing key gives a clear error instead of
// crashing the route module for every caller.
import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from 'openai';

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

export async function embed(text: string): Promise<number[]> {
  if (!openai) {
    if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  const response = await openai.embeddings.create({ model: EMBEDDING_MODEL, input: text });
  return response.data[0].embedding;
}
