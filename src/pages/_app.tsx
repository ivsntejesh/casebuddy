import '../styles/globals.css';
import type { AppProps } from 'next/app';
import Head from 'next/head';
import Layout from '../components/Layout';
import type { PageMeta } from '../lib/server/publicCases';

export default function App({ Component, pageProps }: AppProps) {
  // Link-preview tags sit outside Layout so they are in the server HTML even before sign-in state is known.
  const meta: PageMeta | undefined = pageProps.meta;
  return (
    <>
      {meta && (
        <Head>
          <title>{meta.title}</title>
          <meta name="description" content={meta.description} />
          <meta property="og:type" content="website" />
          <meta property="og:site_name" content="CaseBuddy" />
          <meta property="og:title" content={meta.title} />
          <meta property="og:description" content={meta.description} />
          <meta property="og:url" content={meta.url} />
          <meta property="og:image" content={meta.image} />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={meta.title} />
          <meta name="twitter:description" content={meta.description} />
          <meta name="twitter:image" content={meta.image} />
        </Head>
      )}
      <Layout>
        <Component {...pageProps} />
      </Layout>
    </>
  );
}
