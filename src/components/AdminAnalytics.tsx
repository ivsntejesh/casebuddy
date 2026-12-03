// Admin dashboard: AI spend, tokens, requests (students vs admins), reliability, ratings, platform activity,
// and the AI price list that spend is calculated from. Data: GET /api/admin/metrics.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Loader2,
  RefreshCw,
  Save,
  Table2,
  ThumbsDown,
} from 'lucide-react';
import { authedFetch } from '../lib/apiClient';
import type { AiPricing, AiProvider, ModelPrice } from '../lib/aiPricing';
import type { DailyPoint, Metrics } from '../lib/metricsTypes';

// Chart colors: categorical slots 1-2 of the validated reference palette (light surface).
// Orange is under 3:1 contrast on white, so every chart ships a legend and a table view.
const STUDENT_COLOR = '#257de0';
const ADMIN_COLOR = '#f47230';

// Models listed in the price editor even before they have usage.
const KNOWN_MODELS: { provider: AiProvider; model: string }[] = [
  { provider: 'gemini', model: 'gemini-3.5-flash-lite' },
  { provider: 'gemini', model: 'gemini-3.8-flash' },
  { provider: 'openai', model: 'gpt-6-luna' },
  { provider: 'openai', model: 'text-embedding-3-small' },
];

const FEATURE_LABELS: Record<string, string> = {
  feedback: 'Student feedback',
  'ideal-solution': 'Ideal solutions',
  'similar-cases': 'Similar cases (embeddings)',
  'index-case': 'Case indexing (embeddings)',
};

