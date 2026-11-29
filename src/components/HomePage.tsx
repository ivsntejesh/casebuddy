import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { isUserAdmin } from '../lib/adminConfig';
import { feedbackService } from '../lib/feedbackService';
import CaseWorkspace from './CaseWorkspace';
import { collection, query, where, getDocs, limit, getCountFromServer } from 'firebase/firestore';
import { Question } from '../types';
import { BookOpen, CheckCircle2, ArrowRight, Sparkles, Award, Shield } from 'lucide-react';

export default function HomePage() {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user?.email);

  const [loading, setLoading] = useState(true);
  const [todaysQuestion, setTodaysQuestion] = useState<Question | null>(null);
  const [solvedToday, setSolvedToday] = useState(false);

  const [stats, setStats] = useState({
    solved: 0,
    upvotes: 0,
    reviewsLeft: null as number | null,
    totalCases: 0,
  });

  const fetchStats = useCallback(async () => {
    if (!user) return;
    try {
      const [mine, casesCount, daily] = await Promise.all([
        getDocs(query(collection(db, 'answers'), where('userId', '==', user.uid))),
        getCountFromServer(collection(db, 'questions')),
        feedbackService.getUserDailyStats(user.uid, user.email),
      ]);
      setStats({
        solved: mine.size,
        upvotes: mine.docs.reduce((sum, d) => sum + (d.data().upvotes || 0), 0),
        reviewsLeft: daily.remainingToday,
        totalCases: casesCount.data().count,
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const snapshot = await getDocs(query(collection(db, 'questions'), where('isActive', '==', true), limit(1)));
        if (!snapshot.empty) {
          setTodaysQuestion({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Question);
        }
      } catch (error) {
        console.error("Error fetching today's question:", error);
      } finally {
        setLoading(false);
      }
    })();
    fetchStats();
  }, [user, fetchStats]);

  const onSolvedChange = useCallback((solved: boolean, justSubmitted: boolean) => {
    setSolvedToday(solved);
    if (justSubmitted) setStats((s) => ({ ...s, solved: s.solved + 1 }));
  }, []);

  const firstName = user?.displayName?.split(' ')[0];

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl animate-pulse space-y-6">
        <div className="h-10 w-72 rounded-lg bg-gray-200" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-gray-200" />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-gray-200" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      {/* Greeting */}
      <div className="mb-6">
        <p className="text-sm font-medium text-gray-500">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
        <h1 className="text-3xl font-bold text-gray-900">Welcome back{firstName ? `, ${firstName}` : ''}!</h1>
        <p className="mt-1 text-gray-600">
          {solvedToday ? "You've solved today's case. Review it and see how others approached it." : "Ready for today's case?"}
        </p>
      </div>

      {/* Personal stats */}
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Cases you solved', value: stats.solved, icon: CheckCircle2, tint: 'text-emerald-600 bg-emerald-50' },
          { label: 'Upvotes received', value: stats.upvotes, icon: Award, tint: 'text-amber-600 bg-amber-50' },
          {
            label: 'AI reviews left today',
            value: stats.reviewsLeft === null ? '–' : stats.reviewsLeft >= 999 ? '∞' : stats.reviewsLeft,
            icon: Sparkles,
            tint: 'text-purple-600 bg-purple-50',
          },
          { label: 'Cases in library', value: stats.totalCases, icon: BookOpen, tint: 'text-blue-600 bg-blue-50' },
        ].map(({ label, value, icon: Icon, tint }) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ${tint}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold tabular-nums text-gray-900">{value}</p>
              <p className="truncate text-xs text-gray-500">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {todaysQuestion ? (
            <CaseWorkspace
              key={todaysQuestion.id}
              question={todaysQuestion}
              badge="Today's case"
              onSolvedChange={onSolvedChange}
            />
          ) : (
            <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
              <BookOpen className="mx-auto mb-4 h-14 w-14 text-gray-300" />
              <h3 className="mb-2 text-xl font-semibold text-gray-900">No active case today</h3>
              <p className="mb-5 text-gray-600">Check back tomorrow for a new challenge, or practice with past cases.</p>
              <Link
                href="/past-questions"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
              >
                Practice past cases <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-6">
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <h3 className="mb-4 font-semibold text-gray-900">Quick actions</h3>
            <div className="space-y-2">
              {[
                { href: '/past-questions', label: 'Practice past cases', icon: BookOpen },
                { href: '/profile', label: 'My progress', icon: Award },
                ...(isAdmin ? [{ href: '/admin', label: 'Admin panel', icon: Shield }] : []),
              ].map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition hover:bg-gray-100"
                >
                  <span className="flex items-center gap-3 font-medium text-gray-800">
                    <Icon className="h-5 w-5 text-gray-500" /> {label}
                  </span>
                  <ArrowRight className="h-4 w-4 text-gray-400" />
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-blue-50 p-6">
            <h3 className="mb-3 font-semibold text-blue-900">Case interview tips</h3>
            <ul className="space-y-2 text-sm text-blue-900/80">
              {[
                'Clarify the objective before solving',
                'Lay out a clear structure up front',
                'State your assumptions explicitly',
                'Show your calculations',
                'End with a crisp, actionable recommendation',
              ].map((tip) => (
                <li key={tip} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-500" /> {tip}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
