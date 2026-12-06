import type { GetStaticProps } from 'next';
import HomePage from '../components/HomePage';
import LandingPage from '../components/LandingPage';
import { useAuth } from '../hooks/useAuth';
import {
  PUBLIC_PAGE_REVALIDATE,
  PageMeta,
  PublicCase,
  SITE_URL,
  getTodaysPublicCase,
} from '../lib/server/publicCases';

interface HomeProps {
  todaysCase: PublicCase | null;
  meta: PageMeta;
}

// Signed in: the app's home page. Signed out: the landing page, with today's case to try.
export default function Home({ todaysCase }: HomeProps) {
  const { user } = useAuth();
  return user ? <HomePage /> : <LandingPage todaysCase={todaysCase} />;
}

// Pre-rendered and refreshed every minute, so switching today's case shows up within about a minute.
export const getStaticProps: GetStaticProps<HomeProps> = async () => {
  let todaysCase: PublicCase | null = null;
  try {
    todaysCase = await getTodaysPublicCase();
  } catch (error) {
    // The landing page still works without today's case; the next refresh tries again.
    console.error("Couldn't load today's case for the landing page:", error);
  }
  return {
    props: {
      todaysCase,
      meta: {
        title: 'CaseBuddy · One case question, every day',
        description:
          'Practise case interviews daily: solve a new case, get instant AI feedback, study the ideal answer and learn from how others solved it.',
        url: `${SITE_URL}/`,
        image: `${SITE_URL}/api/og`,
      },
    },
    revalidate: PUBLIC_PAGE_REVALIDATE,
  };
};
