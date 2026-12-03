// Similar cases (Pinecone). Nothing is fetched until the user clicks "Show similar cases".
// Each card links to the case's own page at /case/<id>.
import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { vectorDBService, SimilarCase } from '../lib/vectordb';
import Link from 'next/link';
import { 
  Sparkles, 
  ArrowRight, 
  Users, 
  Target,
  CheckCircle,
  Loader,
  AlertCircle 
} from 'lucide-react';

interface SimilarCasesProps {
  questionId: string;
  questionTitle: string;
  questionDescription: string;
  questionType: 'consulting' | 'product';
  questionDifficulty: 'easy' | 'medium' | 'hard';
}

// Cache for similar cases
const similarCasesCache = new Map<string, {
  data: SimilarCase[];
  timestamp: number;
}>();

const CACHE_DURATION = 24 * 60 * 60 * 1000;

export default function SimilarCases({
  questionId,
  questionTitle,
  questionDescription,
  questionType,
  questionDifficulty,
}: SimilarCasesProps) {
  const { user } = useAuth();
  const [similarCases, setSimilarCases] = useState<SimilarCase[]>([]);
  const [requested, setRequested] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [solvedCaseIds, setSolvedCaseIds] = useState<Set<string>>(new Set());

  // Opening another case hides the list again until asked.
  useEffect(() => {
    setRequested(false);
    setSimilarCases([]);
    setError(null);
  }, [questionId]);

  useEffect(() => {
    if (!requested) return;
    fetchSimilarCases();
    if (user) {
      fetchUserSolvedCases();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested, questionId, user]);

  const fetchUserSolvedCases = async () => {
    if (!user) return;
    
    try {
      const answersRef = collection(db, 'answers');
      const q = query(answersRef, where('userId', '==', user.uid));
      const snapshot = await getDocs(q);
      
      const solved = new Set<string>();
      snapshot.docs.forEach(doc => {
        solved.add(doc.data().questionId);
      });
      
      setSolvedCaseIds(solved);
    } catch (error) {
      console.error('Error fetching solved cases:', error);
    }
  };

  const fetchSimilarCases = async () => {
    setLoading(true);
    setError(null);

    try {
      // Check cache first
      const cached = similarCasesCache.get(questionId);
      const now = Date.now();

      if (cached && (now - cached.timestamp) < CACHE_DURATION) {
        console.log('✅ Using cached similar cases for:', questionId);
        setSimilarCases(cached.data);
        setLoading(false);
        return;
      }

      console.log('🔍 Fetching fresh similar cases for:', questionId);
      
      const similar = await vectorDBService.findSimilarCases(
        questionId,
        questionTitle,
        questionDescription,
        5
      );

      // Update cache
      similarCasesCache.set(questionId, {
        data: similar,
        timestamp: now,
      });

      // Also store in localStorage
      try {
        localStorage.setItem(`similar_cases_${questionId}`, JSON.stringify({
          data: similar,
          timestamp: now,
        }));
      } catch (e) {
        console.warn('Failed to cache to localStorage:', e);
      }

      setSimilarCases(similar);
    } catch (err) {
      console.error('Error fetching similar cases:', err);
      
      // Try loading from localStorage as fallback
      try {
        const cached = localStorage.getItem(`similar_cases_${questionId}`);
        if (cached) {
          const { data, timestamp } = JSON.parse(cached);
          if ((Date.now() - timestamp) < CACHE_DURATION) {
            console.log('✅ Using localStorage cache as fallback');
            setSimilarCases(data);
            return;
          }
        }
      } catch (e) {
        console.warn('Failed to load from localStorage:', e);
      }
      
      setError('Failed to load similar cases. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy': return 'bg-blue-100 text-blue-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'hard': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'consulting': return 'bg-green-100 text-green-800';
      case 'product': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

  if (!requested) {
    return (
      <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-purple-50 to-blue-50 p-5 shadow-sm">
        <div className="mb-3 flex items-start gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 flex-shrink-0 text-purple-600" />
          <div>
            <h3 className="font-semibold text-gray-900">Want more practice like this?</h3>
            <p className="text-sm text-gray-600">Find related cases that use the same skills.</p>
          </div>
        </div>
        <button
          onClick={() => setRequested(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700"
        >
          <Sparkles className="h-4 w-4" /> Show similar cases
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-4">
          <Sparkles className="w-5 h-5 text-purple-600 animate-pulse" />
          <h3 className="text-lg font-semibold text-gray-900">Finding Similar Cases...</h3>
        </div>
        <div className="flex items-center justify-center py-8">
          <Loader className="w-8 h-8 text-purple-500 animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-red-200 p-6">
        <div className="flex items-center space-x-2 text-red-600">
          <AlertCircle className="w-5 h-5" />
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  if (similarCases.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-4">
          <Sparkles className="w-5 h-5 text-purple-600" />
          <h3 className="text-lg font-semibold text-gray-900">Similar Cases</h3>
        </div>
        <p className="text-gray-600 text-sm">
          No similar cases found yet. This feature learns as more cases are added!
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-purple-50 to-blue-50 p-5 shadow-sm">
      <div className="mb-1 flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-purple-600" />
        <h3 className="text-lg font-semibold text-gray-900">Similar cases</h3>
        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">AI matched</span>
      </div>
      <p className="mb-4 text-sm text-gray-600">Practise the same skills on related cases.</p>

      <div className="space-y-3">
        {similarCases.map((similarCase) => {
          const isSolved = solvedCaseIds.has(similarCase.questionId);
          const totalAnswers = similarCase.totalAnswers ?? 0;
          return (
            <Link
              key={similarCase.questionId}
              href={`/case/${similarCase.questionId}`}
              className="group block rounded-xl border border-gray-200 bg-white p-4 transition hover:border-purple-300 hover:shadow-md"
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <h4 className="line-clamp-1 font-semibold text-gray-900 group-hover:text-purple-700">
                  {similarCase.title}
                </h4>
                <span className="flex flex-shrink-0 items-center gap-1 text-sm font-medium text-purple-700 opacity-0 transition group-hover:opacity-100">
                  {isSolved ? 'Review' : 'Solve'} <ArrowRight className="h-4 w-4" />
                </span>
              </div>

              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getTypeColor(similarCase.type)}`}>
                  {capitalize(similarCase.type)}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getDifficultyColor(similarCase.difficulty)}`}>
                  {capitalize(similarCase.difficulty)}
                </span>
                {isSolved ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    <CheckCircle className="h-3 w-3" /> Solved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                    <Target className="h-3 w-3" /> Not tried yet
                  </span>
                )}
                <span className="text-xs text-gray-500">{Math.round(similarCase.similarity * 100)}% match</span>
              </div>

              <p className="line-clamp-2 text-sm text-gray-600">{similarCase.description}</p>

              {totalAnswers > 0 && (
                <p className="mt-2 flex items-center gap-1 text-xs text-gray-500">
                  <Users className="h-3 w-3" /> {totalAnswers} solution{totalAnswers === 1 ? '' : 's'}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
