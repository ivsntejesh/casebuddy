# CaseBuddy

Daily case-interview practice for MBA students. One case is active each day; students submit
solutions, upvote each other, get AI feedback on their answer, and get "similar case" suggestions.

**Stack:** Next.js 14 (Pages Router) · Firebase Auth (Google) + Firestore · Gemini → OpenAI GPT-6 Luna fallback · OpenAI embeddings · Pinecone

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
`GEMINI_MODELS` once (default `gemini-3.5-flash-lite,gemini-3.8-flash`). If they all
fail, the request falls back to OpenAI's `gpt-6-luna` (Responses API). Gemini's attempts are capped so
OpenAI always keeps enough of the route's 60 s to answer. Feedback is strict JSON on both providers.
A provider whose API key is unset is skipped. Set `OPENAI_MODEL` / `OPENAI_FALLBACK_MODELS` to change
the OpenAI side, all without code changes.
