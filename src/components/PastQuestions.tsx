// Past cases: a compact, filterable list. Each row opens the case page (/case/[id]), which has the
// solution form, AI review, ideal answer and community solutions, so nothing is expanded here.
// Filters live in the URL, so they survive opening a case and pressing Back.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { ArrowRight, Bot, CheckCircle2, Circle, MessageSquare, Search, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { Answer, Question } from '../types';
import { capitalize, difficultyStyle, formatDate, typeStyle } from './CaseWorkspace';

const AI_USER_ID = 'ai-assistant';

interface CaseRow extends Question {
  solutions: number;
  hasIdeal: boolean;
  solvedByMe: boolean;
}

type TypeFilter = 'all' | 'consulting' | 'product';
type DifficultyFilter = 'all' | 'easy' | 'medium' | 'hard';
type StatusFilter = 'all' | 'unsolved' | 'solved';

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export default function PastQuestions() {
  const { user } = useAuth();
  const router = useRouter();
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const type = pick<TypeFilter>(router.query.type, ['all', 'consulting', 'product'], 'all');
  const difficulty = pick<DifficultyFilter>(router.query.difficulty, ['all', 'easy', 'medium', 'hard'], 'all');
  const status = pick<StatusFilter>(router.query.status, ['all', 'unsolved', 'solved'], 'all');
  const search = typeof router.query.q === 'string' ? router.query.q : '';
  const [searchInput, setSearchInput] = useState(search);

  // Keep the box in sync when the URL changes (e.g. Back).
  useEffect(() => setSearchInput(search), [search]);

  const setFilter = (key: string, value: string) => {
    const next = { ...router.query, [key]: value };
    if (!value || value === 'all') delete next[key];
    router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
  };

  // Debounce typing into the URL.
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => setFilter('q', searchInput.trim()), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [questionsSnap, answersSnap] = await Promise.all([
          getDocs(query(collection(db, 'questions'), orderBy('datePosted', 'desc'))),
          getDocs(collection(db, 'answers')),
        ]);
        const byQuestion = new Map<string, { solutions: number; hasIdeal: boolean; solvedByMe: boolean }>();
        answersSnap.docs.forEach((d) => {
          const a = d.data() as Answer;
          const entry = byQuestion.get(a.questionId) ?? { solutions: 0, hasIdeal: false, solvedByMe: false };
          if (a.userId === AI_USER_ID) entry.hasIdeal = true;
          else entry.solutions++;
          if (a.userId === user.uid) entry.solvedByMe = true;
          byQuestion.set(a.questionId, entry);
        });
        setCases(
          questionsSnap.docs.map((d) => ({
            ...({ id: d.id, ...d.data() } as Question),
            ...(byQuestion.get(d.id) ?? { solutions: 0, hasIdeal: false, solvedByMe: false }),
          }))
        );
      } catch (err) {
        console.error('Error loading cases:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return cases.filter(
      (c) =>
        (type === 'all' || c.type === type) &&
        (difficulty === 'all' || c.difficulty === difficulty) &&
        (status === 'all' || (status === 'solved') === c.solvedByMe) &&
        (!q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
    );
  }, [cases, type, difficulty, status, search]);

  const solvedCount = cases.filter((c) => c.solvedByMe).length;
  const filtersActive = type !== 'all' || difficulty !== 'all' || status !== 'all' || !!search;

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition ${
      active ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Past cases</h1>
          <p className="mt-1 text-gray-600">
            {loading ? 'Loading…' : `You've solved ${solvedCount} of ${cases.length} cases.`}
          </p>
        </div>
      </div>

      {/* Filters: one row above the list */}
      <div className="mb-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search cases by title or description"
            aria-label="Search cases"
            className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'consulting', 'product'] as const).map((t) => (
            <button key={t} onClick={() => setFilter('type', t)} aria-pressed={type === t} className={chip(type === t)}>
              {t === 'all' ? 'All types' : capitalize(t)}
            </button>
          ))}
          <select
            value={difficulty}
            onChange={(e) => setFilter('difficulty', e.target.value)}
            aria-label="Difficulty"
            className="rounded-full border-0 bg-white py-1.5 pl-3 pr-8 text-sm font-medium text-gray-700 ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Any difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            value={status}
            onChange={(e) => setFilter('status', e.target.value)}
            aria-label="Solved status"
            className="rounded-full border-0 bg-white py-1.5 pl-3 pr-8 text-sm font-medium text-gray-700 ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Solved and unsolved</option>
            <option value="unsolved">Unsolved only</option>
            <option value="solved">Solved only</option>
          </select>
          {filtersActive && (
            <button
              onClick={() => router.replace({ pathname: router.pathname }, undefined, { shallow: true, scroll: false })}
              className="inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-800"
            >
              <X className="h-4 w-4" /> Clear
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-red-800">
          Couldn't load cases. Please check your connection and refresh.
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-10 text-center">
          <MessageSquare className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-900">No cases match these filters</p>
          <p className="mt-1 text-sm text-gray-600">Try a different search or clear the filters.</p>
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-gray-500">
            {filtersActive ? `Showing ${filtered.length} of ${cases.length} cases` : `${cases.length} cases, newest first`}
          </p>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
            {filtered.map((c) => (
              <li key={c.id}>
                <Link href={`/case/${c.id}`} className="group flex gap-3 p-4 transition hover:bg-gray-50 sm:p-5">
                  <span className="mt-0.5 flex-shrink-0" title={c.solvedByMe ? 'You solved this' : 'Not solved yet'}>
                    {c.solvedByMe ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-label="Solved" />
                    ) : (
                      <Circle className="h-5 w-5 text-gray-300" aria-label="Not solved" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-semibold text-gray-900 group-hover:text-blue-700">
                        {c.title}
                        {c.isActive && (
                          <span className="ml-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-white">
                            Today
                          </span>
                        )}
                      </h2>
                      <span className="flex flex-shrink-0 items-center gap-2 text-xs text-gray-500">
                        {formatDate(c.datePosted)}
                        <ArrowRight className="h-4 w-4 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-gray-600">{c.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full px-2 py-0.5 font-medium ring-1 ${typeStyle[c.type] || ''}`}>
                        {capitalize(c.type)}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ring-1 ${difficultyStyle[c.difficulty] || ''}`}>
                        {capitalize(c.difficulty)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-gray-500">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {c.solutions} solution{c.solutions === 1 ? '' : 's'}
                      </span>
                      {c.hasIdeal && (
                        <span className="inline-flex items-center gap-1 text-purple-700">
                          <Bot className="h-3.5 w-3.5" /> Ideal answer
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
