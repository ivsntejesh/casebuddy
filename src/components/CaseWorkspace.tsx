// The full experience for one case. Split screen: the case stays on the left while the right side
// walks through numbered steps as tabs: 1 Your solution, 2 AI review, 3 Ideal answer, 4 Community.
// Steps 2-4 unlock once you submit; admins always see 3-4. Similar cases follow below.
// Used by the home page (today's case) and /case/[id] (any case).
// Signed-out visitors (landing page, public case pages) can read the case and write a draft; pressing
// Submit signs them in with Google and then submits that draft automatically.
import { useState, useEffect, KeyboardEvent } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { useGoogleSignIn } from '../hooks/useGoogleSignIn';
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
  MessageSquare,
  Info,
  Lock,
  PenLine,
  Lightbulb,
  ChevronDown,
  Check,
  ArrowRight,
} from 'lucide-react';

type Tab = 'solution' | 'review' | 'expert' | 'community';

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

// Set when a signed-out visitor presses Submit; the workspace submits their draft once they are signed in.
const PENDING_KEY = 'casebuddy_pending_submit';
const setPendingSubmit = (questionId: string | null) => {
  try {
    if (questionId) sessionStorage.setItem(PENDING_KEY, questionId);
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage unavailable */
  }
};
const takePendingSubmit = (questionId: string) => {
  try {
    if (sessionStorage.getItem(PENDING_KEY) !== questionId) return false;
    sessionStorage.removeItem(PENDING_KEY);
    return true;
  } catch {
    return false;
  }
};

import { capitalize, difficultyStyle, formatDate, typeStyle } from './ui';
// Re-exported for older imports; new code should import from './ui'.
export { capitalize, difficultyStyle, formatDate, typeStyle };

interface CaseWorkspaceProps {
  question: Question;
  /** Label for the highlighted badge, e.g. "Today's case". */
  badge?: string;
  /** Called once the user's answer is known (solved or not), and again on submit. */
  onSolvedChange?: (solved: boolean, justSubmitted: boolean) => void;
  /** For signed-out visitors, from the server: what the locked tabs would contain. */
  publicInfo?: { hasIdeal: boolean; communityCount: number };
}

