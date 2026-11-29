// The full experience for one case: case text, answer form, then
// Your solution / AI review / Ideal solution tabs, community solutions and similar cases.
// Used by the home page (today's case) and /case/[id] (any case).
import { useState, useEffect, KeyboardEvent } from 'react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { isUserAdmin } from '../lib/adminConfig';
import { authedFetch } from '../lib/apiClient';
import SimilarCases from './SimilarCases';
import AIFeedbackPanel from './AIFeedbackPanel';
import Markdown from './Markdown';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
  orderBy,
  doc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  increment,
} from 'firebase/firestore';
import { Question, Answer } from '../types';
import {
  CheckCircle2,
  Target,
  ThumbsUp,
  Sparkles,
  Bot,
  Loader2,
  AlertTriangle,
  RefreshCw,
  FileText,
  MessageSquare,
  Info,
} from 'lucide-react';

type Tab = 'solution' | 'review' | 'expert';

const MIN_REVIEW_LENGTH = 50;
const AI_USER_ID = 'ai-assistant';

const draftKey = (questionId: string) => `casebuddy_draft_${questionId}`;
const readDraft = (questionId: string) => {
  try {
    return localStorage.getItem(draftKey(questionId)) || '';
  } catch {
    return '';
  }
};
const writeDraft = (questionId: string, text: string) => {
  try {
    if (text) localStorage.setItem(draftKey(questionId), text);
    else localStorage.removeItem(draftKey(questionId));
  } catch {
    /* storage unavailable: drafts just aren't saved */
  }
};

