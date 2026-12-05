# CaseBuddy

**Daily case-interview practice for anyone preparing for product or consulting interviews, with an AI reviewer that tells you what you missed.**

One new product or consulting case every day. Write your answer, get instant structured feedback, then compare it with an ideal answer and with how your peers solved it.

**[Try today's case →](https://casebuddy-kappa.vercel.app/)**

https://github.com/user-attachments/assets/edfdb04d-8640-4878-aecf-53cd2b44653b

<details>
<summary><b>Watch the phone version</b></summary>

https://github.com/user-attachments/assets/3751ca5d-e840-442d-8bc9-9a1070741f6a

</details>

---

## The problem

Case interviews decide PM and consulting offers, and the only way to get good at them is repetition with feedback. Whether you are a student heading into placements or a professional switching into PM or consulting, you run into the same three problems:

| Pain point | What it looks like in practice |
|---|---|
| **No feedback when practising alone** | You solve a case, feel fine about it, and never learn what a strong candidate would have covered. |
| **Practice partners are scarce** | Peer mock interviews depend on someone else's calendar, and the feedback is uneven. |
| **Prep is sporadic** | Most people cram before interviews instead of building the skill a little every day. Case books are static and quickly run out. |

## The solution

CaseBuddy turns case prep into a daily habit with a fast feedback loop:

```
 New case every day  →  Write your answer  →  Instant AI review  →  Compare with the ideal answer & peers  →  Come back tomorrow
```

| | Feature | Pain point it solves |
|---|---|---|
| 📅 | **One case a day**: product and consulting cases tagged by type and difficulty | Turns cramming into a habit. Everyone solves the same case, so there is a shared discussion. |
| 🤖 | **AI review in seconds**: strengths, areas to improve, missing considerations and frameworks to try | Feedback without needing a partner. It names exactly what you missed. |
| 🎯 | **Ideal answer**: a step-by-step model answer from clarifying questions to recommendation | Shows what "good" looks like, so you can calibrate. |
| 👥 | **Peer answers with upvotes** | Learn from other approaches, not just one model answer. |
| 🔍 | **Case library**: every past case is searchable and filterable, with "similar case" suggestions | Lets you drill weak areas. Missing a day doesn't mean missing the case. |
| 📈 | **Progress tracking**: streaks, cases solved and coverage by case type and difficulty | Shows gaps in your preparation and gives a reason to come back. |

## A walk through the product

| Today's case | AI review | Ideal answer |
|:---:|:---:|:---:|
| <img src="docs/images/1-home-today.png" width="260" alt="Home page with today's case"> | <img src="docs/images/2-ai-review.png" width="260" alt="AI review of an answer"> | <img src="docs/images/3-ideal-answer.png" width="260" alt="Ideal answer"> |
| **Case library** | **My progress** | |
| <img src="docs/images/4-past-cases.png" width="260" alt="Searchable library of past cases"> | <img src="docs/images/5-my-progress.png" width="260" alt="Progress page with streaks and coverage"> | |

## Product decisions

- **One case a day, not an endless feed.** A single shared case builds a daily habit and gives everyone the same reference point, which makes peer answers worth reading.
- **Structured feedback rather than a score.** The review is split into strengths, improvements, missing considerations and frameworks, because "7/10" doesn't tell anyone what to do next.
- **Answer first, then reveal.** The ideal answer and peer answers come after you submit, so you think for yourself before seeing a solution.
- **A daily AI review limit.** This keeps running costs predictable while the product stays free to use.
- **Reliability over a single vendor.** AI requests try Google Gemini first and fall back to OpenAI automatically, so feedback still arrives when one provider fails.
- **Measured AI quality.** Users rate each review 👍/👎. An evaluation suite tests every model and prompt change against known candidate mistakes before it ships.

## How success is measured

An admin dashboard built into the app tracks:

- **Engagement:** active users, sign-ups, answers submitted and daily-limit hits
- **AI quality:** users' 👍/👎 ratings of feedback, split by the model that wrote it
- **Reliability:** failure and fallback rates, and response times
- **Cost:** AI spend per day, per feature and per model

## Under the hood

| Layer | Choice |
|---|---|
| App | Next.js 14 (React, TypeScript), deployed on Vercel |
| Auth & data | Firebase Auth (Google sign-in) and Firestore, protected by security rules |
| AI feedback & ideal answers | Google Gemini with an OpenAI fallback; strict JSON output |
| Similar cases | OpenAI embeddings and the Pinecone vector database |
| Quality | An offline eval suite with an LLM judge, and in-app feedback ratings |

API keys stay on the server, and every AI endpoint verifies the user's identity and enforces limits. Setup, architecture and operations notes are in the **[development guide](docs/DEVELOPMENT.md)**.

---

Built by [@ivsntejesh](https://github.com/ivsntejesh) · [casebuddy-kappa.vercel.app](https://casebuddy-kappa.vercel.app/)
