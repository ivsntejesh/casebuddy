// src/lib/vectordb.ts - client wrapper around the authenticated vector DB API routes
import { authedFetch } from './apiClient';

export interface SimilarCase {
  questionId: string;
  title: string;
  description: string;
  type: string;
  difficulty: string;
  similarity: number;
  totalAnswers?: number;
  avgUpvotes?: number;
}

export class VectorDBService {
  /**
   * Find similar cases. The server looks the case up by ID, so title and
   * description are kept in the signature only for existing callers.
   */
  async findSimilarCases(
    questionId: string,
    _title: string,
    _description: string,
    topK: number = 5
  ): Promise<SimilarCase[]> {
    try {
      const data = await authedFetch<{ similarCases: SimilarCase[] }>('/api/similar-cases', {
        body: { questionId, topK },
      });
      return data.similarCases;
    } catch (error) {
      console.error('Error finding similar cases:', error);
      return [];
    }
  }

  /**
   * Index a case (admin only). The server reads the case from Firestore by ID.
   */
  async indexCase(
    questionId: string,
    title: string,
    _description?: string,
    _type?: 'consulting' | 'product',
    _difficulty?: 'easy' | 'medium' | 'hard'
  ): Promise<void> {
    await authedFetch('/api/index-case', { body: { questionId } });
    console.log(`✅ Indexed case: ${title}`);
  }

  /**
   * Health check for vector DB (admin only)
   */
  async healthCheck(): Promise<boolean> {
    try {
      await authedFetch('/api/vectordb-health', { method: 'GET' });
      return true;
    } catch (error) {
      console.error('❌ Pinecone health check failed:', error);
      return false;
    }
  }
}

export const vectorDBService = new VectorDBService();
