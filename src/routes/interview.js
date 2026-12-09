const express = require('express');
const prisma = require('../prisma');
const { auth } = require('../middleware/auth');
const { callAI, callAIJson, checkDailyLimit } = require('../utils/ai');
const { BUILTIN_QUESTIONS, scoreAnswerFallback } = require('../utils/fallback');
const router = express.Router();

async function pickQuestions(type, language, count) {
  let where = { isActive: true };
  if (type === 'HR') where.category = 'HR';
  let bank = await prisma.questionBank.findMany({ where }).catch(() => []);
  if (type === 'Technical') bank = bank.filter((q) => q.category !== 'HR');
  if (!bank.length) {
    bank = BUILTIN_QUESTIONS.filter((q) => type === 'Mixed' || (type === 'HR' ? q.category === 'HR' : q.category !== 'HR'));
  }
  // Prefer matching language, then shuffle lightly (deterministic-ish rotation).
  const sorted = [...bank].sort((a, b) => {
    const am = a.language === language ? 0 : 1;
    const bm = b.language === language ? 0 : 1;
    return am - bm;
  });
  const out = [];
  for (let i = 0; i < Math.min(count, sorted.length); i++) out.push(sorted[(i * 2) % sorted.length]);
  return [...new Map(out.map((q) => [q.question, q])).values()];
}

function greeting(session, language) {
  if (/bangla/i.test(language)) return `Assalamu Alaikum! Ami tomar AI interviewer. Ajke ${session.roleTitle} (${session.level}) role-er jonno mock interview hobe. Ekta kore prosno korbo, tumi answer dao, ami feedback ar score dibo. Ready?`;
  return `Hello! I am your AI interviewer. Today we will practise for the ${session.roleTitle} (${session.level}) role. I will ask one question at a time and score each answer. Ready?`;
}

