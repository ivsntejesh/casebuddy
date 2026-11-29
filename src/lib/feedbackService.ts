// src/lib/feedbackService.ts
// Reads feedback/limits directly from Firestore (allowed by security rules for the owner).
// Generating feedback goes through /api/ai/feedback, which enforces the daily limit.

import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  orderBy,
  limit as firestoreLimit,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { authedFetch } from './apiClient';
import { isUserAdmin } from './adminConfig';
import { AIFeedback, DailyLimit, FeedbackStats } from '../types/feedback';

// Must match DAILY_LIMIT in src/pages/api/ai/feedback.ts (the server is the source of truth).
const DAILY_LIMIT = 3;

const todayUtc = () => new Date().toISOString().split('T')[0];

export class FeedbackService {
  // Check if feedback already exists for one of the current user's answers
  async getFeedbackForAnswer(answerId: string): Promise<AIFeedback | null> {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;

    try {
      // The userId filter is required: security rules only allow reading your own feedback.
      const q = query(
        collection(db, 'aiFeedback'),
        where('answerId', '==', answerId),
        where('userId', '==', uid),
        firestoreLimit(1)
      );
      const snapshot = await getDocs(q);
      if (snapshot.empty) return null;

      return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as AIFeedback;
    } catch (error) {
      console.error('Error fetching feedback:', error);
      return null;
    }
  }

  // Get user's daily usage stats (display only; the server enforces the limit)
  async getUserDailyStats(userId: string, userEmail: string | null): Promise<FeedbackStats> {
    if (isUserAdmin(userEmail)) {
      return { totalRequests: 0, remainingToday: 999, lastRequestDate: null };
    }

    try {
      const limitDoc = await getDoc(doc(db, 'dailyLimits', `${userId}_${todayUtc()}`));
      if (limitDoc.exists()) {
        const data = limitDoc.data() as DailyLimit;
        return {
          totalRequests: data.requestCount,
          remainingToday: Math.max(0, DAILY_LIMIT - data.requestCount),
          lastRequestDate: data.lastRequestAt?.toDate() || null,
        };
      }
    } catch (error) {
      console.error('Error fetching daily stats:', error);
    }
    return { totalRequests: 0, remainingToday: DAILY_LIMIT, lastRequestDate: null };
  }

  // Generate (or fetch existing) AI feedback for the user's answer.
  // Extra parameters are kept for existing callers; the server reads everything by answerId.
  async generateFeedback(
    answerId: string,
    _userId?: string,
    _userEmail?: string | null,
    _questionId?: string,
    _questionTitle?: string,
    _questionDescription?: string,
    _userAnswer?: string
  ): Promise<AIFeedback> {
    const data = await authedFetch<{ feedback: AIFeedback }>('/api/ai/feedback', {
      body: { answerId },
    });
    return data.feedback;
  }

  // Get all feedback for a user
  async getUserFeedbackHistory(userId: string): Promise<AIFeedback[]> {
    try {
      const q = query(
        collection(db, 'aiFeedback'),
        where('userId', '==', userId),
        orderBy('createdAt', 'desc')
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as AIFeedback[];
    } catch (error) {
      console.error('Error fetching feedback history:', error);
      return [];
    }
  }
}

export const feedbackService = new FeedbackService();
