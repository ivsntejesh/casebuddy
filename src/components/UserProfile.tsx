// Profile: who you are, how far you've got through the cases, and every solution you've written,
// each linking to its case page (/case/[id]) where the full AI review and community answers live.
//
// Numbers are computed from the source collections each visit, so they can't drift:
//  - "Cases solved" counts distinct cases, out of all cases posted.
//  - "Peer upvotes" leaves out upvotes you gave your own solutions.
//  - "AI reviews" counts reviews whose solution still exists.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { ArrowRight, Calendar, CheckCircle2, Flame, Mail, MessageSquare, Shield, Sparkles, Target, ThumbsUp } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { feedbackService } from '../lib/feedbackService';
import { normalizeFeedback } from '../lib/feedbackParser';
import { isUserAdmin } from '../lib/adminConfig';
import { Answer, Question } from '../types';
import { AIFeedback } from '../types/feedback';
import { capitalize, difficultyStyle, formatDate, typeStyle } from './CaseWorkspace';

interface SolutionRow {
  answer: Answer;
  question?: Question;
  peerUpvotes: number;
  feedback?: AIFeedback;
}

const toDate = (value: any): Date | null => {
  if (!value) return null;
  const d = value?.toDate ? value.toDate() : new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

// Local calendar day, so a solution at 11pm and one at 1am the next day count as two days.
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Current and longest runs of consecutive days with at least one submission. */
function computeStreaks(dates: Date[]): { current: number; longest: number } {
  const days = new Set(dates.map(dayKey));
  if (days.size === 0) return { current: 0, longest: 0 };

  const sorted = Array.from(new Set(dates.map((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()))).sort(
    (a, b) => a - b
  );
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    // Compare calendar days, not milliseconds, so DST changes don't break a run.
    const prev = new Date(sorted[i - 1]);
    prev.setDate(prev.getDate() + 1);
    run = prev.getTime() === sorted[i] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }

  // The current streak survives until the end of today: if you solved yesterday, it's still alive.
  const cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let current = 0;
  while (days.has(dayKey(cursor))) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { current, longest };
}

const initials = (name?: string | null) =>
  (name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function UserProfile() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [feedback, setFeedback] = useState<AIFeedback[]>([]);
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [answersSnap, questionsSnap, feedbackDocs] = await Promise.all([
          getDocs(query(collection(db, 'answers'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'))),
          getDocs(query(collection(db, 'questions'), orderBy('datePosted', 'desc'))),
          feedbackService.getUserFeedbackHistory(user.uid),
        ]);
        setAnswers(answersSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Answer));
        setQuestions(questionsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Question));
        setFeedback(feedbackDocs);
      } catch (err) {
        console.error('Error loading profile:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  const data = useMemo(() => {
    const questionById = new Map(questions.map((q) => [q.id, q]));
    const feedbackByAnswer = new Map(feedback.map((f) => [f.answerId, f]));

    const rows: SolutionRow[] = answers.map((answer) => ({
      answer,
      question: questionById.get(answer.questionId),
      peerUpvotes: (answer.upvotedBy || []).filter((id) => id !== user?.uid).length,
      feedback: feedbackByAnswer.get(answer.id),
    }));

    const solvedIds = new Set(rows.filter((r) => r.question).map((r) => r.answer.questionId));
    const breakdown = (key: 'type' | 'difficulty', values: string[]) =>
      values.map((value) => {
        const pool = questions.filter((q) => q[key] === value);
        return { value, total: pool.length, solved: pool.filter((q) => solvedIds.has(q.id)).length };
      });

    const today = questions.find((q) => q.isActive);

    return {
      rows,
      solved: solvedIds.size,
      totalCases: questions.length,
      peerUpvotes: rows.reduce((sum, r) => sum + r.peerUpvotes, 0),
      reviewed: rows.filter((r) => r.feedback).length,
      streak: computeStreaks(answers.map((a) => toDate(a.createdAt)).filter((d): d is Date => !!d)),
      byType: breakdown('type', ['consulting', 'product']),
      byDifficulty: breakdown('difficulty', ['easy', 'medium', 'hard']),
      today,
      todaySolved: !!today && solvedIds.has(today.id),
      unsolved: questions.length - solvedIds.size,
    };
  }, [answers, questions, feedback, user?.uid]);

  if (!user) return null;

  const joined = toDate(user.metadata?.creationTime);
  const isAdmin = isUserAdmin(user.email);
  const pct = data.totalCases ? Math.round((data.solved / data.totalCases) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Identity */}
      <section className="flex flex-wrap items-center gap-5 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        {user.photoURL && !photoFailed ? (
          <img
            src={user.photoURL}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setPhotoFailed(true)}
            className="h-16 w-16 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-xl font-bold text-white">
            {initials(user.displayName)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">{user.displayName || 'Your profile'}</h1>
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-900 px-2 py-0.5 text-xs font-medium text-white">
                <Shield className="h-3 w-3" /> Admin
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-4 w-4" /> {user.email}
            </span>
            {joined && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" /> Member since{' '}
                {joined.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </span>
            )}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-gray-100" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-red-800">
          Couldn't load your profile. Please check your connection and refresh.
        </div>
      ) : (
        <>
          {/* Headline numbers */}
          <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
              value={`${data.solved}`}
              suffix={`/ ${data.totalCases}`}
              label="Cases solved"
            >
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
              </div>
            </Stat>
            <Stat
              icon={<Flame className={`h-5 w-5 ${data.streak.current ? 'text-orange-500' : 'text-gray-300'}`} />}
              value={`${data.streak.current}`}
              suffix={data.streak.current === 1 ? 'day' : 'days'}
              label="Current streak"
              hint={`Longest: ${data.streak.longest} ${data.streak.longest === 1 ? 'day' : 'days'}`}
            />
            <Stat
              icon={<ThumbsUp className="h-5 w-5 text-blue-500" />}
              value={`${data.peerUpvotes}`}
              label="Peer upvotes"
              hint="From other students"
            />
            <Stat
              icon={<Sparkles className="h-5 w-5 text-purple-500" />}
              value={`${data.reviewed}`}
              suffix={`/ ${data.rows.length}`}
              label="AI reviews"
              hint="Solutions reviewed"
            />
          </section>

          {/* What to do next */}
          {data.today && !data.todaySolved ? (
            <NextUp href="/" title="Today's case is waiting" detail={data.today.title} cta="Solve it" />
          ) : data.unsolved > 0 ? (
            <NextUp
              href="/past-questions?status=unsolved"
              title={data.todaySolved ? "You've solved today's case" : 'Keep practising'}
              detail={`${data.unsolved} past case${data.unsolved === 1 ? '' : 's'} you haven't tried yet`}
              cta="Browse unsolved"
            />
          ) : null}

          {/* Coverage */}
          {data.totalCases > 0 && (
            <section className="grid gap-4 md:grid-cols-2">
              <Breakdown title="By case type" items={data.byType} styles={typeStyle} />
              <Breakdown title="By difficulty" items={data.byDifficulty} styles={difficultyStyle} />
            </section>
          )}

          {/* Solutions */}
          <section>
            <div className="mb-2 flex items-end justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Your solutions</h2>
              {data.rows.length > 0 && <span className="text-sm text-gray-500">Newest first</span>}
            </div>
            {data.rows.length === 0 ? (
              <div className="rounded-xl border border-gray-100 bg-white p-10 text-center">
                <MessageSquare className="mx-auto mb-3 h-10 w-10 text-gray-300" />
                <p className="font-medium text-gray-900">No solutions yet</p>
                <p className="mt-1 text-sm text-gray-600">Solve today's case to start building your track record.</p>
                <Link href="/" className="mt-4 inline-block font-medium text-blue-600 hover:text-blue-700">
                  Go to today's case →
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
                {data.rows.map((row) => (
                  <SolutionItem key={row.answer.id} row={row} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Stat({
  icon,
  value,
  suffix,
  label,
  hint,
  children,
}: {
  icon: React.ReactNode;
  value: string;
  suffix?: string;
  label: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      {icon}
      <p className="mt-2 text-2xl font-bold text-gray-900">
        {value}
        {suffix && <span className="ml-1 text-sm font-medium text-gray-400">{suffix}</span>}
      </p>
      <p className="text-sm font-medium text-gray-700">{label}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
      {children}
    </div>
  );
}

function NextUp({ href, title, detail, cta }: { href: string; title: string; detail: string; cta: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-4 rounded-xl border border-blue-100 bg-blue-50 p-4 transition hover:bg-blue-100/70"
    >
      <div className="min-w-0">
        <p className="font-semibold text-blue-900">{title}</p>
        <p className="truncate text-sm text-blue-800">{detail}</p>
      </div>
      <span className="inline-flex flex-shrink-0 items-center gap-1 text-sm font-medium text-blue-700">
        {cta} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function Breakdown({
  title,
  items,
  styles,
}: {
  title: string;
  items: { value: string; total: number; solved: number }[];
  styles: Record<string, string>;
}) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold text-gray-900">{title}</h3>
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.value}>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${styles[item.value] || ''}`}>
                {capitalize(item.value)}
              </span>
              <span className="text-gray-600">
                {item.solved} / {item.total}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-gray-800"
                style={{ width: `${item.total ? (item.solved / item.total) * 100 : 0}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SolutionItem({ row }: { row: SolutionRow }) {
  const { answer, question, peerUpvotes, feedback } = row;
  const focus = feedback ? normalizeFeedback(feedback.feedback).improvements?.[0] : undefined;

  const body = (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-semibold text-gray-900 group-hover:text-blue-700">
          {question?.title || 'Case no longer available'}
        </h3>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-gray-500">
          {question && (
            <>
              <span className={question.type === 'product' ? 'text-purple-700' : 'text-blue-700'}>
                {capitalize(question.type)}
              </span>
              <span aria-hidden>·</span>
              <span>{capitalize(question.difficulty)}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <span>Solved {formatDate(answer.createdAt)}</span>
        </p>
        {focus && (
          <p className="mt-2 flex items-start gap-1.5 text-sm text-gray-700">
            <Target className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" aria-hidden />
            <span className="line-clamp-1">
              <span className="font-medium text-gray-900">Next time: </span>
              {focus}
            </span>
          </p>
        )}
      </div>

      <div className="flex flex-shrink-0 items-center gap-3 pt-0.5">
        {peerUpvotes > 0 && (
          <span className="inline-flex items-center gap-1 text-sm text-gray-600" title="Peer upvotes">
            <ThumbsUp className="h-4 w-4" /> {peerUpvotes}
          </span>
        )}
        {feedback ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
            <Sparkles className="h-3 w-3" /> Reviewed
          </span>
        ) : (
          question && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
              Get AI review
            </span>
          )
        )}
        {question && (
          <ArrowRight className="h-4 w-4 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
        )}
      </div>
    </div>
  );

  return (
    <li>
      {question ? (
        <Link href={`/case/${question.id}`} className="group block px-4 py-3.5 transition hover:bg-gray-50 sm:px-5">
          {body}
        </Link>
      ) : (
        <div className="px-4 py-3.5 sm:px-5">{body}</div>
      )}
    </li>
  );
}
