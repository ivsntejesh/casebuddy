// AI prices, shared by the server (cost calculation) and the admin dashboard (price editor).
// Prices live in Firestore (settings/aiPricing), edited from the admin page, so they can follow
// the providers' price lists without a redeploy. Cost is calculated when the dashboard loads,
// so changing a price re-prices all logged usage.

export type AiProvider = 'gemini' | 'openai';

export interface ModelPrice {
  provider: AiProvider;
  model: string;
  /** USD per 1M input tokens. */
  inputPerM: number;
  /** USD per 1M output tokens (reasoning/"thinking" tokens are billed as output). */
  outputPerM: number;
}

export interface AiPricing {
  models: ModelPrice[];
  /** Providers on a free tier: their usage costs $0, but the dashboard still shows what it would cost. */
  freeProviders: AiProvider[];
  updatedAt?: string | null;
}

// No prices are assumed: until an admin enters them, cost shows as "not priced".
export const DEFAULT_PRICING: AiPricing = { models: [], freeProviders: ['gemini'] };

export interface CostResult {
  /** What you actually pay (0 for free-tier providers); null if the model has no price yet. */
  cost: number | null;
  /** What it would cost at list price, ignoring free tiers; null if the model has no price yet. */
  listCost: number | null;
}

export function priceFor(pricing: AiPricing, provider: string, model: string): ModelPrice | undefined {
  return pricing.models.find((m) => m.provider === provider && m.model === model);
}

export function costOf(
  pricing: AiPricing,
  provider: string,
  model: string,
  inputTokens: number,
  outputTokens: number
): CostResult {
  const price = priceFor(pricing, provider, model);
  if (!price) return { cost: null, listCost: null };
  const listCost = (inputTokens * price.inputPerM + outputTokens * price.outputPerM) / 1_000_000;
  const free = pricing.freeProviders.includes(provider as AiProvider);
  return { cost: free ? 0 : listCost, listCost };
}

/** Validates pricing sent by the admin page. Throws a readable message when it's malformed. */
export function parsePricing(input: any): AiPricing {
  if (!input || !Array.isArray(input.models)) throw new Error('models must be a list');
  const providers: AiProvider[] = ['gemini', 'openai'];
  const seen = new Set<string>();
  const models = input.models.map((m: any) => {
    if (!providers.includes(m?.provider)) throw new Error(`Unknown provider "${m?.provider}"`);
    const model = typeof m.model === 'string' ? m.model.trim() : '';
    if (!model || model.length > 100) throw new Error('Each price needs a model name');
    const key = `${m.provider}:${model}`;
    if (seen.has(key)) throw new Error(`${key} is listed twice`);
    seen.add(key);
    const inputPerM = Number(m.inputPerM);
    const outputPerM = Number(m.outputPerM);
    if (![inputPerM, outputPerM].every((n) => Number.isFinite(n) && n >= 0 && n < 10_000)) {
      throw new Error(`Prices for ${model} must be numbers between 0 and 10000`);
    }
    return { provider: m.provider, model, inputPerM, outputPerM } as ModelPrice;
  });
  const freeProviders = Array.isArray(input.freeProviders)
    ? providers.filter((p) => input.freeProviders.includes(p))
    : [];
  return { models, freeProviders };
}
