// Admin: the Cases tab (add a case, manage every case, maintain the similar-cases index)
// and the AI & usage tab.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { addDoc, collection, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { vectorDBService } from '../lib/vectordb';
import { isUserAdmin } from '../lib/adminConfig';
import AdminVectorDB from './AdminVectorDB';
import AdminAnalytics from './AdminAnalytics';
import { CaseTags, PageHeader, TodayBadge, card, formatDate } from './ui';
import { Question } from '../types';

type CaseType = 'consulting' | 'product';
type Difficulty = 'easy' | 'medium' | 'hard';

const EMPTY_FORM = { title: '', description: '', type: 'consulting' as CaseType, difficulty: 'medium' as Difficulty, isActive: false };

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500';

export default function AdminPanel() {
  const { user } = useAuth();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [tab, setTab] = useState<'cases' | 'analytics'>('cases');
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState('');

  // UI gate only. Real enforcement is in firestore.rules and the admin API routes.
  const isAdmin = isUserAdmin(user?.email);

  useEffect(() => {
    if (isAdmin) fetchAllQuestions();
  }, [isAdmin]);

  // Messages disappear after 5 seconds.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  const fetchAllQuestions = async () => {
    try {
      const snapshot = await getDocs(query(collection(db, 'questions'), orderBy('datePosted', 'desc')));
      setQuestions(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Question));
    } catch (error) {
      console.error('Error fetching questions:', error);
      setMessage({ type: 'error', text: 'Failed to load cases' });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      setMessage({ type: 'error', text: 'Please fill in the title and the case description' });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      // Only one case can be today's case.
      if (form.isActive) {
        for (const q of questions.filter((q) => q.isActive)) {
          await updateDoc(doc(db, 'questions', q.id), { isActive: false });
        }
      }

      const docRef = await addDoc(collection(db, 'questions'), {
        ...form,
        datePosted: serverTimestamp(),
        createdBy: user?.uid,
      });

      // Add it to the similar-cases index right away.
      try {
        await vectorDBService.indexCase(docRef.id, form.title, form.description, form.type, form.difficulty);
        setMessage({ type: 'success', text: 'Case added and indexed for similar-case recommendations.' });
      } catch (indexError) {
        console.error('Failed to index case:', indexError);
        setMessage({
          type: 'success',
          text: 'Case added. Indexing for similar cases failed; run "Re-index all cases" below to retry.',
        });
      }

      setForm(EMPTY_FORM);
      fetchAllQuestions();
    } catch (error) {
      console.error('Error adding question:', error);
      setMessage({ type: 'error', text: 'Failed to add the case. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const toggleQuestionActive = async (questionId: string, currentlyActive: boolean) => {
    setTogglingId(questionId);
    try {
      if (!currentlyActive) {
        for (const q of questions.filter((q) => q.isActive && q.id !== questionId)) {
          await updateDoc(doc(db, 'questions', q.id), { isActive: false });
        }
      }
      await updateDoc(doc(db, 'questions', questionId), { isActive: !currentlyActive });

      setQuestions((list) =>
        list.map((q) =>
          q.id === questionId ? { ...q, isActive: !currentlyActive } : { ...q, isActive: currentlyActive ? q.isActive : false }
        )
      );
      setMessage({
        type: 'success',
        text: currentlyActive ? "Removed as today's case." : "Set as today's case.",
      });
    } catch (error) {
      console.error('Error updating question:', error);
      setMessage({ type: 'error', text: "Failed to change today's case" });
    } finally {
      setTogglingId(null);
    }
  };

  const today = questions.find((q) => q.isActive);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter((c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q));
  }, [questions, search]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-4xl">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto mb-4 h-12 w-12 text-red-500" />
          <h2 className="mb-2 text-xl font-semibold text-red-900">Access denied</h2>
          <p className="text-red-700">You don't have permission to access the admin panel.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Admin" subtitle="Add and schedule cases, and keep an eye on AI usage." />

      <div className="mb-6 flex gap-1 border-b border-gray-200" role="tablist">
        {([['cases', 'Cases'], ['analytics', 'AI & usage']] as const).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === key ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'analytics' && <AdminAnalytics />}

      {/* Kept mounted (just hidden) so form drafts survive switching tabs. */}
      <div className={tab === 'cases' ? 'space-y-6' : 'hidden'}>
        {/* 1. Add a case */}
        <section className={`${card} p-6`}>
          <div className="mb-5 flex items-center gap-2">
            <Plus className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">Add a case</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="case-title" className="mb-1.5 block text-sm font-medium text-gray-700">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                id="case-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Market entry strategy for electric vehicles"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="case-description" className="mb-1.5 block text-sm font-medium text-gray-700">
                Case description <span className="text-red-500">*</span>
              </label>
              <textarea
                id="case-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="The full case: context, data, and the specific questions to address…"
                className={`${inputClass} h-48 resize-y leading-relaxed`}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="case-type" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Type
                </label>
                <select
                  id="case-type"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as CaseType })}
                  className={inputClass}
                >
                  <option value="consulting">Consulting</option>
                  <option value="product">Product</option>
                </select>
              </div>
              <div>
                <label htmlFor="case-difficulty" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Difficulty
                </label>
                <select
                  id="case-difficulty"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}
                  className={inputClass}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 px-3 py-2.5 sm:mt-6">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded text-blue-600 focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-sm">
                  <span className="font-medium text-gray-800">Make this today's case</span>
                  <span className="block text-xs text-gray-500">Replaces the current one</span>
                </span>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {saving ? 'Adding case…' : 'Add case'}
              </button>
            </div>
          </form>
        </section>

        {/* 2. All cases */}
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-5">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">All cases {!loading && `(${questions.length})`}</h2>
              <p className="text-sm text-gray-600">
                {today ? (
                  <>
                    Today's case: <span className="font-medium text-gray-900">{today.title}</span>
                  </>
                ) : (
                  <span className="text-amber-700">No case is set for today. Students see an empty home page.</span>
                )}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cases"
                aria-label="Search cases"
                className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {loading ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-100" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="p-10 text-center text-sm text-gray-500">
              {questions.length === 0 ? 'No cases yet. Add the first one above.' : 'No cases match your search.'}
            </p>
          ) : (
            <ul className="max-h-[36rem] divide-y divide-gray-100 overflow-y-auto">
              {filtered.map((q) => (
                <li key={q.id} className={`flex items-start gap-4 px-5 py-4 ${q.isActive ? 'bg-orange-50/40' : ''}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/case/${q.id}`}
                        className="group inline-flex items-center gap-1 font-semibold text-gray-900 hover:text-blue-700"
                      >
                        {q.title}
                        <ExternalLink className="h-3.5 w-3.5 text-gray-300 group-hover:text-blue-600" />
                      </Link>
                      {q.isActive && <TodayBadge />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-gray-600">{q.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <CaseTags type={q.type} difficulty={q.difficulty} />
                      <span>Posted {formatDate(q.datePosted)}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleQuestionActive(q.id, q.isActive)}
                    disabled={togglingId !== null}
                    className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ring-1 transition disabled:opacity-60 ${
                      q.isActive
                        ? 'bg-orange-50 text-orange-700 ring-orange-200 hover:bg-orange-100'
                        : 'bg-white text-gray-700 ring-gray-200 hover:bg-gray-50'
                    }`}
                    title={q.isActive ? "Stop showing this as today's case" : "Show this as today's case"}
                  >
                    {togglingId === q.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CalendarCheck className="h-4 w-4" />
                    )}
                    {q.isActive ? 'Unset today' : 'Set as today'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 3. Similar-cases index maintenance */}
        <AdminVectorDB />
      </div>

      {/* Status toast, visible wherever you are on the page. */}
      {message && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 flex max-w-sm items-start gap-2 rounded-xl border p-4 text-sm shadow-lg ${
            message.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle className="h-5 w-5 flex-shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />
          )}
          <span className="flex-1">{message.text}</span>
          <button onClick={() => setMessage(null)} aria-label="Dismiss" className="text-gray-500 hover:text-gray-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