export const formatDate = (date: any) => {
  if (!date) return '';
  try {
    return new Date(date?.toDate ? date.toDate() : date).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
};

export const difficultyStyle: Record<string, string> = {
  easy: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  medium: 'bg-amber-50 text-amber-700 ring-amber-200',
  hard: 'bg-rose-50 text-rose-700 ring-rose-200',
};
export const typeStyle: Record<string, string> = {
  consulting: 'bg-blue-50 text-blue-700 ring-blue-200',
  product: 'bg-purple-50 text-purple-700 ring-purple-200',
};
export const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

interface CaseWorkspaceProps {
  question: Question;
  /** Label for the highlighted badge, e.g. "Today's case". */
  badge?: string;
  /** Called once the user's answer is known (solved or not), and again on submit. */
  onSolvedChange?: (solved: boolean, justSubmitted: boolean) => void;
}

// Render with key={question.id} so all state resets when switching cases.
export default function CaseWorkspace({ question, badge, onSolvedChange }: CaseWorkspaceProps) {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user?.email);

  const [loading, setLoading] = useState(true);
  const [userAnswer, setUserAnswer] = useState<Answer | null>(null);
  const [communityAnswers, setCommunityAnswers] = useState<Answer[]>([]);
  const [aiAnswer, setAiAnswer] = useState<Answer | null>(null);

  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('solution');
  const [expandedAnswers, setExpandedAnswers] = useState<Set<string>>(new Set());

  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // ---------- data loading ----------

  useEffect(() => {
    if (!user) return;
    setDraft(readDraft(question.id));
    (async () => {
      try {
        const answersSnapshot = await getDocs(
          query(collection(db, 'answers'), where('questionId', '==', question.id), orderBy('upvotes', 'desc'))
        );
        const answers = answersSnapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as Answer[];
        const mine = answers.find((a) => a.userId === user.uid) || null;
        setUserAnswer(mine);
        setAiAnswer(answers.find((a) => a.userId === AI_USER_ID) || null);
        setCommunityAnswers(answers.filter((a) => a.userId !== AI_USER_ID && a.userId !== user.uid));
        onSolvedChange?.(!!mine, false);
      } catch (error) {
        console.error('Error fetching answers:', error);
      } finally {
        setLoading(false);
      }
    })();
    // onSolvedChange is a notification callback; reloading when it changes identity isn't wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, question.id]);

  // ---------- actions ----------

  const updateDraft = (text: string) => {
    setDraft(text);
    writeDraft(question.id, text);
  };

  const submitAnswer = async () => {
    if (!draft.trim() || !user || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const docRef = await addDoc(collection(db, 'answers'), {
        questionId: question.id,
        userId: user.uid,
        userDisplayName: user.displayName || 'Anonymous',
        content: draft,
        upvotes: 0,
        upvotedBy: [],
        createdAt: serverTimestamp(),
      });
      setUserAnswer({
        id: docRef.id,
        questionId: question.id,
        userId: user.uid,
        userDisplayName: user.displayName || 'Anonymous',
        content: draft,
        upvotes: 0,
        upvotedBy: [],
        createdAt: new Date(),
      });
      writeDraft(question.id, '');
      setDraft('');
      setTab('solution');
      onSolvedChange?.(true, true);
    } catch (error) {
      console.error('Error submitting answer:', error);
      setSubmitError("Couldn't submit your solution. Your draft is saved — please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const onDraftKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitAnswer();
    }
  };

  const handleUpvote = async (answer: Answer) => {
    if (!user) return;
    const upvoted = answer.upvotedBy.includes(user.uid);
    const apply = (a: Answer): Answer =>
      a.id !== answer.id
        ? a
        : {
            ...a,
            upvotes: a.upvotes + (upvoted ? -1 : 1),
            upvotedBy: upvoted ? a.upvotedBy.filter((id) => id !== user.uid) : [...a.upvotedBy, user.uid],
          };

    // Optimistic update, rolled back if the write fails.
    const previous = { communityAnswers, aiAnswer, userAnswer };
    setCommunityAnswers((list) => list.map(apply));
    setAiAnswer((a) => (a ? apply(a) : a));
    setUserAnswer((a) => (a ? apply(a) : a));
    try {
      await updateDoc(doc(db, 'answers', answer.id), {
        upvotedBy: upvoted ? arrayRemove(user.uid) : arrayUnion(user.uid),
        upvotes: increment(upvoted ? -1 : 1),
      });
    } catch (error) {
      console.error('Error updating upvote:', error);
      setCommunityAnswers(previous.communityAnswers);
      setAiAnswer(previous.aiAnswer);
      setUserAnswer(previous.userAnswer);
    }
  };

  // Admin: generate the ideal solution, or replace an existing one (regenerate).
  const generateAIAnswer = async (regenerate = false) => {
    if (loadingAI || !isAdmin || (aiAnswer && !regenerate)) return;
    if (regenerate && !confirm('Replace the current solution for everyone? Its upvotes will be reset.')) return;
    setLoadingAI(true);
    setAiError(null);
    try {
      const { answer } = await authedFetch<{ answer: Answer }>('/api/ai/case-analysis', {
        body: { questionId: question.id, regenerate },
      });
      setAiAnswer(answer);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Failed to generate the ideal solution');
    } finally {
      setLoadingAI(false);
    }
  };

  const toggleExpanded = (id: string) =>
    setExpandedAnswers((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // ---------- render helpers ----------

  const renderUpvote = (answer: Answer) => {
    const upvoted = !!user && answer.upvotedBy.includes(user.uid);
    return (
      <button
        onClick={() => handleUpvote(answer)}
        aria-pressed={upvoted}
        title={upvoted ? 'Remove upvote' : 'Upvote'}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ring-1 transition ${
          upvoted
            ? 'bg-blue-600 text-white ring-blue-600'
            : 'bg-white text-gray-600 ring-gray-200 hover:bg-blue-50 hover:text-blue-700 hover:ring-blue-200'
        }`}
      >
        <ThumbsUp className="h-4 w-4" />
        {answer.upvotes}
      </button>
    );
  };

  const wordCount = draft.trim() ? draft.trim().split(/\s+/).length : 0;
  const reviewReady = draft.trim().length >= MIN_REVIEW_LENGTH;
  const showExpertTab = !!aiAnswer || isAdmin;

  const tabs: { id: Tab; label: string; icon: typeof FileText; hidden?: boolean }[] = [
    { id: 'solution', label: 'Your solution', icon: FileText },
    { id: 'review', label: 'AI review', icon: Sparkles },
    { id: 'expert', label: 'Ideal solution', icon: Bot, hidden: !showExpertTab },
  ];

  return (
    <div className="space-y-6">
      {/* Case card */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="p-6 sm:p-8">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {badge && (
              <span className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                {badge}
              </span>
            )}
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${typeStyle[question.type] || ''}`}>
              {capitalize(question.type)}
            </span>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${difficultyStyle[question.difficulty] || ''}`}>
              {capitalize(question.difficulty)}
            </span>
            {userAnswer && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Solved
              </span>
            )}
          </div>

          <h2 className="mb-4 text-2xl font-bold text-gray-900 sm:text-3xl">{question.title}</h2>

          <div className="rounded-xl border-l-4 border-blue-500 bg-gray-50 p-5">
            <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{question.description}</p>
          </div>
        </div>

        {loading ? (
          <div className="border-t border-gray-100 p-6 sm:p-8">
            <div className="h-48 animate-pulse rounded-xl bg-gray-100" />
          </div>
        ) : !userAnswer ? (
          /* ---------- Answer form ---------- */
          <div className="border-t border-gray-100 bg-gray-50/60 p-6 sm:p-8">
            <label htmlFor="solution" className="mb-2 block text-lg font-semibold text-gray-900">
              Your solution
            </label>
            <p className="mb-3 text-sm text-gray-600">
              Structure your approach, state your assumptions, show the numbers and end with a recommendation.
            </p>
            <textarea
              id="solution"
              value={draft}
              onChange={(e) => updateDraft(e.target.value)}
              onKeyDown={onDraftKeyDown}
              placeholder="e.g. I'd start by clarifying the objective… My framework is… Key assumptions… Recommendation…"
              className="h-64 w-full resize-y rounded-xl border border-gray-300 bg-white p-4 leading-relaxed focus:border-transparent focus:ring-2 focus:ring-blue-500"
              disabled={submitting}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
              <span>
                {wordCount} words · {draft.length} characters
                {draft && ' · draft saved on this device'}
              </span>
              <span className={reviewReady ? 'text-emerald-600' : ''}>
                {reviewReady ? '✓ Long enough for an AI review' : `AI review needs ${MIN_REVIEW_LENGTH}+ characters`}
              </span>
            </div>

            {submitError && (
              <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertTriangle className="h-4 w-4" /> {submitError}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-sm text-gray-500">
                <Info className="h-4 w-4" /> Solutions can't be edited after submitting.
              </p>
              <button
                onClick={submitAnswer}
                disabled={!draft.trim() || submitting}
                title="Ctrl + Enter"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />}
                {submitting ? 'Submitting…' : 'Submit solution'}
              </button>
            </div>
          </div>
        ) : (
          /* ---------- Solved: toggle between solution / AI review / ideal solution ---------- */
          <div className="border-t border-gray-100">
            <div className="px-6 pt-5 sm:px-8">
              <div role="tablist" aria-label="Solution views" className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1">
                {tabs
                  .filter((t) => !t.hidden)
                  .map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={tab === id}
                      onClick={() => setTab(id)}
                      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                        tab === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${tab === id && id !== 'solution' ? 'text-purple-600' : ''}`} />
                      {label}
                    </button>
                  ))}
              </div>
            </div>

            {/* Panels stay mounted (just hidden) so switching tabs never loses an in-progress review. */}
            <div role="tabpanel" hidden={tab !== 'solution'} className="p-6 sm:p-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-gray-500">Submitted {formatDate(userAnswer.createdAt)}</p>
                {renderUpvote(userAnswer)}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{userAnswer.content}</p>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-purple-50 p-4">
                <p className="text-sm text-purple-900">See your strengths, gaps and frameworks you could have used.</p>
                <button
                  onClick={() => setTab('review')}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-purple-700 shadow-sm ring-1 ring-purple-200 hover:bg-purple-100"
                >
                  <Sparkles className="h-4 w-4" /> Open AI review
                </button>
              </div>
            </div>

            <div role="tabpanel" hidden={tab !== 'review'} className="p-6 sm:p-8">
              <AIFeedbackPanel answerId={userAnswer.id} userAnswer={userAnswer.content} />
            </div>

            {showExpertTab && (
              <div role="tabpanel" hidden={tab !== 'expert'} className="p-6 sm:p-8">
                {aiError && (
                  <p className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                    <AlertTriangle className="h-4 w-4 flex-shrink-0" /> {aiError}
                  </p>
                )}
                {loadingAI && (
                  <div className="mb-4 flex items-center gap-3 rounded-xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-900">
                    <Loader2 className="h-5 w-5 flex-shrink-0 animate-spin" />
                    Writing the ideal solution… this usually takes 30–60 seconds.
                  </div>
                )}

                {aiAnswer ? (
                  <>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bot className="h-5 w-5 text-purple-600" />
                        <h3 className="text-lg font-semibold text-gray-900">Ideal solution</h3>
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
                          AI generated
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {isAdmin && aiAnswer.solutionFormat && !loadingAI && (
                          <button
                            onClick={() => generateAIAnswer(true)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                          </button>
                        )}
                        {renderUpvote(aiAnswer)}
                      </div>
                    </div>
                    <p className="mb-5 text-sm text-gray-500">
                      How a strong candidate would answer this case. Compare it with your solution.
                    </p>

                    {/* Older analyses were coaching notes, not full answers. */}
                    {!aiAnswer.solutionFormat && isAdmin && !loadingAI && (
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
                        <p className="text-sm text-amber-900">
                          This is an older-style analysis (approach notes), not a full ideal solution.
                        </p>
                        <button
                          onClick={() => generateAIAnswer(true)}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
                        >
                          <RefreshCw className="h-4 w-4" /> Regenerate as ideal solution
                        </button>
                      </div>
                    )}

                    <div className={loadingAI ? 'opacity-50' : ''}>
                      <Markdown text={aiAnswer.content} />
                    </div>
                  </>
                ) : (
                  !loadingAI && (
                    <div className="rounded-xl border-2 border-dashed border-purple-200 p-8 text-center">
                      <Bot className="mx-auto mb-3 h-10 w-10 text-purple-400" />
                      <h3 className="mb-1 font-semibold text-gray-900">No ideal solution yet</h3>
                      <p className="mb-4 text-sm text-gray-600">
                        As an admin you can generate the ideal answer to this case for everyone to compare against.
                      </p>
                      <button
                        onClick={() => generateAIAnswer()}
                        className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 px-5 py-2.5 font-medium text-white hover:from-purple-700 hover:to-blue-700"
                      >
                        {aiError ? <RefreshCw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                        {aiError ? 'Try again' : 'Generate ideal solution'}
                      </button>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Community solutions */}
      {!loading && (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-4 flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold text-gray-900">Community solutions</h3>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
              {communityAnswers.length}
            </span>
          </div>

          {!userAnswer ? (
            <p className="rounded-xl bg-gray-50 p-5 text-sm text-gray-600">
              {communityAnswers.length > 0
                ? `Submit your solution to unlock ${communityAnswers.length} solution${communityAnswers.length === 1 ? '' : 's'} from other students. Trying first is how you learn the most.`
                : 'Be the first to solve this case!'}
            </p>
          ) : communityAnswers.length === 0 ? (
            <p className="rounded-xl bg-gray-50 p-5 text-sm text-gray-600">
              You're the first to solve this case. Check back later to compare approaches.
            </p>
          ) : (
            <div className="space-y-3">
              {communityAnswers.map((answer) => {
                const expanded = expandedAnswers.has(answer.id);
                const long = answer.content.length > 400;
                return (
                  <div key={answer.id} className="rounded-xl border border-gray-200 p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
                          {(answer.userDisplayName || '?').charAt(0).toUpperCase()}
                        </div>
                        <span className="truncate font-medium text-gray-900">{answer.userDisplayName}</span>
                        <span className="flex-shrink-0 text-xs text-gray-500">{formatDate(answer.createdAt)}</span>
                      </div>
                      {renderUpvote(answer)}
                    </div>
                    <p
                      className={`whitespace-pre-wrap text-sm leading-relaxed text-gray-800 ${
                        long && !expanded ? 'line-clamp-5' : ''
                      }`}
                    >
                      {answer.content}
                    </p>
                    {long && (
                      <button
                        onClick={() => toggleExpanded(answer.id)}
                        className="mt-2 text-sm font-medium text-blue-700 hover:text-blue-800"
                      >
                        {expanded ? 'Show less' : 'Read full solution'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {userAnswer && (
        <SimilarCases
          questionId={question.id}
          questionTitle={question.title}
          questionDescription={question.description}
          questionType={question.type}
          questionDifficulty={question.difficulty}
        />
      )}
    </div>
  );
}
