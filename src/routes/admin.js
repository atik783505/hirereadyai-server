const express = require('express');
const prisma = require('../prisma');
const { auth, requireAdmin, publicUser } = require('../middleware/auth');
const router = express.Router();
router.use(auth, requireAdmin);

router.get('/users', async (req, res) => {
  const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  res.json({ users: users.map(publicUser) });
});

router.get('/ai-usage', async (req, res) => {
  const logs = await prisma.aiUsageLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  const byProvider = {};
  logs.forEach((l) => {
    byProvider[l.provider] = byProvider[l.provider] || { provider: l.provider, calls: 0, inputTokens: 0, outputTokens: 0, costEstimate: 0 };
    const b = byProvider[l.provider];
    b.calls++; b.inputTokens += l.inputTokens; b.outputTokens += l.outputTokens; b.costEstimate += l.costEstimate;
  });
  res.json({
    totalCalls: logs.length,
    totalCostEstimate: logs.reduce((s, l) => s + l.costEstimate, 0),
    byProvider: Object.values(byProvider),
    recent: logs.slice(0, 20),
    providersConfigured: {
      groq: !!process.env.GROQ_API_KEY,
      gemini: !!process.env.GEMINI_API_KEY,
      openrouter: !!process.env.OPENROUTER_API_KEY,
      grok: !!process.env.XAI_API_KEY,
    },
  });
});

router.get('/questions', async (req, res) => {
  const questions = await prisma.questionBank.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  res.json({ questions });
});

router.post('/questions', async (req, res) => {
  try {
    const { category, level, language, question, expectedPoints } = req.body || {};
    if (!category || !question) return res.status(400).json({ error: 'Category and question required' });
    const q = await prisma.questionBank.create({
      data: {
        category, level: level || 'Junior', language: language || 'English', question,
        expectedPoints: Array.isArray(expectedPoints) ? expectedPoints : String(expectedPoints || '').split(',').map((s) => s.trim()).filter(Boolean),
      },
    });
    res.status(201).json({ question: q });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.patch('/questions/:id', async (req, res) => {
  try {
    const { category, level, language, question, expectedPoints, isActive } = req.body || {};
    const q = await prisma.questionBank.update({
      where: { id: req.params.id },
      data: {
        ...(category ? { category } : {}), ...(level ? { level } : {}),
        ...(language ? { language } : {}), ...(question ? { question } : {}),
        ...(expectedPoints !== undefined ? { expectedPoints: Array.isArray(expectedPoints) ? expectedPoints : String(expectedPoints).split(',').map((s) => s.trim()).filter(Boolean) } : {}),
        ...(isActive !== undefined ? { isActive: !!isActive } : {}),
      },
    });
    res.json({ question: q });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/questions/:id', async (req, res) => {
  await prisma.questionBank.delete({ where: { id: req.params.id } }).catch(() => null);
  res.json({ ok: true });
});

module.exports = router;
