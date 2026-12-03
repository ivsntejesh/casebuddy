// AI review of the user's own answer: request it, watch progress, read the four buckets.
import {
  Sparkles,
  CheckCircle2,
  TrendingUp,
  Lightbulb,
  BookOpen,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Clock,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAIFeedback } from '../hooks/useAIFeedback';
import { authedFetch } from '../lib/apiClient';

interface AIFeedbackPanelProps {
  answerId: string;
  userAnswer: string;
  /** Told whether complete feedback exists, whenever that changes. */
  onFeedbackChange?: (hasFeedback: boolean) => void;
}

const BUCKETS = [
  {
    key: 'strengths',
    title: 'Strengths',
    icon: CheckCircle2,
    card: 'bg-emerald-50 border-emerald-200',
    heading: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    dot: 'bg-emerald-500',
  },
  {
    key: 'improvements',
    title: 'Areas to improve',
    icon: TrendingUp,
    card: 'bg-amber-50 border-amber-200',
    heading: 'text-amber-900',
    iconColor: 'text-amber-600',
    dot: 'bg-amber-500',
  },
  {
    key: 'missing',
    title: 'Missing considerations',
    icon: Lightbulb,
    card: 'bg-rose-50 border-rose-200',
    heading: 'text-rose-900',
    iconColor: 'text-rose-600',
    dot: 'bg-rose-500',
  },
  {
    key: 'frameworks',
    title: 'Frameworks to try',
    icon: BookOpen,
    card: 'bg-indigo-50 border-indigo-200',
    heading: 'text-indigo-900',
    iconColor: 'text-indigo-600',
    dot: 'bg-indigo-500',
  },
] as const;

// Progress copy keyed to elapsed seconds. The server retries busy models, so long waits are expected.
const STAGES = [
  { from: 0, label: 'Reading your solution' },
  { from: 5, label: 'Checking structure, assumptions and frameworks' },
  { from: 12, label: 'Writing your personalised review' },
];

