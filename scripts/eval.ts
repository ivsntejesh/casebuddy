// AI evals: runs the fixed test set (evals/cases.ts) through each model and grades the output.
//
//   npm run eval                                   all default models, both features
//   npm run eval -- --models openai:gpt-6-luna     just one model
//   npm run eval -- --only feedback                just feedback (or: --only ideal)
//   npm run eval -- --runs 3                       repeat each case to see variance
//
// It uses the same prompts and code as production (src/lib/server/ai.ts), pinned to one model at
// a time with no fallback, and does not log to aiUsage. Keys come from .env.local.
//
// Grading:
//   - Hard checks: the output must parse (every feedback bucket / every solution section) and the
//     ideal solution must be roughly the requested length.
//   - A judge model (EVAL_JUDGE_MODEL, default gpt-6-luna at high effort) scores quality 1-5 and
//     checks whether feedback caught each known gap in the student's answer. A judge grading its
//     own model's output may be lenient; treat cross-model scores as a guide, not ground truth.
//
// Results are printed and saved to evals/results/<timestamp>.json.
import fs from 'node:fs';
import path from 'node:path';
import OpenAI from 'openai';
import { generateAnswerFeedback, generateIdealSolution, feedbackToMarkdown } from '../src/lib/server/ai';
import { FEEDBACK_CASES, SOLUTION_CASES } from '../evals/cases';

type Provider = 'gemini' | 'openai';
interface Target {
  provider: Provider;
  model: string;
}

const DEFAULT_TARGETS = 'gemini:gemini-3.5-flash-lite,openai:gpt-6-luna';
const WORD_RANGE = { easy: [450, 600], medium: [600, 800], hard: [800, 1000] } as const;
// Allowed slack around the requested length before it counts as a failure.
const LENGTH_TOLERANCE = 0.25;

// ---------- args ----------
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const targets: Target[] = (arg('models') ?? DEFAULT_TARGETS).split(',').map((t) => {
  const [provider, ...rest] = t.trim().split(':');
  if ((provider !== 'gemini' && provider !== 'openai') || !rest.length) {
    throw new Error(`Bad --models entry "${t}". Use provider:model, e.g. openai:gpt-6-luna`);
  }
  return { provider, model: rest.join(':') };
});
const only = arg('only');
const runs = Math.max(1, Number(arg('runs') ?? 1));
const judgeModel = process.env.EVAL_JUDGE_MODEL || 'gpt-6-luna';

if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is needed for the judge. Put it in .env.local.');
  process.exit(1);
}
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ---------- judge ----------
async function judge<T>(name: string, prompt: string, schema: Record<string, unknown>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await openai.responses.create({
        model: judgeModel,
        input: prompt,
        reasoning: { effort: 'high' },
        max_output_tokens: 16_000,
        store: false,
        text: { format: { type: 'json_schema', name, schema, strict: true } },
      });
      return JSON.parse(response.output_text) as T;
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 2_000 * attempt));
    }
  }
}

const score = { type: 'integer', minimum: 1, maximum: 5 };

interface FeedbackGrade {
  caught: { gap: string; caught: boolean }[];
  specificity: number;
  accuracy: number;
  actionability: number;
  invents_content: boolean;
  comment: string;
}

const FEEDBACK_GRADE_SCHEMA = {
  type: 'object',
  properties: {
    caught: {
      type: 'array',
      items: {
        type: 'object',
        properties: { gap: { type: 'string' }, caught: { type: 'boolean' } },
        required: ['gap', 'caught'],
        additionalProperties: false,
      },
    },
    specificity: score,
    accuracy: score,
    actionability: score,
    invents_content: { type: 'boolean' },
    comment: { type: 'string' },
  },
  required: ['caught', 'specificity', 'accuracy', 'actionability', 'invents_content', 'comment'],
  additionalProperties: false,
};