// ---------- formatting ----------
const fmtInt = (n: number) => n.toLocaleString();
function fmtCompact(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}
function fmtUsd(n: number | null | undefined) {
  if (n === null || n === undefined) return '—';
  if (n === 0) return '$0.00';
  if (n < 0.0001) return '<$0.0001';
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}
const fmtMs = (ms: number | null) => (ms === null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const fmtPct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');
const fmtDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

// ---------- small building blocks ----------
function Tile({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-900">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function DataTable({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
            {head.map((h, i) => (
              <th key={h} className={`py-2 pr-4 font-medium ${i > 0 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, r) => (
            <tr key={r} className="border-b border-gray-100 last:border-0">
              {cells.map((c, i) => (
                <td key={i} className={`py-2 pr-4 text-gray-800 ${i > 0 ? 'text-right tabular-nums' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- bar chart (1 series, or 2 stacked) ----------
interface Series {
  key: keyof DailyPoint;
  label: string;
  color: string;
}

function DailyBars({
  daily,
  series,
  format = fmtInt,
  tooltipExtra,
}: {
  daily: DailyPoint[];
  series: Series[];
  format?: (n: number) => string;
  tooltipExtra?: (d: DailyPoint) => React.ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = daily.map((d) => series.reduce((n, s) => n + (d[s.key] as number), 0));
  const max = Math.max(...totals, 0);
  // A round-ish top for the gridline labels.
  const top = max === 0 ? 1 : niceCeil(max);
  const HEIGHT = 160;
  const labelEvery = Math.ceil(daily.length / 6);

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-gray-600">
          {series.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        {/* y axis */}
        <div className="flex flex-col justify-between text-right text-[11px] tabular-nums text-gray-400" style={{ height: HEIGHT }}>
          <span>{format(top)}</span>
          <span>{format(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative flex-1">
          {/* recessive gridlines */}
          {[0, 0.5, 1].map((f) => (
            <div key={f} className="absolute left-0 right-0 border-t border-gray-100" style={{ top: HEIGHT * f }} />
          ))}
          <div className="relative flex items-end" style={{ height: HEIGHT, gap: 2 }} onMouseLeave={() => setHover(null)}>
            {daily.map((d, i) => {
              const parts = series.map((s) => ({ ...s, value: d[s.key] as number })).filter((p) => p.value > 0);
              return (
                // The whole column is the hover target, not just the bar.
                <div
                  key={d.day}
                  className={`flex h-full min-w-0 flex-1 flex-col justify-end ${hover === i ? 'bg-gray-50' : ''}`}
                  onMouseEnter={() => setHover(i)}
                >
                  {parts
                    .slice()
                    .reverse()
                    .map((p, j) => (
                      <div
                        key={p.label}
                        style={{
                          height: Math.max(2, (p.value / top) * HEIGHT),
                          background: p.color,
                          // 4px rounded data-end on the top segment only; 2px surface gap between segments.
                          borderRadius: j === 0 ? '4px 4px 0 0' : 0,
                          marginBottom: j < parts.length - 1 ? 2 : 0,
                        }}
                      />
                    ))}
                </div>
              );
            })}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute z-10 w-48 rounded-lg border border-gray-200 bg-white p-3 text-xs shadow-lg"
              style={{
                top: 0,
                left: `min(max(0px, calc(${((hover + 0.5) / daily.length) * 100}% - 96px)), calc(100% - 192px))`,
              }}
            >
              <p className="mb-1 font-semibold text-gray-900">{fmtDay(daily[hover].day)}</p>
              {series.map((s) => (
                <p key={s.label} className="flex items-center justify-between gap-2 text-gray-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                    {s.label}
                  </span>
                  <span className="tabular-nums">{format(daily[hover][s.key] as number)}</span>
                </p>
              ))}
              {tooltipExtra?.(daily[hover])}
            </div>
          )}
          {/* x axis */}
          <div className="mt-1 flex text-[11px] text-gray-400" style={{ gap: 2 }}>
            {daily.map((d, i) => (
              <div key={d.day} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
                {i % labelEvery === 0 ? fmtDay(d.day) : ''}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function niceCeil(n: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(n)));
  const steps = [1, 2, 2.5, 5, 10];
  for (const s of steps) if (s * pow >= n) return s * pow;
  return 10 * pow;
}

// ---------- price editor ----------
function PricingEditor({ metrics, onSaved }: { metrics: Metrics; onSaved: (p: AiPricing) => void }) {
  const initialRows = useMemo(() => {
    const keys = new Map<string, { provider: AiProvider; model: string }>();
    for (const m of KNOWN_MODELS) keys.set(`${m.provider}:${m.model}`, m);
    for (const m of metrics.byModel) keys.set(`${m.provider}:${m.model}`, { provider: m.provider as AiProvider, model: m.model });
    for (const m of metrics.pricing.models) keys.set(`${m.provider}:${m.model}`, m);
    return Array.from(keys.values()).map((k) => {
      const saved = metrics.pricing.models.find((p) => p.provider === k.provider && p.model === k.model);
      return { ...k, input: saved ? String(saved.inputPerM) : '', output: saved ? String(saved.outputPerM) : '' };
    });
  }, [metrics]);

  const [rows, setRows] = useState(initialRows);
  const [geminiFree, setGeminiFree] = useState(metrics.pricing.freeProviders.includes('gemini'));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setRows(initialRows), [initialRows]);

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const models: ModelPrice[] = rows
        .filter((r) => r.input.trim() !== '' || r.output.trim() !== '')
        .map((r) => ({ provider: r.provider, model: r.model, inputPerM: Number(r.input || 0), outputPerM: Number(r.output || 0) }));
      const { pricing } = await authedFetch<{ pricing: AiPricing }>('/api/admin/pricing', {
        body: { models, freeProviders: geminiFree ? ['gemini'] : [] },
      });
      setMessage({ ok: true, text: 'Prices saved. Spend has been recalculated.' });
      onSaved(pricing);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Could not save prices' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section title="AI prices (USD per 1M tokens)">
      <p className="mb-4 text-sm text-gray-600">
        Copy these from the Google AI and OpenAI pricing pages. Reasoning tokens are billed as output. Models without a
        price are left out of spend. Changing a price recalculates all past usage.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="py-2 pr-4 font-medium">Model</th>
              <th className="py-2 pr-4 font-medium">Input $/1M</th>
              <th className="py-2 pr-4 font-medium">Output $/1M</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.provider}:${r.model}`} className="border-b border-gray-100 last:border-0">
                <td className="py-2 pr-4 text-gray-800">
                  <span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">{r.provider}</span>
                  {r.model}
                </td>
                {(['input', 'output'] as const).map((field) => (
                  <td key={field} className="py-2 pr-4">
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      inputMode="decimal"
                      value={r[field]}
                      placeholder="not set"
                      aria-label={`${r.model} ${field} price per 1M tokens`}
                      onChange={(e) =>
                        setRows((prev) => prev.map((row, j) => (j === i ? { ...row, [field]: e.target.value } : row)))
                      }
                      className="w-28 rounded-md border border-gray-300 px-2 py-1 tabular-nums focus:border-blue-500 focus:outline-none"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={geminiFree} onChange={(e) => setGeminiFree(e.target.checked)} />
        Gemini is on the free tier (its usage costs $0; the dashboard still shows what it would cost)
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save prices
        </button>
        {message && <span className={`text-sm ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</span>}
        {metrics.pricing.updatedAt && (
          <span className="text-xs text-gray-500">Last updated {new Date(metrics.pricing.updatedAt).toLocaleString()}</span>
        )}
      </div>
    </Section>
  );
}

// ---------- main ----------
const fetchMetrics = (days: number) => authedFetch<Metrics>(`/api/admin/metrics?days=${days}`, { method: 'GET' });

/** `loadMetrics` defaults to the real API; it can be swapped for previews with sample data. */
export default function AdminAnalytics({ loadMetrics = fetchMetrics }: { loadMetrics?: (days: number) => Promise<Metrics> }) {
  const [days, setDays] = useState(30);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMetrics(await loadMetrics(days));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load metrics');
    } finally {
      setLoading(false);
    }
  }, [days, loadMetrics]);

  useEffect(() => {
    load();
  }, [load]);

  const t = metrics?.totals;
  const ratingTotals = useMemo(() => {
    const up = metrics?.ratings.byModel.reduce((n, m) => n + m.up, 0) ?? 0;
    const down = metrics?.ratings.byModel.reduce((n, m) => n + m.down, 0) ?? 0;
    return { up, down };
  }, [metrics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-blue-600" />
          <h2 className="text-xl font-semibold text-gray-900">AI &amp; usage</h2>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label="Date range">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                aria-pressed={days === d}
                className={`rounded-md px-3 py-1 text-sm ${days === d ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {d} days
              </button>
            ))}
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="h-5 w-5 flex-shrink-0" />
          {error}
        </div>
      )}

      {loading && !metrics && (
        <div className="grid grid-cols-2 gap-3 animate-pulse lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-gray-100" />
          ))}
        </div>
      )}

      {metrics && t && (
        <>
          {(metrics.unpricedModels.length > 0 || metrics.truncated) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-600" />
              <div>
                {metrics.unpricedModels.length > 0 && (
                  <p>
                    Spend leaves out models with no price yet: {metrics.unpricedModels.join(', ')}. Add their prices at the
                    bottom of this page.
                  </p>
                )}
                {metrics.truncated && <p>This range has more usage than one load reads; totals are partial. Try a shorter range.</p>}
              </div>
            </div>
          )}

          {/* Headline numbers */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="AI spend" value={fmtUsd(t.cost)} sub={<>At list price: {fmtUsd(t.listCost)}</>} />
            <Tile
              label="AI requests"
              value={fmtInt(t.requests)}
              sub={`${fmtInt(t.studentRequests)} students · ${fmtInt(t.adminRequests)} admins`}
            />
            <Tile
              label="Tokens"
              value={fmtCompact(t.inputTokens + t.outputTokens)}
              sub={`${fmtCompact(t.inputTokens)} in · ${fmtCompact(t.outputTokens)} out (${fmtCompact(t.reasoningTokens)} reasoning)`}
            />
            <Tile label="Response time" value={fmtMs(t.p50LatencyMs)} sub={`typical · slowest 5%: ${fmtMs(t.p95LatencyMs)}`} />
            <Tile label="Failed requests" value={fmtPct(t.failures, t.requests)} sub={`${fmtInt(t.failures)} of ${fmtInt(t.requests)}`} />
            <Tile
              label="Needed a backup model"
              value={fmtPct(t.fallbacks, t.requests - t.failures)}
              sub="first model failed, another answered"
            />
            <Tile
              label="Feedback rated helpful"
              value={fmtPct(ratingTotals.up, ratingTotals.up + ratingTotals.down)}
              sub={`${ratingTotals.up} 👍 · ${ratingTotals.down} 👎`}
            />
            <Tile
              label="Daily-limit hits"
              value={fmtInt(metrics.platform.limitHits)}
              sub="students who used all 3 reviews in a day"
            />
          </div>

          {/* Requests per day */}
          <Section
            title="AI requests per day"
            action={
              <button
                onClick={() => setShowTable((v) => !v)}
                className="inline-flex items-center gap-1.5 text-sm text-blue-700 hover:underline"
              >
                {showTable ? <BarChart3 className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
                {showTable ? 'Show chart' : 'Show table'}
              </button>
            }
          >
            {showTable ? (
              <DataTable
                head={['Day', 'Students', 'Admins', 'Failed', 'Tokens', 'Spend', 'Answers', 'Active users', 'Sign-ups', 'Limit hits']}
                rows={metrics.daily
                  .slice()
                  .reverse()
                  .map((d) => [
                    fmtDay(d.day),
                    fmtInt(d.studentRequests),
                    fmtInt(d.adminRequests),
                    fmtInt(d.failures),
                    fmtCompact(d.tokens),
                    fmtUsd(d.cost),
                    fmtInt(d.answers),
                    fmtInt(d.activeUsers),
                    fmtInt(d.signups),
                    fmtInt(d.limitHits),
                  ])}
                empty="No data in this range."
              />
            ) : (
              <DailyBars
                daily={metrics.daily}
                series={[
                  { key: 'studentRequests', label: 'Students', color: STUDENT_COLOR },
                  { key: 'adminRequests', label: 'Admins', color: ADMIN_COLOR },
                ]}
                tooltipExtra={(d) => (
                  <div className="mt-1 border-t border-gray-100 pt-1 text-gray-600">
                    <p className="flex justify-between"><span>Failed</span><span className="tabular-nums">{d.failures}</span></p>
                    <p className="flex justify-between"><span>Tokens</span><span className="tabular-nums">{fmtCompact(d.tokens)}</span></p>
                    <p className="flex justify-between"><span>Spend</span><span className="tabular-nums">{fmtUsd(d.cost)}</span></p>
                  </div>
                )}
              />
            )}
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Tokens per day">
              <DailyBars daily={metrics.daily} series={[{ key: 'tokens', label: 'Tokens', color: STUDENT_COLOR }]} format={fmtCompact} />
            </Section>
            <Section title="Platform activity">
              <div className="grid grid-cols-2 gap-3">
                <Tile label="Total users" value={fmtInt(metrics.platform.totalUsers)} />
                <Tile label="New users" value={fmtInt(metrics.platform.newUsers)} sub={`in the last ${metrics.range.days} days`} />
                <Tile label="Active users" value={fmtInt(metrics.platform.activeUsers)} sub="answered a case or used AI" />
                <Tile label="Answers submitted" value={fmtInt(metrics.platform.studentAnswers)} sub="by students" />
              </div>
            </Section>
          </div>

          <Section title="By model">
            <DataTable
              head={['Model', 'Calls', 'Answered', 'Failed', 'Input tokens', 'Output tokens', 'Typical time', 'Spend', 'At list price']}
              rows={metrics.byModel.map((m) => [
                <span key="m">
                  <span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">{m.provider}</span>
                  {m.model}
                </span>,
                fmtInt(m.calls),
                fmtInt(m.served),
                `${fmtInt(m.failures)} (${fmtPct(m.failures, m.calls)})`,
                fmtCompact(m.inputTokens),
                fmtCompact(m.outputTokens),
                fmtMs(m.p50LatencyMs),
                m.cost === null ? <span key="c" className="text-amber-700">no price</span> : fmtUsd(m.cost),
                fmtUsd(m.listCost),
              ])}
              empty="No AI calls in this range."
            />
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="By feature">
              <DataTable
                head={['Feature', 'Requests', 'Failed', 'Backup used', 'Typical', 'Slowest 5%', 'Spend']}
                rows={metrics.byFeature.map((f) => [
                  FEATURE_LABELS[f.feature] ?? f.feature,
                  fmtInt(f.requests),
                  fmtInt(f.failures),
                  fmtInt(f.fallbacks),
                  fmtMs(f.p50LatencyMs),
                  fmtMs(f.p95LatencyMs),
                  fmtUsd(f.cost),
                ])}
                empty="No AI calls in this range."
              />
            </Section>
            <Section title="Top users">
              <DataTable
                head={['User', 'Role', 'Requests', 'Tokens', 'Spend']}
                rows={metrics.topUsers.map((u) => [
                  u.name,
                  u.role === 'admin' ? 'Admin' : 'Student',
                  fmtInt(u.requests),
                  fmtCompact(u.tokens),
                  fmtUsd(u.cost),
                ])}
                empty="No AI calls in this range."
              />
            </Section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Feedback ratings by model">
              <DataTable
                head={['Model', '👍', '👎', 'Helpful']}
                rows={metrics.ratings.byModel.map((m) => [m.model, fmtInt(m.up), fmtInt(m.down), fmtPct(m.up, m.up + m.down)])}
                empty="No ratings yet. Students can rate each AI review with 👍 or 👎."
              />
              {metrics.ratings.recentDown.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-gray-800">
                    <ThumbsDown className="h-4 w-4 text-rose-600" /> Recently rated not helpful
                  </p>
                  <ul className="space-y-1 text-sm">
                    {metrics.ratings.recentDown.map((r) => (
                      <li key={r.feedbackId} className="flex flex-wrap justify-between gap-2">
                        {r.questionId ? (
                          <Link href={`/case/${r.questionId}`} className="text-blue-700 hover:underline">
                            {r.questionTitle || 'Untitled case'}
                          </Link>
                        ) : (
                          <span>{r.questionTitle || 'Untitled case'}</span>
                        )}
                        <span className="text-gray-500">
                          {r.model ?? 'unknown model'} · {r.ratedAt ? new Date(r.ratedAt).toLocaleDateString() : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>
            <Section title="Recent failures">
              {metrics.recentFailures.length ? (
                <ul className="space-y-3 text-sm">
                  {metrics.recentFailures.map((f, i) => (
                    <li key={i} className="border-b border-gray-100 pb-2 last:border-0">
                      <p className="flex flex-wrap justify-between gap-2">
                        <span className="font-medium text-gray-900">{FEATURE_LABELS[f.feature] ?? f.feature}</span>
                        <span className="text-gray-500">
                          {f.role === 'admin' ? 'Admin' : 'Student'} · {f.at ? new Date(f.at).toLocaleString() : ''}
                        </span>
                      </p>
                      <p className="text-gray-600">
                        {f.attempts.map((a) => `${a.model}: ${a.error ?? 'ok'}`).join(' → ') || f.error}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500">No failed AI requests in this range.</p>
              )}
            </Section>
          </div>

          <PricingEditor
            metrics={metrics}
            onSaved={() => {
              load();
            }}
          />
        </>
      )}
    </div>
  );
}
