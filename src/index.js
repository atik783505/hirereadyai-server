require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const origins = (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((s) => s.trim());
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || origins.includes(origin) || /\.vercel\.app$/.test(new URL(origin).hostname)) return cb(null, true);
    return cb(null, false);
  },
}));
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => res.json({
  ok: true, service: 'hirereadyai-api',
  aiProviders: {
    groq: !!process.env.GROQ_API_KEY,
    gemini: !!process.env.GEMINI_API_KEY,
    openrouter: !!process.env.OPENROUTER_API_KEY,
    grok: !!process.env.XAI_API_KEY,
    fallback: 'rule-based (works with no keys)',
  },
}));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/cv', require('./routes/cv'));
app.use('/api/job-match', require('./routes/jobMatch'));
app.use('/api/applications', require('./routes/applications'));
app.use('/api/interview', require('./routes/interview'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/admin', require('./routes/admin'));

// TEMPORARY seed endpoint (removed after first production seed).
app.post('/api/__seed', async (req, res) => {
  if (!process.env.SEED_SECRET || req.headers['x-seed-secret'] !== process.env.SEED_SECRET) {
    return res.status(404).json({ error: 'Not found' });
  }
  try {
    const prisma = require('./prisma');
    const indexSpecs = [
      ['User', [{ key: { email: 1 }, name: 'User_email_key', unique: true }]],
      ['Cv', [{ key: { userId: 1, createdAt: 1 }, name: 'Cv_userId_createdAt_idx' }]],
      ['JobMatch', [{ key: { userId: 1, createdAt: 1 }, name: 'JobMatch_userId_createdAt_idx' }]],
      ['Application', [{ key: { userId: 1, createdAt: 1 }, name: 'Application_userId_createdAt_idx' }]],
      ['InterviewSession', [{ key: { userId: 1, createdAt: 1 }, name: 'InterviewSession_userId_createdAt_idx' }]],
      ['InterviewMessage', [{ key: { sessionId: 1, createdAt: 1 }, name: 'InterviewMessage_sessionId_createdAt_idx' }]],
      ['AiUsageLog', [{ key: { userId: 1, createdAt: 1 }, name: 'AiUsageLog_userId_createdAt_idx' }, { key: { provider: 1, createdAt: 1 }, name: 'AiUsageLog_provider_createdAt_idx' }]],
      ['QuestionBank', [{ key: { category: 1, level: 1 }, name: 'QuestionBank_category_level_idx' }]],
    ];
    const indexes = [];
    for (const [collection, specs] of indexSpecs) {
      try {
        await prisma.$runCommandRaw({ createIndexes: collection, indexes: specs });
        indexes.push(collection + ':ok');
      } catch (e) { indexes.push(collection + ':skip'); }
    }
    const { runSeed } = require('./seed');
    const result = await runSeed();
    return res.json({ ok: true, indexes, ...result });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e).slice(0, 500) });
  }
});

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => res.status(500).json({ error: err.message || 'Server error' }));

if (require.main === module) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`HireReady AI API on http://localhost:${port}`));
}
module.exports = app;
