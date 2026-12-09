require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('./prisma');
const { BUILTIN_QUESTIONS, analyseCvFallback, jobMatchFallback, coverLetterFallback } = require('./utils/fallback');

const EXTRA_QUESTIONS = [
  { category: 'JavaScript', level: 'Junior', language: 'English', question: 'What is a closure in JavaScript? Give an example.', expectedPoints: ['closure', 'scope', 'function', 'variable'] },
  { category: 'JavaScript', level: 'Mid', language: 'English', question: 'Explain the event loop and how promises are scheduled.', expectedPoints: ['event loop', 'call stack', 'microtask', 'promise'] },
  { category: 'React', level: 'Mid', language: 'English', question: 'How do you optimise a slow React page?', expectedPoints: ['memo', 'lazy', 'bundle', 're-render'] },
  { category: 'Next.js', level: 'Junior', language: 'Banglish', question: 'Next.js-e page routing kivabe kaj kore?', expectedPoints: ['app router', 'folder', 'page', 'route'] },
  { category: 'Node/Express', level: 'Junior', language: 'Banglish', question: 'Express-e middleware ki? Auth middleware kivabe banaba?', expectedPoints: ['middleware', 'next', 'token', 'request'] },
  { category: 'MongoDB', level: 'Mid', language: 'English', question: 'When do you embed data and when do you reference it in MongoDB?', expectedPoints: ['embed', 'reference', 'relation', 'query'] },
  { category: 'Prisma', level: 'Junior', language: 'Banglish', question: 'Prisma schema-te relation kivabe define kore?', expectedPoints: ['relation', 'fields', 'references', 'model'] },
  { category: 'Git', level: 'Junior', language: 'English', question: 'What do you do when you get a merge conflict?', expectedPoints: ['conflict', 'resolve', 'branch', 'commit'] },
  { category: 'HR', level: 'Junior', language: 'Banglish', question: '5 bochor por nijeke kothay dekhte chao?', expectedPoints: ['goal', 'learn', 'grow', 'team'] },
  { category: 'HR', level: 'Junior', language: 'English', question: 'Why should we hire you over other candidates?', expectedPoints: ['skill', 'project', 'learn', 'team'] },
  { category: 'JavaScript', level: 'Junior', language: 'Banglish', question: 'map, filter ar reduce-er moddhe parthokko bolo.', expectedPoints: ['map', 'filter', 'reduce', 'array'] },
  { category: 'React', level: 'Junior', language: 'English', question: 'What is lifting state up in React?', expectedPoints: ['state', 'parent', 'props', 'share'] },
];

const SAMPLE_CV = `Demo User
Junior Full Stack Developer | Dhaka, Bangladesh | demo@example.com | github.com/demo
Summary: Web developer who builds and deploys full-stack projects with Next.js, React, Express and MongoDB.
Skills: JavaScript, React, Next.js, Node.js, Express, MongoDB, Prisma, Tailwind CSS, Git, REST API, JWT authentication.
Projects: BanglaBazaar e-commerce with cart, checkout, bKash payment option and admin dashboard. Mobile Village phone shop platform with wishlist, compare and reviews. Restoflow restaurant POS with split payment and reports, deployed live on Vercel for 200+ demo users.
Experience: Fashion developer background, now building web products for Bangladeshi shops.
Education: HSC, Dhaka.`;

const SAMPLE_JD = `Junior Full Stack Developer at a Dhaka software company. Requirements: JavaScript, React, Next.js, Node.js, Express, MongoDB, REST API, Git, Tailwind CSS. Nice to have: TypeScript, Prisma, testing with Jest, Docker, English communication. You will build e-commerce features, fix bugs, write clean code and join daily standups.`;

