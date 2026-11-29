// /case/<questionId>: solve or review any case on its own page (linked from
// Similar cases and Past Questions). Same experience as today's case on the home page.
import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../hooks/useAuth';
import CaseWorkspace from '../../components/CaseWorkspace';
import { Question } from '../../types';
import { ArrowLeft, BookOpen, Home } from 'lucide-react';

export default function CasePage() {
  const router = useRouter();
  const { user } = useAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : null;

  const [question, setQuestion] = useState<Question | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');

  useEffect(() => {
    if (!id || !user) return;
    let cancelled = false;
    setStatus('loading');
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'questions', id));
        if (cancelled) return;
        if (!snap.exists()) {
          setStatus('not-found');
          return;
        }
        setQuestion({ id: snap.id, ...snap.data() } as Question);
        setStatus('ready');
      } catch (error) {
        console.error('Error loading case:', error);
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, user]);

  // Back returns to wherever the user came from (home, Past Questions, another case).
  const goBack = () => (window.history.length > 1 ? router.back() : router.push('/'));

  return (
    <div className="mx-auto max-w-4xl">
      <Head>
        <title>{question ? `${question.title} · CaseBuddy` : 'Case · CaseBuddy'}</title>
      </Head>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={goBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <nav className="flex items-center gap-4 text-sm font-medium">
          <Link href="/" className="inline-flex items-center gap-1.5 text-gray-600 hover:text-gray-900">
            <Home className="h-4 w-4" /> Today's case
          </Link>
          <Link href="/past-questions" className="inline-flex items-center gap-1.5 text-gray-600 hover:text-gray-900">
            <BookOpen className="h-4 w-4" /> All cases
          </Link>
        </nav>
      </div>

      {status === 'loading' && (
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-2/3 rounded-lg bg-gray-200" />
          <div className="h-40 rounded-2xl bg-gray-200" />
          <div className="h-64 rounded-2xl bg-gray-200" />
        </div>
      )}

      {(status === 'not-found' || status === 'error') && (
        <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
          <BookOpen className="mx-auto mb-4 h-14 w-14 text-gray-300" />
          <h1 className="mb-2 text-xl font-semibold text-gray-900">
            {status === 'not-found' ? 'Case not found' : "Couldn't load this case"}
          </h1>
          <p className="mb-5 text-gray-600">
            {status === 'not-found'
              ? 'It may have been removed. Browse all cases instead.'
              : 'Please check your connection and try again.'}
          </p>
          <Link
            href="/past-questions"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
          >
            Browse all cases
          </Link>
        </div>
      )}

      {status === 'ready' && question && (
        <CaseWorkspace key={question.id} question={question} badge={question.isActive ? "Today's case" : undefined} />
      )}
    </div>
  );
}
