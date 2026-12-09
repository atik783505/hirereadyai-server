const express = require('express');
const prisma = require('../prisma');
const { auth } = require('../middleware/auth');
const { callAIJson, checkDailyLimit } = require('../utils/ai');
const { jobMatchFallback, coverLetterFallback } = require('../utils/fallback');
const router = express.Router();

router.post('/', auth, async (req, res) => {
  try {
    const { cvId, cvText, jobDescription, company, roleTitle } = req.body || {};
    if (!jobDescription || String(jobDescription).trim().length < 40) {
      return res.status(400).json({ error: 'Paste the full job description' });
    }
    let text = cvText || '';
    let cv = null;
    if (cvId) {
      cv = await prisma.cv.findFirst({ where: { id: cvId, userId: req.user.id } });
      if (cv) text = cv.extractedText;
    }
    if (!text) {
      cv = await prisma.cv.findFirst({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } });
      if (cv) text = cv.extractedText;
    }
    if (!text) return res.status(400).json({ error: 'Upload or paste your CV first (My CV page)' });

    let result = jobMatchFallback(text, jobDescription, roleTitle);
    if (await checkDailyLimit(req.user.id, 'job-match')) {
      const ai = await callAIJson({
        feature: 'job-match', userId: req.user.id,
        system: 'You match a CV to a job description for a Bangladeshi job seeker. Never invent experience. Schema: {"matchScore":number 0-100,"matchedSkills":[string],"missingSkills":[string],"learnFirst":[string],"studyPlan":[{"day":string,"topic":string,"task":string}],"summary":string}',
        user: `Role: ${roleTitle || ''} Company: ${company || ''}\n\nJOB DESCRIPTION:\n${String(jobDescription).slice(0, 6000)}\n\nCV:\n${text.slice(0, 6000)}`,
        validate: (d) => typeof d.matchScore === 'number' && Array.isArray(d.missingSkills),
      });
      if (ai) result = { ...result, ...ai.data, matchScore: Math.max(0, Math.min(100, Math.round(ai.data.matchScore))), provider: ai.provider };
    }
    const coverLetter = coverLetterFallback(req.user, company, roleTitle, result.matchedSkills);
    const match = await prisma.jobMatch.create({
      data: {
        userId: req.user.id, cvId: cv ? cv.id : null,
        company: company || null, roleTitle: roleTitle || null,
        jobDescription: String(jobDescription).slice(0, 10000),
        matchScore: result.matchScore,
        matchedSkills: result.matchedSkills || [], missingSkills: result.missingSkills || [],
        studyPlanJson: { learnFirst: result.learnFirst || [], studyPlan: result.studyPlan || [], summary: result.summary || '' },
        coverLetter, provider: result.provider || 'rule-based',
      },
    });
    res.status(201).json({ match, result, coverLetter });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/', auth, async (req, res) => {
  const matches = await prisma.jobMatch.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' },
    select: { id: true, company: true, roleTitle: true, matchScore: true, matchedSkills: true, missingSkills: true, studyPlanJson: true, coverLetter: true, provider: true, createdAt: true },
  });
  res.json({ matches });
});

router.post('/:id/cover-letter', auth, async (req, res) => {
  const match = await prisma.jobMatch.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!match) return res.status(404).json({ error: 'Job match not found' });
  const coverLetter = coverLetterFallback(req.user, match.company, match.roleTitle, match.matchedSkills);
  await prisma.jobMatch.update({ where: { id: match.id }, data: { coverLetter } });
  res.json({ coverLetter });
});

module.exports = router;
