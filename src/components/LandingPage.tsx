// Home page for signed-out visitors: what CaseBuddy is, today's real case to try right away,
// how it works, and a worked example of the AI feedback and ideal answer.
import { ArrowDown, ArrowRight, CheckCircle2, Lightbulb, ListChecks, Loader2, PenLine, Puzzle, Sparkles, Trophy } from 'lucide-react';
import CaseWorkspace from './CaseWorkspace';
import Markdown from './Markdown';
import { GoogleIcon, STEPS } from './SignInScreen';
import { CaseTags } from './ui';
import { useGoogleSignIn } from '../hooks/useGoogleSignIn';
import { LANDING_SAMPLE as SAMPLE } from '../data/landingSample';
import type { PublicCase } from '../lib/server/publicCases';
import type { Question } from '../types';

export const publicCaseToQuestion = (c: PublicCase): Question =>
  ({ ...c, datePosted: c.datePosted ? new Date(c.datePosted) : null, vectorIndexed: undefined, vectorIndexError: undefined });

const FEEDBACK_SECTIONS = [
  { key: 'strengths', title: 'Strengths', icon: CheckCircle2, tint: 'text-emerald-700 bg-emerald-50' },
  { key: 'improvements', title: 'To improve', icon: ListChecks, tint: 'text-amber-700 bg-amber-50' },
  { key: 'missing', title: 'You missed', icon: Lightbulb, tint: 'text-rose-700 bg-rose-50' },
  { key: 'frameworks', title: 'Frameworks to use', icon: Puzzle, tint: 'text-purple-700 bg-purple-50' },
] as const;

function GoogleButton({ label = 'Continue with Google', className = '' }: { label?: string; className?: string }) {
  const { signIn, isSigningIn, error } = useGoogleSignIn();
  return (
    <div className={className}>
      <button
        onClick={() => void signIn()}
        disabled={isSigningIn}
        className="inline-flex items-center justify-center gap-3 rounded-xl bg-white px-6 py-3.5 font-semibold text-slate-800 shadow-lg ring-1 ring-black/5 transition hover:bg-slate-50 disabled:opacity-60"
      >
        {isSigningIn ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleIcon />}
        {isSigningIn ? 'Signing in…' : label}
      </button>
      {error && <p className="mt-2 text-sm text-red-200">{error}</p>}
    </div>
  );
}

export default function LandingPage({ todaysCase, loadingCase = false }: { todaysCase: PublicCase | null; loadingCase?: boolean }) {
  return (
    <div>
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-700 to-blue-900 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{ backgroundImage: 'radial-gradient(#fff 1.5px, transparent 1.5px)', backgroundSize: '24px 24px' }}
        />
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-500/30" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-blue-200">Daily case practice</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-extrabold leading-tight sm:text-6xl">
            One case question.
            <br />
            Every single day.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-blue-100 sm:text-xl">
            Solve a real case, get instant AI feedback on your answer, then compare it with the ideal answer and how others
            cracked it. Ten minutes a day makes case interviews feel easy.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            {todaysCase && (
              <a
                href="#today"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 font-bold text-slate-900 shadow-lg transition hover:bg-amber-300"
              >
                Try today&apos;s case <ArrowDown className="h-5 w-5" />
              </a>
            )}
            <GoogleButton />
          </div>
          <p className="mt-4 text-sm text-blue-200">Free. No account needed to read and start today&apos;s case.</p>
        </div>
      </section>

      {/* ---------- Today's case ---------- */}
      <section id="today" className="scroll-mt-20 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-6">
            <h2 className="text-3xl font-bold text-gray-900">Today&apos;s case</h2>
            <p className="mt-1 text-gray-600">
              Start writing now. When you submit, you&apos;ll sign in with Google and get your AI review straight away.
            </p>
          </div>
          {loadingCase ? (
            <div className="h-96 animate-pulse rounded-2xl bg-gray-200" />
          ) : todaysCase ? (
            <CaseWorkspace
              key={todaysCase.id}
              question={publicCaseToQuestion(todaysCase)}
              badge="Today's case"
              publicInfo={{ hasIdeal: todaysCase.hasIdeal, communityCount: todaysCase.communityCount }}
            />
          ) : (
            <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
              <p className="text-gray-600">Today&apos;s case is on its way. Sign in to practise from the full case library.</p>
            </div>
          )}
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="border-y border-gray-100 bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3xl font-bold text-gray-900">How it works</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="rounded-2xl border border-gray-100 bg-gray-50 p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-bold text-blue-600">Step {i + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold text-gray-900">{title}</h3>
                <p className="mt-1 text-sm text-gray-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Worked example ---------- */}
      <section className="py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3xl font-bold text-gray-900">See what you get</h2>
          <p className="mt-1 text-gray-600">A sample answer to a past case, with the real AI feedback CaseBuddy gave it.</p>

          <div className="mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <CaseTags type={SAMPLE.caseType} difficulty={SAMPLE.caseDifficulty} />
            <h3 className="mt-3 text-xl font-bold text-gray-900">{SAMPLE.caseTitle}</h3>
            <p className="mt-2 rounded-xl border-l-4 border-blue-500 bg-gray-50 p-4 text-gray-800">{SAMPLE.caseDescription}</p>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            {/* 1. The answer */}
            <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-bold text-blue-600">
                <PenLine className="h-4 w-4" /> 1 · The answer
              </p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{SAMPLE.answer}</p>
            </div>

            {/* 2. AI feedback */}
            <div className="rounded-2xl border border-purple-100 bg-white p-6 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-bold text-purple-600">
                <Sparkles className="h-4 w-4" /> 2 · AI feedback, in seconds
              </p>
              <div className="mt-3 space-y-4">
                {FEEDBACK_SECTIONS.map(({ key, title, icon: Icon, tint }) => (
                  <div key={key}>
                    <p className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tint}`}>
                      <Icon className="h-3.5 w-3.5" /> {title}
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
                      {SAMPLE.feedback[key].map((point) => (
                        <li key={point} className="flex gap-2">
                          <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gray-300" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Ideal answer */}
            <div className="flex flex-col rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-600">
                <Trophy className="h-4 w-4" /> 3 · The ideal answer
              </p>
              <div className="relative mt-3 max-h-[30rem] overflow-hidden text-sm">
                <Markdown text={SAMPLE.idealExcerpt} />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white to-transparent" />
              </div>
              <p className="mt-3 text-center text-sm font-medium text-emerald-700">
                …continues with pain points, solutions, metrics, risks and a recommendation
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Final call to action ---------- */}
      <section className="bg-gradient-to-br from-blue-700 to-blue-900 py-14 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-3xl font-bold">Your first case takes ten minutes.</h2>
            <p className="mt-2 text-blue-100">Build the habit today. It&apos;s free.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {todaysCase && (
              <a
                href="#today"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 font-bold text-slate-900 shadow-lg hover:bg-amber-300"
              >
                Try today&apos;s case <ArrowRight className="h-5 w-5" />
              </a>
            )}
            <GoogleButton />
          </div>
        </div>
      </section>
    </div>
  );
}