async function runSeed() {
  const admin = await prisma.user.upsert({
    where: { email: 'admin@demo.com' }, update: {},
    create: { name: 'Demo Admin', email: 'admin@demo.com', passwordHash: await bcrypt.hash('Admin123!', 10), role: 'ADMIN', targetRole: 'Admin', level: 'Mid', language: 'English' },
  });
  const user = await prisma.user.upsert({
    where: { email: 'user@demo.com' }, update: {},
    create: { name: 'Demo User', email: 'user@demo.com', passwordHash: await bcrypt.hash('User123!', 10), role: 'USER', targetRole: 'Junior Full Stack Developer', level: 'Junior', language: 'Banglish' },
  });

  const questions = [...BUILTIN_QUESTIONS, ...EXTRA_QUESTIONS];
  for (const q of questions) {
    const exists = await prisma.questionBank.findFirst({ where: { question: q.question } });
    if (!exists) await prisma.questionBank.create({ data: q });
  }

  let cv = await prisma.cv.findFirst({ where: { userId: user.id } });
  if (!cv) {
    const analysis = analyseCvFallback(SAMPLE_CV, user.targetRole);
    cv = await prisma.cv.create({
      data: { userId: user.id, fileName: 'demo-cv.pdf', extractedText: SAMPLE_CV, score: analysis.score, analysisJson: analysis, provider: 'rule-based' },
    });
  }
  let match = await prisma.jobMatch.findFirst({ where: { userId: user.id } });
  if (!match) {
    const result = jobMatchFallback(SAMPLE_CV, SAMPLE_JD, 'Junior Full Stack Developer');
    match = await prisma.jobMatch.create({
      data: {
        userId: user.id, cvId: cv.id, company: 'Demo Software Ltd', roleTitle: 'Junior Full Stack Developer',
        jobDescription: SAMPLE_JD, matchScore: result.matchScore,
        matchedSkills: result.matchedSkills, missingSkills: result.missingSkills,
        studyPlanJson: { learnFirst: result.learnFirst, studyPlan: result.studyPlan, summary: result.summary },
        coverLetter: coverLetterFallback(user, 'Demo Software Ltd', 'Junior Full Stack Developer', result.matchedSkills),
        provider: 'rule-based',
      },
    });
    await prisma.application.create({
      data: { userId: user.id, jobMatchId: match.id, company: 'Demo Software Ltd', roleTitle: 'Junior Full Stack Developer', status: 'APPLIED', notes: 'Seed demo application' },
    });
  }
  const sessionExists = await prisma.interviewSession.findFirst({ where: { userId: user.id } });
  if (!sessionExists) {
    const session = await prisma.interviewSession.create({
      data: {
        userId: user.id, roleTitle: 'Junior Full Stack Developer', level: 'Junior', language: 'Banglish', type: 'Mixed',
        status: 'FINISHED', totalScore: 71, endedAt: new Date(),
        reportJson: { totalScore: 71, answered: 3, weakTopics: ['JavaScript', 'Communication'], topicsToRevise: ['JavaScript', 'Communication'], nextPractice: 'Revise async/await and practise explaining projects with numbers.' },
      },
    });
    await prisma.interviewMessage.createMany({
      data: [
        { sessionId: session.id, sender: 'AI', content: 'Assalamu Alaikum! JavaScript-e async/await kivabe kaj kore?', topic: 'JavaScript' },
        { sessionId: session.id, sender: 'USER', content: 'Async function promise return kore, await diye API call-er result-er jonno wait kori, try catch diye error handle kori. Amar project-e fetch diye product load korechi.', score: 78, feedback: 'Bhalo answer, example ache.', topic: 'JavaScript' },
        { sessionId: session.id, sender: 'AI', content: 'Tell me about yourself.', topic: 'HR' },
        { sessionId: session.id, sender: 'USER', content: 'Ami web developer, React ar Next.js diye project banai.', score: 58, feedback: 'Answer chhoto, project ar goal jog koro.', topic: 'HR' },
      ],
    });
  }
  const result = { questions: questions.length, demoCvScore: cv.score, jobMatch: match.matchScore };
  console.log('Seeded HireReady AI.', result);
  return result;
}

if (require.main === module) {
  runSeed()
    .then(() => console.log('Demo logins: user@demo.com/User123!  admin@demo.com/Admin123!  (change before real use)'))
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
}
module.exports = { runSeed };
