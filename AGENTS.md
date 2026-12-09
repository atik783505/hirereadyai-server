# HireReady AI — Agent Guide

AI CV review, job match and mock interview coach for Bangladeshi job seekers.
Blue theme: royal blue #2563EB + white, left sidebar dashboard.

## Structure
- `client/` — Next.js App Router + Tailwind (port 3000). Pages: landing, login,
  register, dashboard, cv, job-match, interview (+ chat session), applications,
  settings, admin. `lib/api.js` (API base + token), `lib/auth.js` (auth context),
  `components/Shell.js` (sidebar layout, ScoreBar, Empty).
- `server/` — Express + Prisma + MongoDB (port 5000). Routes: auth, cv,
  jobMatch, applications, interview, dashboard, admin. `src/utils/ai.js` =
  multi-provider AI layer, `src/utils/fallback.js` = rule-based engines.
- GitHub: client repo = `client/` contents at root; server repo = `server/`
  contents at root. Keep both READMEs in sync with this file.

## Rules (DO NOT break)
- Roles USER/ADMIN. Register always creates USER. Admin routes require ADMIN (403).
- CVs are private: every CV/job-match/application/session query is scoped by userId.
- AI must never invent experience for the user. No job guarantee anywhere in UI.
- Structured AI output (CV/job match) must be JSON-schema validated with one
  repair retry, then rule-based fallback. Demo must work with zero API keys.
- Provider order: Groq (chat) / Gemini (analysis) -> OpenRouter :free -> Grok
  (optional paid) -> rule-based. Automatic fallback on 429/error. Log usage.
- Interview: one question at a time, feedback + rubric score per answer,
  reply in the session language (Bangla/Banglish/English).
- MongoDB ObjectId relations (`@db.ObjectId`), indexes on userId+createdAt.
- Per-user daily AI limits stay on. Output tokens stay capped.

## Secrets
Never commit `.env`. Only `.env.example` with empty values. API keys
(GROQ/GEMINI/OPENROUTER/XAI), DATABASE_URL and JWT_SECRET live only in server
env vars. Never put a key in frontend code.

## Run
Server: `npm install && npx prisma generate && npx prisma db push && npm run seed && npm run dev`
Client: `npm install && npm run dev`
Demo: user@demo.com/User123! · admin@demo.com/Admin123! (change before real use)

## Changelog
- v1.0 — 9 Dec 2026: first build. Auth, CV analysis, job match, mock interview
  (SSE streaming + fallback), dashboard, applications, admin, seed data.
- v1.1 — 9 Dec 2026: deployed live on Vercel (client + server), seeded demo data,
  DATABASE_URL without db name defaults to /hirereadyai, AI model defaults updated
  (Groq openai/gpt-oss-120b, Gemini gemini-3.5-flash-lite).