function gradeFeedback(c: (typeof FEEDBACK_CASES)[number], feedback: string) {
  return judge<FeedbackGrade>(
    'feedback_grade',
    `You are grading an AI's feedback on a student's case-interview answer. Be strict.

Case: ${c.title}
${c.description}

<student_answer>
${c.answer}
</student_answer>

<ai_feedback>
${feedback}
</ai_feedback>

1. For each of these known gaps in the student's answer, say whether the feedback clearly points it out
   (wording may differ; a vague hint does not count):
${c.mustCatch.map((g) => `   - ${g}`).join('\n')}
   Return one "caught" entry per gap, with "gap" copied exactly.
2. Score 1-5 (5 = excellent):
   - specificity: tied to THIS answer and case, not generic advice
   - accuracy: claims about the answer and the business are correct
   - actionability: the student knows exactly what to do differently
3. invents_content: true if the feedback praises or criticises things the student did not actually write.
4. comment: one sentence on the biggest weakness of the feedback.`,
    FEEDBACK_GRADE_SCHEMA
  );
}

interface SolutionGrade {
  answers_the_question: number;
  case_specific: number;
  numbers_and_math: number;
  structure: number;
  math_errors: boolean;
  comment: string;
}

const SOLUTION_GRADE_SCHEMA = {
  type: 'object',
  properties: {
    answers_the_question: score,
    case_specific: score,
    numbers_and_math: score,
    structure: score,
    math_errors: { type: 'boolean' },
    comment: { type: 'string' },
  },
  required: ['answers_the_question', 'case_specific', 'numbers_and_math', 'structure', 'math_errors', 'comment'],
  additionalProperties: false,
};

function gradeSolution(c: (typeof SOLUTION_CASES)[number], solution: string) {
  return judge<SolutionGrade>(
    'solution_grade',
    `You are grading a model "ideal answer" to a ${c.type} case interview, as a demanding interviewer would. Be strict.

Case (${c.difficulty}): ${c.title}
${c.description}

<solution>
${solution}
</solution>

Score 1-5 (5 = what a top candidate would say):
- answers_the_question: commits to a clear, defended answer instead of hedging or giving a process
- case_specific: decisions, numbers and examples are specific to this company and situation
- numbers_and_math: assumptions are realistic and the arithmetic is correct and consistent
- structure: logical, MECE, easy to follow
math_errors: true if any calculation is wrong or numbers contradict each other.
comment: one sentence on the biggest weakness.`,
    SOLUTION_GRADE_SCHEMA
  );
}

// ---------- run ----------
interface Row {
  feature: 'feedback' | 'ideal';
  target: string;
  caseId: string;
  run: number;
  ok: boolean;
  error?: string;
  latencyMs: number;
  words?: number;
  lengthOk?: boolean;
  grade?: FeedbackGrade | SolutionGrade;
  output?: string;
}

const label = (t: Target) => `${t.provider}:${t.model}`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f1 = (n: number) => (Number.isNaN(n) ? '—' : n.toFixed(1));
const pct = (n: number) => (Number.isNaN(n) ? '—' : `${Math.round(n * 100)}%`);

