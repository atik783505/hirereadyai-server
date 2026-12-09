const express = require('express');
const prisma = require('../prisma');
const { auth } = require('../middleware/auth');
const router = express.Router();
const STATUSES = ['APPLIED', 'INTERVIEW', 'REJECTED', 'OFFER'];

router.get('/', auth, async (req, res) => {
  const applications = await prisma.application.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' },
    include: { jobMatch: { select: { id: true, matchScore: true } } },
  });
  res.json({ applications });
});

router.post('/', auth, async (req, res) => {
  try {
    const { company, roleTitle, status, notes, jobMatchId, appliedDate } = req.body || {};
    if (!company || !roleTitle) return res.status(400).json({ error: 'Company and role required' });
    const application = await prisma.application.create({
      data: {
        userId: req.user.id, company, roleTitle,
        status: STATUSES.includes(status) ? status : 'APPLIED',
        notes: notes || null, jobMatchId: jobMatchId || null,
        appliedDate: appliedDate ? new Date(appliedDate) : new Date(),
      },
    });
    res.status(201).json({ application });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.patch('/:id/status', auth, async (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const app = await prisma.application.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!app) return res.status(404).json({ error: 'Application not found' });
  const application = await prisma.application.update({ where: { id: app.id }, data: { status } });
  res.json({ application });
});

router.delete('/:id', auth, async (req, res) => {
  const app = await prisma.application.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!app) return res.status(404).json({ error: 'Application not found' });
  await prisma.application.delete({ where: { id: app.id } });
  res.json({ ok: true });
});

module.exports = router;
