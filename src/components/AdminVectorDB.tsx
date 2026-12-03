// Admin tools for the similar-cases index (Pinecone): connection test, case count, and re-indexing.
// New cases are indexed automatically when added; these are for repairs.
import { useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { vectorDBService } from '../lib/vectordb';
import { Question } from '../types';
import { AlertCircle, CheckCircle, Database, Hash, Loader2, RefreshCw, Wifi } from 'lucide-react';
import { card } from './ui';

export default function AdminVectorDB() {
  const [indexing, setIndexing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const indexAllCases = async () => {
    if (!confirm('This re-indexes ALL cases and may take a few minutes. Keep this tab open until it finishes. Continue?')) {
      return;
    }

    setIndexing(true);
    setStatus('idle');
    setMessage('Starting indexing…');

    try {
      const snapshot = await getDocs(collection(db, 'questions'));
      const questions = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Question);
      setProgress({ current: 0, total: questions.length });

      let successCount = 0;
      let failCount = 0;
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        try {
          await vectorDBService.indexCase(q.id, q.title, q.description, q.type, q.difficulty);
          successCount++;
          // Gentle rate limiting.
          await new Promise((resolve) => setTimeout(resolve, 300));
        } catch (error) {
          console.error(`Failed to index ${q.id}:`, error);
          failCount++;
        }
        setProgress({ current: i + 1, total: questions.length });
      }

      setStatus(failCount ? 'error' : 'success');
      setMessage(`Indexing finished: ${successCount} indexed, ${failCount} failed, out of ${questions.length} cases.`);
    } catch (error) {
      console.error('Error indexing cases:', error);
      setStatus('error');
      setMessage('Indexing failed. Check the browser console for details.');
    } finally {
      setIndexing(false);
    }
  };

  const testHealthCheck = async () => {
    setBusy(true);
    setStatus('idle');
    setMessage('Checking the connection…');
    try {
      const isHealthy = await vectorDBService.healthCheck();
      setStatus(isHealthy ? 'success' : 'error');
      setMessage(isHealthy ? 'The similar-cases index is connected and healthy.' : 'Could not connect. Check the Pinecone and OpenAI keys.');
    } catch {
      setStatus('error');
      setMessage('Connection test failed.');
    } finally {
      setBusy(false);
    }
  };

  const getIndexingStats = async () => {
    setBusy(true);
    setStatus('idle');
    setMessage('Counting cases…');
    try {
      const snapshot = await getDocs(collection(db, 'questions'));
      setStatus('success');
      setMessage(`${snapshot.size} cases in the database.`);
    } catch (error) {
      console.error('Stats error:', error);
      setStatus('error');
      setMessage('Failed to count cases.');
    } finally {
      setBusy(false);
    }
  };

  const disabled = indexing || busy;
  const secondary =
    'inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-gray-700 ring-1 ring-gray-200 transition hover:bg-gray-50 disabled:opacity-60';

  return (
    <section className={`${card} p-6`}>
      <div className="mb-1 flex items-center gap-2">
        <Database className="h-5 w-5 text-purple-600" />
        <h2 className="text-lg font-semibold text-gray-900">Similar-cases index</h2>
      </div>
      <p className="mb-4 text-sm text-gray-600">
        Powers "Show similar cases" for students. New cases are indexed automatically when you add them; re-index only if
        some cases are missing from recommendations. Re-indexing takes about a minute per 10 cases.
      </p>

      <div className="flex flex-wrap gap-2">
        <button onClick={testHealthCheck} disabled={disabled} className={secondary}>
          <Wifi className="h-4 w-4" /> Test connection
        </button>
        <button onClick={getIndexingStats} disabled={disabled} className={secondary}>
          <Hash className="h-4 w-4" /> Count cases
        </button>
        <button
          onClick={indexAllCases}
          disabled={disabled}
          className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-purple-700 disabled:opacity-60"
        >
          {indexing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {indexing ? `Indexing… ${progress.current}/${progress.total}` : 'Re-index all cases'}
        </button>
      </div>

      {indexing && progress.total > 0 && (
        <div className="mt-4">
          <div className="h-2 w-full rounded-full bg-gray-100">
            <div
              className="h-2 rounded-full bg-purple-500 transition-all duration-300"
              style={{ width: `${(progress.current / progress.total) * 100}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-gray-600">
            Indexing case {progress.current} of {progress.total}. Don't close this tab.
          </p>
        </div>
      )}

      {message && (
        <div
          className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-sm ${
            status === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : status === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-blue-200 bg-blue-50 text-blue-800'
          }`}
        >
          {status === 'success' && <CheckCircle className="h-5 w-5 flex-shrink-0 text-emerald-600" />}
          {status === 'error' && <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />}
          {status === 'idle' && <Loader2 className="h-5 w-5 flex-shrink-0 animate-spin text-blue-600" />}
          <p>{message}</p>
        </div>
      )}
    </section>
  );
}
