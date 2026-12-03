// Server-only: AI prices stored in Firestore (settings/aiPricing), edited from the admin page.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin';
import { DEFAULT_PRICING, type AiPricing } from '../aiPricing';

const pricingDoc = () => adminDb().collection('settings').doc('aiPricing');

export async function loadPricing(): Promise<AiPricing> {
  const snap = await pricingDoc().get();
  if (!snap.exists) return DEFAULT_PRICING;
  const data = snap.data()!;
  return {
    models: Array.isArray(data.models) ? data.models : [],
    freeProviders: Array.isArray(data.freeProviders) ? data.freeProviders : [],
    updatedAt: data.updatedAt?.toDate?.().toISOString() ?? null,
  };
}

export async function savePricing(pricing: AiPricing, updatedBy: string): Promise<void> {
  await pricingDoc().set({
    models: pricing.models,
    freeProviders: pricing.freeProviders,
    updatedBy,
    updatedAt: FieldValue.serverTimestamp(),
  });
}
