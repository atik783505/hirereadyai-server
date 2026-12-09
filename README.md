# HireReady AI — CV Review, Job Match & Mock Interview Coach

AI job-preparation platform for Bangladeshi job seekers. Upload a CV, paste a job
description to get a match score, missing skills and a 14-day study plan, then
practise a mock interview in Bangla, Banglish or English with feedback and a
rubric score after every answer.

> No tool can guarantee a job. HireReady helps you prepare honestly and explain
> your projects with confidence.

## Live

- App: https://hirereadyai-client.vercel.app
- API: https://hirereadyai-server.vercel.app (health: `/api/health`)

## Repos

- Frontend: https://github.com/atik783505/hirereadyai-client (`client/`, Next.js, port 3000)
- Backend: https://github.com/atik783505/hirereadyai-server (`server/`, Express + Prisma + MongoDB, port 5000)

## Features

- Auth with roles (USER/ADMIN), profile with target role, level and language.
- CV upload (PDF up to 5 MB) or paste text; structured AI analysis with schema
  validation and repair retry; ATS keyword check; rewrite suggestions; history.
- Job match: match score, matched/missing skills, learn-first list, 14-day study
  plan, cover letter draft (English + Banglish).
- Mock interview chatbot: one question at a time, streaming replies (SSE),
  per-answer feedback + score, question bank (JS/React/Next/Node/Mongo/Prisma/Git/HR,
  Bangla + English), final report card with weak topics.
- Dashboard: CV/job-match/interview scores, progress chart, CV gauge, weak
  topics, recommended jobs, practice streak.
- Applications tracker with status flow.
- Admin: users, question bank CRUD, AI usage and cost analytics.

## AI routing — so the free limit does not end quickly

Grok (xAI) and Groq are different companies. Grok has no free tier, so it is
optional premium only.

1. **Groq (free)** — primary for interview chat.
2. **Gemini Flash-Lite (free)** — primary for CV/job-match analysis.
3. **OpenRouter `:free`** — automatic backup on 429/error.
4. **Grok / xAI (paid, optional)** — only if `XAI_API_KEY` is set.
5. **Rule-based fallback** — keyword/section scoring and question-bank interviewer,
   so the full demo works with **zero API keys**.

Cost controls: short context (last messages only), output token limits,
per-user daily limits, token/cost logging, keys only on the server.

## Run locally

Backend:

```bash
cd server
cp .env.example .env   # fill DATABASE_URL (MongoDB Atlas) and JWT_SECRET
npm install
npx prisma generate
npx prisma db push
npm run seed
npm run dev            # http://localhost:5000
```

Frontend:

```bash
cd client
cp .env.example .env.local
npm install
npm run dev            # http://localhost:3000
```

Demo logins (change before real use):

- User: `user@demo.com` / `User123!`
- Admin: `admin@demo.com` / `Admin123!`

## Environment variables (names only)

Server: `DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGIN`, `GROQ_API_KEY`,
`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `XAI_API_KEY`, model overrides and
`AI_CHAT_PROVIDER` / `AI_ANALYSIS_PROVIDER`.

Client: `NEXT_PUBLIC_API_URL`.

Never commit a real `.env` or API key. Only `.env.example` with empty values.

## Deploy

Frontend on Vercel (root = client repo). Backend is Vercel-serverless-ready
(`api/index.js` + `vercel.json`, `postinstall: prisma generate`) or can run on
Render as a normal Express server. Set env vars in the host dashboard, then run
the seed once against the production database.
