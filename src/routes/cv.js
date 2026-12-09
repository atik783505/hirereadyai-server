const express = require('express');
const multer = require('multer');
const prisma = require('../prisma');
const { auth } = require('../middleware/auth');
const { callAIJson, checkDailyLimit } = require('../utils/ai');
const { analyseCvFallback } = require('../utils/fallback');
const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

async function extractPdfText(buffer) {
  // Lazy require so a missing/broken parser never crashes the whole API.
  const pdfParse = require('pdf-parse');
  const data = await pdfParse(buffer);
  return data.text || '';
}

async function analyse(text, user) {
  const fallback = analyseCvFallback(text, user.targetRole);
  if (!(await checkDailyLimit(user.id, 'analysis'))) return fallback;
  const ai = await callAIJson({
    feature: 'analysis',
    userId: user.id,
    system: `You are a CV coach for Bangladeshi job seekers. Target role: ${user.targetRole || 'developer'}. Never invent experience. Schema: {"score":number 0-100,"summary":string,"strengths":[string],"weaknesses":[string],"missingSections":[string],"skills":[string],"atsKeywords":[string],"rewriteSuggestions":[{"weak":string,"strong":string}]}`,
    user: `Analyse this CV:\n\n${text.slice(0, 9000)}`,
    validate: (d) => typeof d.score === 'number' && Array.isArray(d.strengths),
  });
  if (!ai) return fallback;
  return { ...fallback, ...ai.data, score: Math.max(0, Math.min(100, Math.round(ai.data.score))), provider: ai.provider };
}

// POST /api/cv/upload  (multipart PDF file OR JSON {text, fileName})
router.post('/upload', auth, upload.single('file'), async (req, res) => {
  try {
    let text = (req.body && req.body.text) || '';
    let fileName = (req.body && req.body.fileName) || 'Pasted CV';
    if (req.file) {
      fileName = req.file.originalname;
      if (!/pdf$/i.test(fileName) && req.file.mimetype !== 'application/pdf') {
        return res.status(400).json({ error: 'Only PDF files are supported. Or paste your CV text.' });
      }
      try { text = await extractPdfText(req.file.buffer); }
      catch (e) { return res.status(400).json({ error: 'Could not read this PDF. Please paste your CV text instead.' }); }
    }
    text = String(text || '').trim();
    if (text.length < 80) return res.status(400).json({ error: 'CV text is too short. Upload a PDF or paste full CV text.' });
    const analysis = await analyse(text, req.user);
    const cv = await prisma.cv.create({
      data: {
        userId: req.user.id, fileName, extractedText: text.slice(0, 20000),
        score: analysis.score, analysisJson: analysis, provider: analysis.provider || 'rule-based',
      },
    });
    res.status(201).json({ cv: { ...cv, extractedText: undefined }, analysis });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/', auth, async (req, res) => {
  const cvs = await prisma.cv.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' },
    select: { id: true, fileName: true, score: true, provider: true, createdAt: true, analysisJson: true },
  });
  res.json({ cvs });
});

router.get('/:id', auth, async (req, res) => {
  const cv = await prisma.cv.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!cv) return res.status(404).json({ error: 'CV not found' });
  res.json({ cv });
});

router.delete('/:id', auth, async (req, res) => {
  const cv = await prisma.cv.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!cv) return res.status(404).json({ error: 'CV not found' });
  await prisma.cv.delete({ where: { id: cv.id } });
  res.json({ ok: true });
});

module.exports = router;
