import type { GetServerSideProps } from 'next';
import HomePage from '../components/HomePage';
import LandingPage from '../components/LandingPage';
import { useAuth } from '../hooks/useAuth';
import { usePublicCase } from '../hooks/usePublicCase';
import {
  PageMeta,
  PublicCase,
  cachePublicPage,
  getTodaysPublicCase,
  isClientNavigation,
  siteOrigin,
} from '../lib/server/publicCases';

interface HomeProps {
  todaysCase: PublicCase | null;
  /** In-app click: the server skipped loading today's case, so visitors fetch it in the browser. */
  deferred?: boolean;
  meta?: PageMeta;
}

// Signed in: the app's home page. Signed out: the landing page, with today's case to try.
export default function Home({ todaysCase, deferred = false }: HomeProps) {
  const { user } = useAuth();
  const visitor = usePublicCase(todaysCase, deferred, 'today=1', !user);
  if (user) return <HomePage />;
  return <LandingPage todaysCase={visitor.publicCase} loadingCase={visitor.loading} />;
}

export const getServerSideProps: GetServerSideProps<HomeProps> = async (ctx) => {
  if (isClientNavigation(ctx)) return { props: { todaysCase: null, deferred: true } };

  cachePublicPage(ctx);
  const origin = siteOrigin(ctx);
  let todaysCase: PublicCase | null = null;
  try {
    todaysCase = await getTodaysPublicCase();
  } catch (error) {
    // The landing page still works without today's case.
    console.error("Couldn't load today's case for the landing page:", error);
  }
  return {
    props: {
      todaysCase,
      meta: {
        title: 'CaseBuddy · One case question, every day',
        description:
          'Practise case interviews daily: solve a new case, get instant AI feedback, study the ideal answer and learn from how others solved it.',
        url: `${origin}/`,
        image: `${origin}/api/og`,
      },
    },
  };
};
