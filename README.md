# CaseBuddy

Daily case-interview practice for MBA students. One case is active each day; students submit
solutions, upvote each other, get AI feedback on their answer, and get "similar case" suggestions.

**Stack:** Next.js 14 (Pages Router) · Firebase Auth (Google) + Firestore · OpenAI (GPT-6 Luna + embeddings) · Pinecone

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

Secrets (`OPENAI_API_KEY`, `PINECONE_API_KEY`, Firebase Admin key) are server-only.
Only `NEXT_PUBLIC_FIREBASE_*` values reach the browser, and those are public by design.

Admins are listed in **two places that must stay in sync**: `src/lib/adminConfig.ts` and `firestore.rules`.

### Firestore collections

- `users/{uid}` — profile; owner read/write (can't set `isAdmin`)
- `questions` — cases; any signed-in user reads, admins write
- `answers` — user and AI answers; users create their own, anyone signed in can toggle their own upvote
- `aiFeedback` — written by the server only; owner reads
- `dailyLimits/{uid}_{YYYY-MM-DD}` — written by the server only; owner reads

## AI model

AI feedback and ideal solutions use OpenAI's `gpt-6-luna` through the Responses API
(`src/lib/server/ai.ts`); feedback is returned as strict JSON (Structured Outputs). Set `OPENAI_MODEL`
to switch models, and optionally `OPENAI_FALLBACK_MODELS`, without changing code.
