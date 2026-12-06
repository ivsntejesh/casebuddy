// Frame for pages signed-out visitors can see (landing page, public case pages).
import { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AlertCircle, Loader2 } from 'lucide-react';
import { CaseBuddyLogo, GoogleIcon } from './SignInScreen';

interface PublicShellProps {
  children: ReactNode;
  onSignIn: () => void;
  isSigningIn: boolean;
  error: string;
}

export default function PublicShell({ children, onSignIn, isSigningIn, error }: PublicShellProps) {
  const { pathname } = useRouter();
  const isLanding = pathname === '/';

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header className="sticky top-0 z-20 border-b border-gray-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-blue-600 hover:text-blue-700">
            <CaseBuddyLogo className="h-7 w-7" />
            <span>CaseBuddy</span>
          </Link>
          <button
            onClick={onSignIn}
            disabled={isSigningIn}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800 shadow-sm transition hover:bg-gray-50 disabled:opacity-60 sm:px-4"
          >
            {isSigningIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon className="h-4 w-4" />}
            <span>Sign in</span>
          </button>
        </div>
        {error && (
          <div role="alert" className="border-t border-red-100 bg-red-50">
            <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 flex-shrink-0" /> {error}
            </p>
          </div>
        )}
      </header>

      {/* The landing page manages its own full-width sections. */}
      <main className={isLanding ? 'flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8'}>{children}</main>

      <footer className="border-t border-gray-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-gray-500">
          <span className="flex items-center gap-2">
            <CaseBuddyLogo className="h-5 w-5" /> CaseBuddy · one case question, every day
          </span>
          <span>Free to use · sign in with Google</span>
        </div>
      </footer>
    </div>
  );
}