// Render with key={question.id} so all state resets when switching cases.
export default function CaseWorkspace({ question, badge, onSolvedChange, publicInfo }: CaseWorkspaceProps) {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user?.email);
  const guest = !user;
  const { signIn, isSigningIn, error: signInError } = useGoogleSignIn();
  /** Shown after sign-in when the visitor had already solved this case, so the draft wasn't submitted. */
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [userAnswer, setUserAnswer] = useState<Answer | null>(null);
  const [communityAnswers, setCommunityAnswers] = useState<Answer[]>([]);
  const [aiAnswer, setAiAnswer] = useState<Answer | null>(null);

  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('solution');
  /** Whether complete AI feedback exists for the user's answer (marks step 2 done). */
  const [hasReview, setHasReview] = useState(false);
  const [expandedAnswers, setExpandedAnswers] = useState<Set<string>>(new Set());

  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // ---------- data loading ----------

  useEffect(() => {
    const savedDraft = readDraft(question.id);
    setDraft(savedDraft);
    if (!user) {
      // Visitors only see the case and their draft; answers need an account.
      setLoading(false);
      return;
    }
    setLoading(true);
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

        // They pressed Submit before signing in: submit that draft now, unless they had already solved it.
        if (takePendingSubmit(question.id) && savedDraft.trim()) {
          if (mine) {
            setPendingNotice(
              "You'd already solved this case, so your new answer wasn't submitted. It's still saved on this device."
            );
          } else {
            await submitText(savedDraft, user);
          }
        }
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
    if (!draft.trim() || submitting) return;
    if (!user) {
      // Remember to submit after sign-in; the draft is already saved on this device.
      writeDraft(question.id, draft);
      setPendingSubmit(question.id);
      const signedIn = await signIn();
      if (!signedIn) setPendingSubmit(null);
      return;
    }
    await submitText(draft, user);
  };

  const submitText = async (text: string, user: User) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const docRef = await addDoc(collection(db, 'answers'), {
        questionId: question.id,
        userId: user.uid,
        userDisplayName: user.displayName || 'Anonymous',
        content: text,
        upvotes: 0,
        upvotedBy: [],
        createdAt: serverTimestamp(),
      });
      setUserAnswer({
        id: docRef.id,
        questionId: question.id,
        userId: user.uid,
        userDisplayName: user.displayName || 'Anonymous',
        content: text,
        upvotes: 0,
        upvotedBy: [],
        createdAt: new Date(),
      });
      writeDraft(question.id, '');
      setDraft('');
      setTab('review'); // the natural next step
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
  const solved = !!userAnswer;
  // Students see the ideal answer and community solutions only after submitting; admins always can.
  const unlocked = solved || isAdmin;
  const adminPreview = isAdmin && !solved;
  const adminPreviewNote = adminPreview && (
    <p className="mb-4 flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-xs text-gray-600">
      <Info className="h-3.5 w-3.5 flex-shrink-0" /> Admin view: others see this only after submitting their solution.
    </p>
  );
  const showExpertTab = guest ? !!publicInfo?.hasIdeal : !!aiAnswer || isAdmin;
  const communityCount = guest ? publicInfo?.communityCount ?? 0 : communityAnswers.length;

  // `short` labels are used on phones so all four steps fit without scrolling.
  const tabs: { id: Tab; label: string; short: string; locked: boolean; done: boolean; count?: number; hidden?: boolean }[] = [
    { id: 'solution', label: 'Your solution', short: 'Solution', locked: false, done: solved },
    { id: 'review', label: 'AI review', short: 'Review', locked: !solved, done: hasReview },
    { id: 'expert', label: 'Ideal answer', short: 'Ideal', locked: !unlocked, done: false, hidden: !showExpertTab },
    { id: 'community', label: 'Community', short: 'Community', locked: !unlocked, done: false, count: communityCount },
  ];
  const visibleTabs = tabs.filter((t) => !t.hidden);

  const lockedPanel = (title: string, text: string) => (
    <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-gray-200">
      {/* Visitors see a blurred shape of what's inside. Placeholder bars only: real answers are never sent to them. */}
      {guest && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 space-y-3 p-6 blur-[3px]">
          {[92, 78, 85, 60, 88, 70, 82, 55].map((w, i) => (
            <div key={i} className={`h-3 rounded-full ${i % 4 === 0 ? 'bg-blue-100' : 'bg-gray-100'}`} style={{ width: `${w}%` }} />
          ))}
        </div>
      )}
      <div className={`relative p-8 text-center ${guest ? 'bg-white/70' : ''}`}>
        <Lock className="mx-auto mb-3 h-8 w-8 text-gray-300" />
        <h3 className="mb-1 font-semibold text-gray-900">{title}</h3>
        <p className="mx-auto mb-4 max-w-sm text-sm text-gray-600">{text}</p>
        <button
          onClick={() => setTab('solution')}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <PenLine className="h-4 w-4" /> Write your solution
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ---------- Left: the case, kept on screen while you work ---------- */}
        <aside className="min-w-0 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center gap-2">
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
              {solved && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Solved
                </span>
              )}
            </div>

            <h2 className="mb-4 text-2xl font-bold leading-tight text-gray-900">{question.title}</h2>
            <div className="rounded-xl border-l-4 border-blue-500 bg-gray-50 p-4">
              <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{question.description}</p>
            </div>

            {!solved && (
              <details className="group mt-5 rounded-xl bg-blue-50 p-4" open>
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-blue-900">
                  <span className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-blue-500" /> How to structure your answer
                  </span>
                  <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
                </summary>
                <ul className="mt-3 space-y-1.5 text-sm text-blue-900/80">
                  {[
                    'Clarify the objective and ask 2-3 questions',
                    'Lay out a clear structure up front',
                    'State your assumptions explicitly',
                    'Show your calculations',
                    'End with a crisp recommendation',
                  ].map((tip) => (
                    <li key={tip} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-400" /> {tip}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          {/* Under the case, in the sticky column, so it's visible without scrolling to the end. */}
          {solved && (
            <div className="mt-4">
              <SimilarCases
                questionId={question.id}
                questionTitle={question.title}
                questionDescription={question.description}
                questionType={question.type}
                questionDifficulty={question.difficulty}
              />
            </div>
          )}
        </aside>

        {/* ---------- Right: numbered steps as tabs ---------- */}
        <section className="min-w-0 rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-3 pt-3 sm:px-4">
            <div role="tablist" aria-label="Case steps" className="-mb-px flex gap-1 overflow-x-auto">
              {visibleTabs.map(({ id, label, short, locked, done, count }, i) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(id)}
                    title={locked ? 'Submit your solution to unlock' : undefined}
                    className={`inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-3 text-sm sm:gap-2 sm:px-3 font-medium transition ${
                      active
                        ? 'border-blue-600 text-gray-900'
                        : `border-transparent hover:text-gray-900 ${locked ? 'text-gray-400' : 'text-gray-600'}`
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                        done ? 'bg-emerald-500 text-white' : active ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {done ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    <span className="hidden sm:inline">{label}</span>
                    <span className="sm:hidden">{short}</span>
                    {/* Plain text, so it can't be mistaken for a step number. */}
                    {count !== undefined && <span className="font-normal text-gray-400">({count})</span>}
                    {locked && <Lock className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="p-6">
              <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
            </div>
          ) : (
            <>
              {/* Panels stay mounted (just hidden) so switching tabs never loses an in-progress review. */}

              {/* 1. Your solution */}
              <div role="tabpanel" hidden={tab !== 'solution'} className="p-6">
                {!userAnswer ? (
                  <>
                    <label htmlFor="solution" className="mb-1 block font-semibold text-gray-900">
                      Write your solution
                    </label>
                    <p className="mb-3 text-sm text-gray-600">
                      Submit it to unlock your AI review, the ideal answer and {communityCount > 0 ? `${communityCount} community solution${communityCount === 1 ? '' : 's'}` : 'community solutions'}.
                    </p>
                    <textarea
                      id="solution"
                      value={draft}
                      onChange={(e) => updateDraft(e.target.value)}
                      onKeyDown={onDraftKeyDown}
                      placeholder="e.g. I'd start by clarifying the objective… My framework is… Key assumptions… Recommendation…"
                      className="h-80 w-full resize-y rounded-xl border border-gray-300 bg-white p-4 leading-relaxed focus:border-transparent focus:ring-2 focus:ring-blue-500"
                      disabled={submitting}
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                      <span>
                        {wordCount} words{draft && ' · draft saved on this device'}
                      </span>
                      <span className={reviewReady ? 'text-emerald-600' : ''}>
                        {reviewReady ? '✓ Long enough for an AI review' : `AI review needs ${MIN_REVIEW_LENGTH}+ characters`}
                      </span>
                    </div>

                    {pendingNotice && (
                      <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                        <Info className="h-4 w-4 flex-shrink-0" /> {pendingNotice}
                      </p>
                    )}

                    {guest && signInError && (
                      <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" /> {signInError} Your answer is still saved on this device.
                      </p>
                    )}

                    {submitError && (
                      <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                        <AlertTriangle className="h-4 w-4" /> {submitError}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="flex items-center gap-1.5 text-sm text-gray-500">
                        <Info className="h-4 w-4 flex-shrink-0" />
                        {guest
                          ? 'Free. Sign in with Google to submit; your answer is kept.'
                          : "Can't be edited after submitting."}
                      </p>
                      <button
                        onClick={submitAnswer}
                        disabled={!draft.trim() || submitting || isSigningIn}
                        title="Ctrl + Enter"
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                      >
                        {submitting || isSigningIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />}
                        {submitting
                          ? 'Submitting…'
                          : isSigningIn
                            ? 'Signing in…'
                            : guest
                              ? 'Sign in & submit'
                              : 'Submit solution'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-gray-500">Submitted {formatDate(userAnswer.createdAt)}</p>
                      {renderUpvote(userAnswer)}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{userAnswer.content}</p>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-purple-50 p-4">
                      <p className="text-sm text-purple-900">
                        {hasReview ? 'Your AI review is ready.' : 'Next: see your strengths, gaps and frameworks you could have used.'}
                      </p>
                      <button
                        onClick={() => setTab('review')}
                        className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-purple-700 shadow-sm ring-1 ring-purple-200 hover:bg-purple-100"
                      >
                        <Sparkles className="h-4 w-4" /> {hasReview ? 'Open AI review' : 'Get AI review'}
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 2. AI review */}
              <div role="tabpanel" hidden={tab !== 'review'} className="p-6">
                {userAnswer ? (
                  <>
                    <AIFeedbackPanel answerId={userAnswer.id} userAnswer={userAnswer.content} onFeedbackChange={setHasReview} />
                    {hasReview && (
                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 p-4">
                        <p className="text-sm text-blue-900">Next: compare with the ideal answer and how others solved it.</p>
                        <button
                          onClick={() => setTab(showExpertTab ? 'expert' : 'community')}
                          className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow-sm ring-1 ring-blue-200 hover:bg-blue-100"
                        >
                          Compare <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  lockedPanel('Submit your solution first', 'The AI reviews the solution you submit: strengths, gaps and frameworks you could have used.')
                )}
              </div>

              {/* 3. Ideal answer */}
              {showExpertTab && (
                <div role="tabpanel" hidden={tab !== 'expert'} className="p-6">
                  {!unlocked ? (
                    lockedPanel('Try it yourself first', 'The ideal answer unlocks once you submit. Solving it first is how you learn the most.')
                  ) : (
                    <>
                      {adminPreviewNote}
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
                              <h3 className="text-lg font-semibold text-gray-900">Ideal answer</h3>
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
                          <p className="mb-5 text-sm text-gray-500">How a strong candidate would answer this case.</p>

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
                            <h3 className="mb-1 font-semibold text-gray-900">No ideal answer yet</h3>
                            <p className="mb-4 text-sm text-gray-600">
                              As an admin you can generate the ideal answer to this case for everyone to compare against.
                            </p>
                            <button
                              onClick={() => generateAIAnswer()}
                              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 px-5 py-2.5 font-medium text-white hover:from-purple-700 hover:to-blue-700"
                            >
                              {aiError ? <RefreshCw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                              {aiError ? 'Try again' : 'Generate ideal answer'}
                            </button>
                          </div>
                        )
                      )}
                    </>
                  )}
                </div>
              )}

              {/* 4. Community */}
              <div role="tabpanel" hidden={tab !== 'community'} className="p-6">
                {!unlocked ? (
                  lockedPanel(
                    communityCount > 0
                      ? `${communityCount} ${communityCount === 1 ? 'person has' : 'people have'} solved this`
                      : 'No community solutions yet',
                    communityCount > 0
                      ? 'Submit your solution to see how others approached it, and upvote the best ones.'
                      : 'Be the first to solve this case!'
                  )
                ) : communityAnswers.length === 0 ? (
                  <div className="rounded-xl bg-gray-50 p-8 text-center text-sm text-gray-600">
                    <MessageSquare className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                    No one else has solved this case yet. Check back later to compare approaches.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {adminPreviewNote}
                    <p className="text-sm text-gray-500">Most upvoted first. Upvote the approaches you learned from.</p>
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
            </>
          )}
        </section>
      </div>
    </div>
  );
}
