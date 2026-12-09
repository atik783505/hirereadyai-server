const express = require('express');
const prisma = require('../prisma');
const { auth } = require('../middleware/auth');
const router = express.Router();

router.get('/summary', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const [cvs, matches, sessions, applications] = await Promise.all([
      prisma.cv.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, fileName: true, score: true, createdAt: true } }),
      prisma.jobMatch.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, company: true, roleTitle: true, matchScore: true, missingSkills: true, createdAt: true } }),
      prisma.interviewSession.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 20 }),
      prisma.application.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    const finished = sessions.filter((s) => s.status === 'FINISHED' && typeof s.totalScore === 'number');
    // Streak: consecutive days (ending today/yesterday) with any activity.
    const days = new Set();
    [...cvs, ...matches, ...sessions].forEach((x) => days.add(new Date(x.createdAt).toDateString()));
    let streak = 0;
    const cursor = new Date();
    if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
    while (days.has(cursor.toDateString())) { streak++; cursor.setDate(cursor.getDate() - 1); }

    const weak = {};
    sessions.forEach((s) => {
      const topics = (s.reportJson && s.reportJson.weakTopics) || [];
      topics.forEach((t) => { weak[t] = (weak[t] || 0) + 1; });
    });
    matches.forEach((m) => (m.missingSkills || []).forEach((t) => { weak[t] = (weak[t] || 0) + 1; }));
    const weakTopics = Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([topic, count]) => ({ topic, count, progress: Math.max(25, 75 - count * 12) }));

    const history = [
      ...cvs.map((c) => ({ date: c.createdAt, cvScore: c.score })),
      ...finished.map((s) => ({ date: s.createdAt, interviewScore: s.totalScore })),
    ].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(-12);

    res.json({
      cvScore: cvs[0] ? cvs[0].score : null,
      jobMatchScore: matches[0] ? matches[0].matchScore : null,
      interviewScore: finished[0] ? finished[0].totalScore : null,
      streak,
      sessionsCompleted: finished.length,
      weakTopics,
      history,
      recentCvs: cvs.slice(0, 3),
      recentMatches: matches.slice(0, 5),
      recentSessions: sessions.slice(0, 5).map((s) => ({ id: s.id, roleTitle: s.roleTitle, type: s.type, totalScore: s.totalScore, status: s.status, createdAt: s.createdAt })),
      applications: applications.slice(0, 5),
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
