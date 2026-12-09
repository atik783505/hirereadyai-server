const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../prisma');
const { sign, auth, publicUser } = require('../middleware/auth');
const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, targetRole, level, language } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password required' });
    if (String(password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const exists = await prisma.user.findUnique({ where: { email: String(email).toLowerCase() } });
    if (exists) return res.status(409).json({ error: 'Email already registered' });
    const user = await prisma.user.create({
      data: {
        name, email: String(email).toLowerCase(),
        passwordHash: await bcrypt.hash(String(password), 10),
        role: 'USER', targetRole: targetRole || null, level: level || 'Junior', language: language || 'Banglish',
      },
    });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const user = await prisma.user.findUnique({ where: { email: String(email || '').toLowerCase() } });
    if (!user || !(await bcrypt.compare(String(password || ''), user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

router.patch('/me', auth, async (req, res) => {
  try {
    const { name, targetRole, level, language } = req.body || {};
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(name ? { name } : {}),
        ...(targetRole !== undefined ? { targetRole } : {}),
        ...(level ? { level } : {}),
        ...(language ? { language } : {}),
      },
    });
    res.json({ user: publicUser(user) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
