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
import type { GetStaticPaths, GetStaticProps } from 'next';
import {
  PUBLIC_PAGE_REVALIDATE,
  PageMeta,
  PublicCase,
  SITE_URL,
  caseOgImage,
  getAllCaseIds,
  getPublicCase,
} from '../../lib/server/publicCases';
import { publicCaseToQuestion } from '../../components/LandingPage';

interface CasePageProps {
  /** The case as signed-out visitors may see it; null if it doesn't exist. */
  publicCase: PublicCase | null;
  meta?: PageMeta;
}

export default function CasePage({ publicCase }: CasePageProps) {
  const router = useRouter();
  const { user } = useAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : null;

  // Signed out: the public view of this case (question + answer box; the rest unlocks after sign-in).
  if (!user) return <PublicCaseView publicCase={publicCase} />;
  return <SignedInCase id={id} />;
}

function PublicCaseView({ publicCase }: { publicCase: PublicCase | null }) {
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

// Every case page is built during deploy, then served from Vercel's cache and refreshed in the
// background at most once a minute, so clicks load a ready copy. Cases added after a deploy are
// built on their first visit ('blocking').
export const getStaticPaths: GetStaticPaths = async () => {
  let ids: string[] = [];
  try {
    ids = await getAllCaseIds();
  } catch (error) {
    // Pages are then built on first visit instead; the deploy shouldn't fail over this.
    console.error("Couldn't list cases to pre-build:", error);
  }
  return { paths: ids.map((id) => ({ params: { id } })), fallback: 'blocking' };
};

export const getStaticProps: GetStaticProps<CasePageProps> = async ({ params }) => {
  const id = String(params?.id ?? '');
  let publicCase: PublicCase | null = null;
  // Firestore ids only; anything else is simply "not found".
  if (/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    try {
      publicCase = await getPublicCase(id);
    } catch (error) {
      // Signed-in users load the case in the browser anyway, so don't fail the page.
      console.error('Error loading public case:', error);
    }
  }
  if (!publicCase) return { props: { publicCase: null }, revalidate: PUBLIC_PAGE_REVALIDATE };

  return {
    props: {
      publicCase,
      meta: {
        title: `${publicCase.title} · CaseBuddy`,
        description: publicCase.description.length > 200 ? `${publicCase.description.slice(0, 197)}…` : publicCase.description,
        url: `${SITE_URL}/case/${publicCase.id}`,
        image: caseOgImage(SITE_URL, publicCase),
      },
    },
    revalidate: PUBLIC_PAGE_REVALIDATE,
  };
};
