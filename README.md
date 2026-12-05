# CaseBuddy

Daily case-interview practice for MBA students. One case is active each day; students submit
solutions, upvote each other, get AI feedback on their answer, and get "similar case" suggestions.

**Stack:** Next.js 14 (Pages Router) · Firebase Auth (Google) + Firestore · Gemini → OpenAI GPT-6 Luna fallback · OpenAI embeddings · Pinecone

**Live:** https://casebuddy-kappa.vercel.app/

## Demo

https://github.com/user-attachments/assets/07fcf7e2-4ab7-4b69-8a05-aa884e3228f4

<details>
<summary><b>Phone version (vertical)</b></summary>

https://github.com/user-attachments/assets/350894e9-31a4-4472-8f10-d59a8d145753

</details>

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in every value (see comments in the file).
3. Deploy the Firestore security rules (required — the browser talks to Firestore directly):
   ```bash
   firebase deploy --only firestore:rules --project <your-project-id>
   ```
4. `npm run dev` and open http://localhost:3000

## Architecture & security model

| Concern | Where it runs |
|---|---|
| Sign-in | Firebase Auth (Google popup) in the browser |
| Reading cases/answers, posting answers, upvoting | Browser → Firestore, **guarded by `firestore.rules`** |
| Creating/activating cases | Browser → Firestore, admin-only via rules |
| AI feedback on an answer (`/api/ai/feedback`) | Server; verifies the Firebase ID token, checks answer ownership, enforces the daily limit in a transaction |
| AI expert analysis (`/api/ai/case-analysis`) | Server; admin only |
| Similar cases / indexing / health (`/api/similar-cases`, `/api/index-case`, `/api/vectordb-health`) | Server; signed-in users / admin / admin |

Secrets (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `PINECONE_API_KEY`, Firebase Admin key) are server-only.
Only `NEXT_PUBLIC_FIREBASE_*` values reach the browser, and those are public by design.

Admins are listed in **two places that must stay in sync**: `src/lib/adminConfig.ts` and `firestore.rules`.

### Firestore collections

- `users/{uid}` — profile; owner read/write (can't set `isAdmin`)
- `questions` — cases; any signed-in user reads, admins write
- `answers` — user and AI answers; users create their own, anyone signed in can toggle their own upvote
- `aiFeedback` — written by the server only; owner reads
- `dailyLimits/{uid}_{YYYY-MM-DD}` — written by the server only; owner reads

## AI model

AI feedback and ideal solutions (`src/lib/server/ai.ts`) try Google Gemini first: each model in
`GEMINI_MODELS` once (default `gemini-3.5-flash-lite`). If they all
fail, the request falls back to OpenAI's `gpt-6-luna` (Responses API). Gemini's attempts are capped so
OpenAI always keeps enough of the route's 60 s to answer. Feedback is strict JSON on both providers.
A provider whose API key is unset is skipped. Set `OPENAI_MODEL` / `OPENAI_FALLBACK_MODELS` to change
the OpenAI side, all without code changes.

## AI observability (admin → "AI & usage" tab)

Every AI request (feedback, ideal solutions, and the embeddings behind similar cases / indexing) writes one
record to the `aiUsage` Firestore collection (`src/lib/server/usage.ts`): feature, user and role (student or
admin), every model attempt with its tokens, latency and error, and whether a backup model had to answer.
The collection is server-only; Firestore rules keep clients out.

The admin tab (`/api/admin/metrics`) shows spend, tokens, requests per day split by students and admins,
failure and backup-model rates, response times, a per-model and per-feature breakdown, top users, recent
failures, platform activity (active users, sign-ups, answers, daily-limit hits) and students' 👍/👎 ratings
of AI feedback, split by the model that wrote it.

**Spend** is calculated from the price table at the bottom of the tab (stored in `settings/aiPricing`).
Fill it in from the Google AI and OpenAI pricing pages; changing a price re-prices all logged usage.
Models without a price are flagged and left out. Free-tier Gemini usage counts as $0, with the list price shown.

## Evals

`npm run eval` runs the fixed test set in `evals/cases.ts` through each model using the production prompts
and code (pinned to one model, no fallback, not logged to `aiUsage`). It checks the output is complete and the
right length, then a judge model (`EVAL_JUDGE_MODEL`, default `gpt-6-luna`) scores quality and checks whether
feedback caught the known gaps in each student answer. Results are printed and saved to `evals/results/`.

    npm run eval -- --models openai:gpt-6-luna,gemini:gemini-3.5-flash-lite
    npm run eval -- --only feedback        # or --only ideal
    npm run eval -- --runs 3               # repeat to see variance

Run it before changing a model or prompt. When the AI gets something wrong in production, add that case to
`evals/cases.ts`. The judge is itself a model and may favour its own family, so treat scores as a guide.