router.post('/start', auth, async (req, res) => {
  try {
    const { roleTitle, level, language, type } = req.body || {};
    const session = await prisma.interviewSession.create({
      data: {
        userId: req.user.id,
        roleTitle: roleTitle || req.user.targetRole || 'Junior Web Developer',
        level: level || 'Junior', language: language || req.user.language || 'Banglish',
        type: type || 'Mixed',
      },
    });
    const questions = await pickQuestions(session.type, session.language, 6);
    const first = questions[0] || BUILTIN_QUESTIONS[9];
    await prisma.interviewMessage.create({
      data: { sessionId: session.id, sender: 'AI', content: `${greeting(session, session.language)}\n\n${first.question}`, topic: first.category },
    });
    // Remember planned questions in reportJson until finish.
    await prisma.interviewSession.update({
      where: { id: session.id },
      data: { reportJson: { plannedQuestions: questions.map((q) => ({ question: q.question, category: q.category, expectedPoints: q.expectedPoints || [] })) } },
    });
    const full = await prisma.interviewSession.findUnique({ where: { id: session.id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    res.status(201).json({ session: full });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

async function answerLogic(req, session, answer) {
  const messages = await prisma.interviewMessage.findMany({ where: { sessionId: session.id }, orderBy: { createdAt: 'asc' } });
  const planned = (session.reportJson && session.reportJson.plannedQuestions) || [];
  const answeredCount = messages.filter((m) => m.sender === 'USER').length;
  const currentQ = planned[Math.min(answeredCount, Math.max(planned.length - 1, 0))] || { category: 'General', expectedPoints: [] };
  const nextQ = planned[answeredCount + 1] || null;

  let score; let feedback; let provider = 'rule-based';
  const aiAllowed = await checkDailyLimit(req.user.id, 'interview');
  if (aiAllowed) {
    const ai = await callAIJson({
      feature: 'interview', userId: req.user.id,
      system: `You are a friendly mock interviewer for a ${session.level} ${session.roleTitle} role. Reply language: ${session.language}. Score the answer with a rubric: clarity, correctness, confidence, example given. Short specific feedback, hint before full answer. Schema: {"score":number 0-100,"feedback":string,"followUp":string}`,
      user: `Question: ${currentQ.question || ''}\nExpected points: ${(currentQ.expectedPoints || []).join(', ')}\nCandidate answer: ${answer}`,
      validate: (d) => typeof d.score === 'number' && typeof d.feedback === 'string',
    });
    if (ai) { score = Math.max(0, Math.min(100, Math.round(ai.data.score))); feedback = ai.data.feedback + (ai.data.followUp ? `\n${ai.data.followUp}` : ''); provider = ai.provider; }
  }
  if (score === undefined) {
    const fb = scoreAnswerFallback(answer, currentQ.expectedPoints, session.language);
    score = fb.score; feedback = fb.feedback;
  }

  await prisma.interviewMessage.create({
    data: { sessionId: session.id, sender: 'USER', content: answer, score, feedback, topic: currentQ.category },
  });
  const replyText = nextQ
    ? `${feedback}\n\nNext question: ${nextQ.question}`
    : `${feedback}\n\nThat was the last planned question. Press Finish to see your report card, or keep answering and I will ask a follow-up.`;
  const aiMsg = await prisma.interviewMessage.create({
    data: { sessionId: session.id, sender: 'AI', content: replyText, topic: nextQ ? nextQ.category : currentQ.category },
  });
  return { score, feedback, reply: replyText, message: aiMsg, provider, hasNext: !!nextQ };
}

// POST /api/interview/:sessionId/answer  {answer}  (SSE when ?stream=1)
router.post('/:sessionId/answer', auth, async (req, res) => {
  try {
    const session = await prisma.interviewSession.findFirst({ where: { id: req.params.sessionId, userId: req.user.id } });
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.status === 'FINISHED') return res.status(400).json({ error: 'Session already finished' });
    const answer = String((req.body && req.body.answer) || '').trim();
    if (!answer) return res.status(400).json({ error: 'Answer required' });
    const out = await answerLogic(req, session, answer);
    if (req.query.stream === '1' || String(req.headers.accept || '').includes('text/event-stream')) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      const chunks = out.reply.match(/.{1,40}(\s|$)/g) || [out.reply];
      for (const c of chunks) res.write(`data: ${JSON.stringify({ chunk: c })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, score: out.score, feedback: out.feedback, provider: out.provider, hasNext: out.hasNext })}\n\n`);
      return res.end();
    }
    res.json(out);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/:sessionId/finish', auth, async (req, res) => {
  try {
    const session = await prisma.interviewSession.findFirst({
      where: { id: req.params.sessionId, userId: req.user.id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!session) return res.status(404).json({ error: 'Session not found' });
    const answers = session.messages.filter((m) => m.sender === 'USER' && typeof m.score === 'number');
    const totalScore = answers.length ? Math.round(answers.reduce((s, m) => s + m.score, 0) / answers.length) : 0;
    const sorted = [...answers].sort((a, b) => b.score - a.score);
    const weakTopics = [...new Set(answers.filter((m) => m.score < 65).map((m) => m.topic).filter(Boolean))];
    const report = {
      totalScore,
      answered: answers.length,
      bestAnswer: sorted[0] ? { content: sorted[0].content, score: sorted[0].score, topic: sorted[0].topic } : null,
      weakestAnswer: sorted.length ? { content: sorted[sorted.length - 1].content, score: sorted[sorted.length - 1].score, topic: sorted[sorted.length - 1].topic } : null,
      weakTopics,
      topicsToRevise: weakTopics.length ? weakTopics : ['Keep practising with harder questions'],
      nextPractice: weakTopics.length
        ? `Revise ${weakTopics.join(', ')} and do another ${session.type} mock interview tomorrow.`
        : 'Try a Mid-level mock interview next, and practise explaining projects with numbers.',
    };
    const updated = await prisma.interviewSession.update({
      where: { id: session.id },
      data: { status: 'FINISHED', totalScore, reportJson: report, endedAt: new Date() },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    res.json({ session: updated, report });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/', auth, async (req, res) => {
  const sessions = await prisma.interviewSession.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' },
    select: { id: true, roleTitle: true, level: true, language: true, type: true, totalScore: true, status: true, createdAt: true, endedAt: true },
  });
  res.json({ sessions });
});

router.get('/:sessionId', auth, async (req, res) => {
  const session = await prisma.interviewSession.findFirst({
    where: { id: req.params.sessionId, userId: req.user.id },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!session) return res.status(404).json({ error: 'Session not found' });
  res.json({ session });
});

module.exports = router;
