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
import { ArrowLeft, BookOpen } from 'lucide-react';
import type { GetServerSideProps } from 'next';
import {
  PageMeta,
  PublicCase,
  cachePublicPage,
  caseOgImage,
  getPublicCase,
  isClientNavigation,
  siteOrigin,
} from '../../lib/server/publicCases';
import { usePublicCase } from '../../hooks/usePublicCase';
import { publicCaseToQuestion } from '../../components/LandingPage';

interface CasePageProps {
  /** The case as signed-out visitors may see it; null if it doesn't exist. */
  publicCase: PublicCase | null;
  /** In-app click: the server skipped loading the case, so visitors fetch it in the browser. */
  deferred?: boolean;
  meta?: PageMeta;
}

export default function CasePage({ publicCase, deferred = false }: CasePageProps) {
  const router = useRouter();
  const { user } = useAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : null;
  const visitor = usePublicCase(publicCase, deferred, `id=${encodeURIComponent(id ?? '')}`, !user && !!id);

  // Signed out: the public view of this case (question + answer box; the rest unlocks after sign-in).
  if (!user) return <PublicCaseView publicCase={visitor.publicCase} loading={visitor.loading} />;
  return <SignedInCase id={id} />;
}

function PublicCaseView({ publicCase, loading }: { publicCase: PublicCase | null; loading: boolean }) {
  if (loading) {
    return (
      <div className="mx-auto max-w-6xl animate-pulse space-y-4">
        <div className="h-8 w-2/3 rounded-lg bg-gray-200" />
        <div className="h-96 rounded-2xl bg-gray-200" />
      </div>
    );
  }
  if (!publicCase) {
    return (
      <div className="mx-auto max-w-6xl rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
        <BookOpen className="mx-auto mb-4 h-14 w-14 text-gray-300" />
        <h1 className="mb-2 text-xl font-semibold text-gray-900">Case not found</h1>
        <p className="mb-5 text-gray-600">It may have been removed. Try today&apos;s case instead.</p>
        <Link href="/" className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
          Go to today&apos;s case
        </Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-6xl">
      <p className="mb-6 text-sm text-gray-600">
        Write your answer below. When you submit, you&apos;ll sign in with Google and get instant AI feedback.
      </p>
      <CaseWorkspace
        key={publicCase.id}
        question={publicCaseToQuestion(publicCase)}
        badge={publicCase.isActive ? "Today's case" : undefined}
        publicInfo={{ hasIdeal: publicCase.hasIdeal, communityCount: publicCase.communityCount }}
      />
    </div>
  );
}

function SignedInCase({ id }: { id: string | null }) {
  const router = useRouter();
  const { user } = useAuth();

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
    <div className="mx-auto max-w-6xl">
      <Head>
        <title>{question ? `${question.title} · CaseBuddy` : 'Case · CaseBuddy'}</title>
      </Head>

      {/* The top navigation has Today / Past cases; this just goes back. */}
      <button
        onClick={goBack}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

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

export const getServerSideProps: GetServerSideProps<CasePageProps> = async (ctx) => {
  if (isClientNavigation(ctx)) return { props: { publicCase: null, deferred: true } };

  cachePublicPage(ctx);
  const id = String(ctx.params?.id ?? '');
  let publicCase: PublicCase | null = null;
  try {
    publicCase = await getPublicCase(id);
  } catch (error) {
    // Signed-in users load the case on the client anyway, so don't fail the page.
    console.error('Error loading public case:', error);
  }
  if (!publicCase) return { props: { publicCase: null } };

  const origin = siteOrigin(ctx);
  return {
    props: {
      publicCase,
      meta: {
        title: `${publicCase.title} · CaseBuddy`,
        description: publicCase.description.length > 200 ? `${publicCase.description.slice(0, 197)}…` : publicCase.description,
        url: `${origin}/case/${publicCase.id}`,
        image: caseOgImage(origin, publicCase),
      },
    },
  };
};
