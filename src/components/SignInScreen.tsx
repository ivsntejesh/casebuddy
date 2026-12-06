import { AlertCircle, PenLine, Sparkles, Trophy, Users } from 'lucide-react';

interface SignInScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  error: string;
}

/** Briefcase-with-question-mark mark, same as the X profile picture. */
export function CaseBuddyLogo({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 800 800" aria-hidden="true">
      <defs>
        <linearGradient id="cb-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <circle cx="400" cy="400" r="400" fill="url(#cb-logo-bg)" />
      <path
        d="M320 250 v-30 a30 30 0 0 1 30 -30 h100 a30 30 0 0 1 30 30 v30"
        fill="none"
        stroke="#fff"
        strokeWidth="34"
        strokeLinejoin="round"
      />
      <rect x="180" y="250" width="440" height="330" rx="48" fill="#fff" />
      <text
        x="400"
        y="510"
        textAnchor="middle"
        fontFamily="Segoe UI, Arial, sans-serif"
        fontWeight="900"
        fontSize="250"
        fill="#2563eb"
      >
        ?
      </text>
    </svg>
  );
}

export const STEPS = [
  { icon: PenLine, title: 'Solve one case a day', text: 'A fresh product, strategy or sizing case every day.' },
  { icon: Sparkles, title: 'Get instant AI feedback', text: 'See what you nailed and what to tighten next time.' },
  { icon: Trophy, title: 'Study the ideal answer', text: 'Compare your structure with a model solution.' },
  { icon: Users, title: 'Learn from others', text: 'Read and upvote how other people cracked it.' },
];

export function GoogleIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export default function SignInScreen({ onSignIn, isSigningIn, error }: SignInScreenProps) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-2">
      {/* Brand panel: full height on desktop, a compact header on phones */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-700 to-blue-900 px-6 py-10 text-white sm:px-12 lg:flex lg:flex-col lg:justify-center lg:px-16 lg:py-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{ backgroundImage: 'radial-gradient(#fff 1.5px, transparent 1.5px)', backgroundSize: '24px 24px' }}
        />
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-500/30" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-blue-400/10" />

        <div className="relative mx-auto w-full max-w-lg">
          <div className="flex items-center gap-3">
            <CaseBuddyLogo className="h-11 w-11 rounded-full ring-2 ring-white/30" />
            <span className="text-2xl font-extrabold tracking-tight">CaseBuddy</span>
          </div>

          <p className="mt-10 text-sm font-semibold uppercase tracking-[0.2em] text-blue-200">Daily case practice</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">
            One case question.
            <br />
            Every single day.
          </h1>
          <p className="mt-4 max-w-md text-lg text-blue-100">
            Build the habit that makes case interviews feel easy, ten minutes at a time.
          </p>

          <ul className="mt-10 hidden space-y-5 sm:block">
            {STEPS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
                  <Icon size={20} />
                </span>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-blue-100">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Sign-in panel */}
      <section className="flex items-center justify-center bg-slate-50 px-6 py-12 sm:px-12 lg:bg-white">
        <div className="w-full max-w-sm">
          <h2 className="text-3xl font-bold text-slate-900">Welcome</h2>
          <p className="mt-2 text-slate-600">Sign in or create your free account to solve today&apos;s case.</p>

          {error && (
            <div role="alert" className="mt-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <button
            onClick={onSignIn}
            disabled={isSigningIn}
            className="mt-8 flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3.5 font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 hover:shadow focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSigningIn ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <GoogleIcon />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <p className="mt-4 text-center text-xs text-slate-500">New here? Continuing with Google creates your account.</p>

          {/* Phones hide the step list in the brand panel, so show a short version here */}
          <div className="mt-10 grid grid-cols-2 gap-3 sm:hidden">
            {STEPS.map(({ icon: Icon, title }) => (
              <div key={title} className="flex items-center gap-2 rounded-lg bg-white p-3 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                <Icon size={16} className="flex-shrink-0 text-blue-600" />
                {title}
              </div>
            ))}
          </div>

          <p className="mt-10 border-t border-slate-200 pt-6 text-center text-xs text-slate-500">
            By signing in, you agree to practise case questions and help others learn.
          </p>

          {/* Debug info in development */}
          {process.env.NODE_ENV === 'development' && (
            <div className="mt-4 rounded bg-slate-100 p-3 text-left text-xs">
              <p className="mb-1 font-semibold">Debug Info:</p>
              <p>API Key: {process.env.NEXT_PUBLIC_FIREBASE_API_KEY ? '✓' : '✗'}</p>
              <p>Auth Domain: {process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'Missing'}</p>
              <p>Project ID: {process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'Missing'}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