/** 👍/👎 on the student's own feedback. Ratings show up in the admin dashboard, split by model. */
function FeedbackRating({ feedbackId, initial }: { feedbackId: string; initial: 1 | -1 | null }) {
  const [rating, setRating] = useState<1 | -1 | null>(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const rate = async (value: 1 | -1) => {
    const next = rating === value ? null : value; // clicking the chosen thumb again clears it
    const previous = rating;
    setRating(next);
    setSaving(true);
    setFailed(false);
    try {
      await authedFetch('/api/ai/feedback-rating', { body: { feedbackId, rating: next ?? 0 } });
    } catch {
      setRating(previous);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const button = (value: 1 | -1, Icon: typeof ThumbsUp, label: string, active: string) => (
    <button
      type="button"
      onClick={() => rate(value)}
      disabled={saving}
      aria-pressed={rating === value}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-lg border p-2 transition disabled:opacity-60 ${
        rating === value ? active : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-700'
      }`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
      <span>{rating ? 'Thanks for the feedback!' : 'Was this review helpful?'}</span>
      {button(1, ThumbsUp, 'Helpful', 'border-emerald-300 bg-emerald-50 text-emerald-700')}
      {button(-1, ThumbsDown, 'Not helpful', 'border-rose-300 bg-rose-50 text-rose-700')}
      {failed && <span className="text-red-600">Couldn't save your rating. Please try again.</span>}
    </div>
  );
}

function resetTimeLabel() {
  const now = new Date();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return reset.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function AIFeedbackPanel({ answerId, userAnswer, onFeedbackChange }: AIFeedbackPanelProps) {
  const { status, feedback, incomplete, error, remaining, elapsed, request } = useAIFeedback(answerId, userAnswer);
  const hasFeedback = !!feedback && !incomplete;

  useEffect(() => {
    onFeedbackChange?.(hasFeedback);
  }, [hasFeedback, onFeedbackChange]);

  const unlimited = remaining !== null && remaining >= 999;
  const limitReached = remaining === 0;
  const isLimitError = !!error && /daily limit/i.test(error);

  const remainingBadge =
    remaining === null ? null : (
      <span
        className={`text-xs font-medium px-2.5 py-1 rounded-full ${
          limitReached ? 'bg-gray-100 text-gray-600' : 'bg-purple-100 text-purple-700'
        }`}
      >
        {unlimited ? 'Unlimited reviews (admin)' : `${remaining} of 3 reviews left today`}
      </span>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-600" />
          <h3 className="text-lg font-semibold text-gray-900">AI review</h3>
        </div>
        {remainingBadge}
      </div>

      {status === 'checking' && (
        <div className="grid sm:grid-cols-2 gap-3 animate-pulse">
          {[0, 1].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-gray-100" />
          ))}
        </div>
      )}

      {/* Nothing yet: call to action */}
      {(status === 'none' || (status === 'error' && !feedback)) && (
        <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 to-blue-50 p-6">
          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-white p-4">
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-red-800">{error}</p>
                {!isLimitError && (
                  <p className="text-red-700/80 mt-1">Failed reviews don't use up your daily limit.</p>
                )}
              </div>
            </div>
          )}
          <p className="text-gray-800 font-medium mb-3">Get a personalised review of your solution</p>
          <div className="grid grid-cols-2 gap-2 mb-5">
            {BUCKETS.map(({ key, title, icon: Icon, iconColor }) => (
              <div key={key} className="flex items-center gap-2 text-sm text-gray-700">
                <Icon className={`w-4 h-4 ${iconColor}`} />
                <span>{title}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={request}
              disabled={limitReached}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 px-5 py-2.5 font-medium text-white shadow-sm transition hover:from-purple-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:from-gray-300 disabled:to-gray-300"
            >
              {error && !isLimitError ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              {error && !isLimitError ? 'Try again' : 'Get AI review'}
            </button>
            {limitReached && (
              <span className="text-sm text-gray-600">Daily limit reached. Resets at {resetTimeLabel()}.</span>
            )}
            {!limitReached && <span className="text-sm text-gray-500">Usually takes 10–20 seconds</span>}
          </div>
        </div>
      )}

      {/* In progress */}
      {status === 'generating' && (
        <div className="rounded-xl border border-purple-200 bg-white p-6" aria-live="polite">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-purple-900 font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
              Reviewing your solution…
            </div>
            <span className="flex items-center gap-1 text-sm tabular-nums text-gray-500">
              <Clock className="w-4 h-4" />
              {elapsed}s
            </span>
          </div>
          <ol className="space-y-2 mb-5">
            {STAGES.map((stage, i) => {
              const next = STAGES[i + 1];
              const done = next ? elapsed >= next.from : false;
              const active = elapsed >= stage.from && !done;
              return (
                <li key={stage.label} className="flex items-center gap-2 text-sm">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : active ? (
                    <Loader2 className="w-4 h-4 animate-spin text-purple-500" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border-2 border-gray-200" />
                  )}
                  <span className={done ? 'text-gray-500' : active ? 'text-gray-900 font-medium' : 'text-gray-400'}>
                    {stage.label}
                  </span>
                </li>
              );
            })}
          </ol>
          {elapsed >= 20 && (
            <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              The AI service is busy right now, so we're trying a backup model. This can take up to a minute —
              you can keep reading your solution meanwhile.
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3 animate-pulse">
            {BUCKETS.map(({ key, card }) => (
              <div key={key} className={`h-24 rounded-xl border ${card} opacity-60`} />
            ))}
          </div>
        </div>
      )}

      {/* Result */}
      {feedback && status !== 'generating' && status !== 'checking' && (
        <>
          {status === 'error' && error && (
            <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm">
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {incomplete && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start gap-2 text-sm text-amber-900">
                <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600" />
                <span>
                  This review was cut off and is missing sections. Regenerate it — it's free and won't use a daily
                  review.
                </span>
              </div>
              <button
                onClick={request}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
              >
                <RefreshCw className="w-4 h-4" />
                Regenerate
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            {BUCKETS.map(({ key, title, icon: Icon, card, heading, iconColor, dot }) => {
              const items = (feedback.feedback as any)[key] as string[] | undefined;
              if (!items?.length) return null;
              return (
                <section key={key} className={`rounded-xl border p-4 ${card}`}>
                  <h4 className={`mb-3 flex items-center gap-2 font-semibold ${heading}`}>
                    <Icon className={`w-4 h-4 ${iconColor}`} />
                    {title}
                  </h4>
                  <ul className="space-y-2">
                    {items.map((item, i) => (
                      <li key={i} className="flex gap-2 text-sm leading-relaxed text-gray-800">
                        <span className={`mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full ${dot}`} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          {/* Very old feedback that can't be split into sections at all */}
          {BUCKETS.every(({ key }) => !((feedback.feedback as any)[key]?.length)) && feedback.feedback.content && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm whitespace-pre-wrap text-gray-800">
              {feedback.feedback.content}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {feedback.id && !incomplete && (
              <FeedbackRating
                // A regenerated review starts unrated.
                key={`${feedback.id}-${String(feedback.generatedAt?.seconds ?? feedback.generatedAt)}`}
                feedbackId={feedback.id}
                initial={feedback.rating ?? null}
              />
            )}
            {feedback.generatedAt && (
              <p className="text-xs text-gray-500">
                Generated {new Date(feedback.generatedAt?.toDate?.() || feedback.generatedAt).toLocaleString()}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
