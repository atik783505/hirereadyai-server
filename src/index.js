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

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => res.status(500).json({ error: err.message || 'Server error' }));

if (require.main === module) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`HireReady AI API on http://localhost:${port}`));
}
module.exports = app;
