// Loads and requests AI feedback for one answer. Shared by the home page panel and the
// Past Questions modal so both behave the same way.
import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import { feedbackService } from '../lib/feedbackService';
import { normalizeFeedback, isFeedbackComplete } from '../lib/feedbackParser';
import { AIFeedback } from '../types/feedback';

export type FeedbackStatus = 'checking' | 'none' | 'generating' | 'ready' | 'error';

const MIN_ANSWER_LENGTH = 50;

function normalize(f: AIFeedback): AIFeedback {
  return { ...f, feedback: { ...f.feedback, ...normalizeFeedback(f.feedback) } };
}

export function useAIFeedback(answerId: string, answerText: string) {
  const [status, setStatus] = useState<FeedbackStatus>('checking');
  const [feedback, setFeedback] = useState<AIFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshRemaining = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    const stats = await feedbackService.getUserDailyStats(user.uid, user.email);
    setRemaining(stats.remainingToday);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('checking');
    setFeedback(null);
    setError(null);
    (async () => {
      const existing = await feedbackService.getFeedbackForAnswer(answerId);
      if (cancelled) return;
      if (existing) {
        setFeedback(normalize(existing));
        setStatus('ready');
      } else {
        setStatus('none');
      }
      refreshRemaining();
    })();
    return () => {
      cancelled = true;
    };
  }, [answerId, refreshRemaining]);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const request = useCallback(async () => {
    if (answerText.trim().length < MIN_ANSWER_LENGTH) {
      setError(
        `AI review needs a more detailed solution (at least ${MIN_ANSWER_LENGTH} characters) covering your approach, assumptions and reasoning.`
      );
      setStatus('error');
      return;
    }

    setStatus('generating');
    setError(null);
    setElapsed(0);
    const started = Date.now();
    timer.current = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);

    try {
      const result = await feedbackService.generateFeedback(answerId);
      setFeedback(normalize(result.feedback));
      setStatus('ready');
      if (result.remaining !== null) setRemaining(result.remaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate feedback. Please try again.');
      setStatus('error');
    } finally {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    }
  }, [answerId, answerText]);

  const complete = feedback ? isFeedbackComplete(feedback.feedback) : false;

  return {
    status,
    feedback,
    /** Feedback exists but is missing a section (old, cut-off response). */
    incomplete: status === 'ready' && !complete,
    hadFeedbackBefore: !!feedback,
    error,
    remaining,
    elapsed,
    request,
  };
}