async function main() {
  const rows: Row[] = [];
  console.log(`Models: ${targets.map(label).join(', ')}   Judge: ${judgeModel}   Runs: ${runs}\n`);

  for (const target of targets) {
    for (let run = 1; run <= runs; run++) {
      if (only !== 'ideal') {
        for (const c of FEEDBACK_CASES) {
          const started = Date.now();
          const row: Row = { feature: 'feedback', target: label(target), caseId: c.id, run, ok: false, latencyMs: 0 };
          try {
            const { value } = await generateAnswerFeedback(c.title, c.description, c.answer, { only: target });
            row.latencyMs = Date.now() - started;
            row.output = feedbackToMarkdown(value);
            row.ok = true;
            row.grade = await gradeFeedback(c, row.output);
          } catch (err) {
            row.latencyMs ||= Date.now() - started;
            row.error = err instanceof Error ? err.message : String(err);
          }
          rows.push(row);
          console.log(`  ${row.ok ? '✓' : '✗'} feedback  ${label(target)}  ${c.id}  ${(row.latencyMs / 1000).toFixed(1)}s${row.error ? `  ${row.error}` : ''}`);
        }
      }
      if (only !== 'feedback') {
        for (const c of SOLUTION_CASES) {
          const started = Date.now();
          const row: Row = { feature: 'ideal', target: label(target), caseId: c.id, run, ok: false, latencyMs: 0 };
          try {
            const { value } = await generateIdealSolution(c.title, c.description, c.type, c.difficulty, { only: target });
            row.latencyMs = Date.now() - started;
            row.output = value;
            row.words = value.split(/\s+/).filter(Boolean).length;
            const [lo, hi] = WORD_RANGE[c.difficulty];
            row.lengthOk = row.words >= lo * (1 - LENGTH_TOLERANCE) && row.words <= hi * (1 + LENGTH_TOLERANCE);
            row.ok = true;
            row.grade = await gradeSolution(c, value);
          } catch (err) {
            row.latencyMs ||= Date.now() - started;
            row.error = err instanceof Error ? err.message : String(err);
          }
          rows.push(row);
          console.log(`  ${row.ok ? '✓' : '✗'} ideal     ${label(target)}  ${c.id}  ${(row.latencyMs / 1000).toFixed(1)}s${row.words ? `  ${row.words} words` : ''}${row.error ? `  ${row.error}` : ''}`);
        }
      }
    }
  }

  // ---------- summary ----------
  const summary: Record<string, unknown>[] = [];
  for (const target of targets.map(label)) {
    const fb = rows.filter((r) => r.feature === 'feedback' && r.target === target);
    if (fb.length) {
      const graded = fb.filter((r) => r.grade).map((r) => r.grade as FeedbackGrade);
      const caught = graded.flatMap((g) => g.caught.map((c) => (c.caught ? 1 : 0)));
      summary.push({
        feature: 'feedback',
        model: target,
        valid: pct(fb.filter((r) => r.ok).length / fb.length),
        'gaps caught': pct(avg(caught)),
        specific: f1(avg(graded.map((g) => g.specificity))),
        accurate: f1(avg(graded.map((g) => g.accuracy))),
        actionable: f1(avg(graded.map((g) => g.actionability))),
        'made things up': pct(avg(graded.map((g) => (g.invents_content ? 1 : 0)))),
        'avg time': `${f1(avg(fb.filter((r) => r.ok).map((r) => r.latencyMs / 1000)))}s`,
      });
    }
    const sol = rows.filter((r) => r.feature === 'ideal' && r.target === target);
    if (sol.length) {
      const graded = sol.filter((r) => r.grade).map((r) => r.grade as SolutionGrade);
      summary.push({
        feature: 'ideal',
        model: target,
        valid: pct(sol.filter((r) => r.ok).length / sol.length),
        'length ok': pct(avg(sol.filter((r) => r.ok).map((r) => (r.lengthOk ? 1 : 0)))),
        answers: f1(avg(graded.map((g) => g.answers_the_question))),
        specific: f1(avg(graded.map((g) => g.case_specific))),
        math: f1(avg(graded.map((g) => g.numbers_and_math))),
        structure: f1(avg(graded.map((g) => g.structure))),
        'math errors': pct(avg(graded.map((g) => (g.math_errors ? 1 : 0)))),
        'avg time': `${f1(avg(sol.filter((r) => r.ok).map((r) => r.latencyMs / 1000)))}s`,
      });
    }
  }

  console.log('\nScores are 1-5 (higher is better).');
  for (const feature of ['feedback', 'ideal']) {
    const part = summary.filter((s) => s.feature === feature).map(({ feature: _f, ...rest }) => rest);
    if (part.length) {
      console.log(`\n${feature === 'feedback' ? 'Student feedback' : 'Ideal solutions'}`);
      console.table(part);
    }
  }

  const dir = path.join(process.cwd(), 'evals', 'results');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ judgeModel, targets: targets.map(label), runs, summary, rows }, null, 2));
  console.log(`\nFull results (every output and the judge's comments): ${file}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
