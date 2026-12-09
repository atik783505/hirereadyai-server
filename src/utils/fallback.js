// Rule-based engines so the whole demo works with zero AI API keys.
const SKILLS = [
  'javascript','typescript','react','next.js','nextjs','node.js','nodejs','express','mongodb','prisma',
  'postgresql','mysql','html','css','tailwind','redux','rest api','graphql','git','github','docker',
  'aws','vercel','firebase','jwt','authentication','testing','jest','python','java','php','laravel',
  'vue','angular','figma','ui design','communication','teamwork','problem solving','english','bangla',
  'bKash','payment','e-commerce','ecommerce','seo','wordpress','sql','redis','socket.io','stripe'
];

function norm(s) { return String(s || '').toLowerCase(); }
const LABELS = { javascript: 'JavaScript', typescript: 'TypeScript', 'next.js': 'Next.js', nextjs: 'Next.js', 'node.js': 'Node.js', nodejs: 'Node.js', mongodb: 'MongoDB', postgresql: 'PostgreSQL', mysql: 'MySQL', html: 'HTML', css: 'CSS', 'rest api': 'REST API', graphql: 'GraphQL', aws: 'AWS', jwt: 'JWT', seo: 'SEO', sql: 'SQL', 'socket.io': 'Socket.io', 'ui design': 'UI Design', bkash: 'bKash' };
function extractSkills(text) {
  const t = ' ' + norm(text).replace(/[^a-z0-9.+# ]/g, ' ') + ' ';
  const found = [];
  for (const skill of SKILLS) {
    const key = skill.toLowerCase();
    if (key === 'nextjs' || key === 'nodejs') continue; // covered by dotted forms
    const hit = key.includes(' ') || key.includes('.')
      ? t.includes(key)
      : new RegExp(`(^|[^a-z])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(t);
    if (hit) {
      const label = LABELS[key] || skill.replace(/\b\w/g, (c) => c.toUpperCase());
      if (!found.includes(label)) found.push(label);
    }
  }
  return found;
}

function analyseCvFallback(text, targetRole) {
  const t = norm(text);
  const skills = extractSkills(text);
  const sections = {
    summary: /(summary|objective|profile|about)/.test(t),
    experience: /(experience|work history|employment)/.test(t),
    projects: /(project|portfolio|built|developed)/.test(t),
    skills: /(skills|technologies|tech stack)/.test(t),
    education: /(education|university|college|degree|bachelor|hsc|ssc)/.test(t),
    links: /(github|linkedin|portfolio|http)/.test(t),
    contact: /(@|phone|mobile|01[0-9]{9})/.test(t),
  };
  const hasNumbers = /\d+\s*(%|users|clients|projects|months|years|\+)/.test(t);
  let score = 35;
  score += Object.values(sections).filter(Boolean).length * 6;
  score += Math.min(skills.length, 10) * 2;
  if (hasNumbers) score += 6;
  if (text.length > 1200) score += 4;
  score = Math.max(20, Math.min(92, score));
  const missing = Object.entries(sections).filter(([, v]) => !v).map(([k]) => k);
  return {
    score,
    summary: `Rule-based analysis${targetRole ? ` for ${targetRole}` : ''}: CV has ${skills.length} recognised skills and ${Object.values(sections).filter(Boolean).length}/7 key sections. Add an AI key for deeper feedback.`,
    strengths: [
      skills.length ? `Clear skills found: ${skills.slice(0, 8).join(', ')}` : 'CV text is readable',
      sections.projects ? 'Projects section present — good for a developer CV' : 'Basic structure present',
      hasNumbers ? 'Uses numbers/results, which recruiters like' : 'Simple, easy-to-scan format',
    ],
    weaknesses: [
      ...missing.map((m) => `Missing or unclear section: ${m}`),
      hasNumbers ? 'Add links to live projects if not already there' : 'No measurable results (numbers) found — add impact like "built shop for 200+ users"',
      'Add ATS keywords from the job description you apply to',
    ].slice(0, 6),
    missingSections: missing,
    skills,
    atsKeywords: skills,
    rewriteSuggestions: [
      { weak: 'Made a website', strong: 'Built and deployed an e-commerce website with Next.js and Express, with cart, checkout and admin dashboard' },
      { weak: 'Worked on projects', strong: 'Delivered 3 full-stack projects (e-commerce, restaurant POS, AI assistant) with live demos on Vercel' },
    ],
    provider: 'rule-based',
  };
}

function jobMatchFallback(cvText, jobDescription, roleTitle) {
  const cvSkills = extractSkills(cvText);
  const jobSkills = extractSkills(jobDescription);
  const matched = jobSkills.filter((s) => cvSkills.some((c) => c.toLowerCase() === s.toLowerCase()));
  const missing = jobSkills.filter((s) => !matched.includes(s));
  const score = jobSkills.length
    ? Math.round(30 + (matched.length / jobSkills.length) * 65)
    : Math.min(85, 45 + cvSkills.length * 3);
  const learnFirst = (missing.length ? missing : ['System design basics', 'Testing', 'English communication']).slice(0, 5);
  const studyPlan = learnFirst.map((skill, i) => ({
    day: `Day ${i * 2 + 1}-${i * 2 + 2}`,
    topic: skill,
    task: `Learn core ${skill} concepts, build one small feature with it, and write what you learned in your own words.`,
  }));
  if (studyPlan.length < 7) {
    studyPlan.push({ day: 'Day 11-12', topic: 'Mock interview', task: 'Practise 10 questions for this role in HireReady AI and revise weak topics.' });
    studyPlan.push({ day: 'Day 13-14', topic: 'CV + apply', task: 'Update CV with new keywords, write cover letter, apply and track in Applications.' });
  }
  return {
    matchScore: Math.max(15, Math.min(95, score)),
    matchedSkills: matched,
    missingSkills: missing,
    learnFirst,
    studyPlan,
    summary: `Rule-based match${roleTitle ? ` for ${roleTitle}` : ''}: ${matched.length}/${jobSkills.length || 0} job skills found in CV. Add an AI key for deeper analysis.`,
    provider: 'rule-based',
  };
}

function coverLetterFallback(user, company, roleTitle, matchedSkills) {
  const name = (user && user.name) || 'Candidate';
  const skills = (matchedSkills || []).slice(0, 5).join(', ') || 'web development';
  return `Dear Hiring Team${company ? ` at ${company}` : ''},\n\nI am excited to apply for the ${roleTitle || 'developer'} position. My skills in ${skills} match your requirements, and I have built and deployed full-stack projects that show I can deliver real features, not only tutorials.\n\nI would welcome the chance to discuss how I can contribute to your team. Thank you for your time and consideration.\n\nSincerely,\n${name}\n\n--- Banglish version ---\nAssalamu Alaikum, ami ${roleTitle || 'developer'} position-er jonno apply korte chai. Amar ${skills} skill apnader requirement-er sathe mile, ar ami live project baniye deploy korechi. Sujog dile interview-te bistarito bolte parbo. Dhonnobad.\n${name}`;
}

const BUILTIN_QUESTIONS = [
  { category: 'JavaScript', level: 'Junior', language: 'English', question: 'What is the difference between let, const and var in JavaScript?', expectedPoints: ['scope', 'hoisting', 'reassign'] },
  { category: 'JavaScript', level: 'Junior', language: 'Banglish', question: 'JavaScript-e async/await kivabe kaj kore, ekta example diye bolo.', expectedPoints: ['promise', 'await', 'try catch', 'api'] },
  { category: 'React', level: 'Junior', language: 'English', question: 'What is the difference between props and state in React?', expectedPoints: ['props', 'state', 'parent', 'update'] },
  { category: 'React', level: 'Junior', language: 'Banglish', question: 'React-e useEffect keno use kori? Ekta real example dao.', expectedPoints: ['side effect', 'api call', 'dependency'] },
  { category: 'Next.js', level: 'Junior', language: 'English', question: 'What is the difference between server components and client components in Next.js?', expectedPoints: ['server', 'client', 'use client', 'seo'] },
  { category: 'Node/Express', level: 'Junior', language: 'English', question: 'How does JWT authentication work in an Express API?', expectedPoints: ['token', 'secret', 'header', 'expire'] },
  { category: 'MongoDB', level: 'Junior', language: 'Banglish', question: 'MongoDB ar SQL database-er moddhe parthokko ki? Kokhon konta use korba?', expectedPoints: ['document', 'table', 'schema', 'relation'] },
  { category: 'Prisma', level: 'Junior', language: 'English', question: 'Why do developers use Prisma with MongoDB or PostgreSQL?', expectedPoints: ['orm', 'type safety', 'schema', 'migration'] },
  { category: 'Git', level: 'Junior', language: 'Banglish', question: 'Git clone, commit ar push — ei tin-tar kaj ki?', expectedPoints: ['clone', 'commit', 'push', 'remote'] },
  { category: 'HR', level: 'Junior', language: 'English', question: 'Tell me about yourself and why you want this job.', expectedPoints: ['background', 'skill', 'project', 'goal'] },
  { category: 'HR', level: 'Junior', language: 'Banglish', question: 'Tomar shobcheye boro durbolota ki, ar seta katiye uthte ki korcho?', expectedPoints: ['weakness', 'improve', 'example', 'learn'] },
  { category: 'HR', level: 'Junior', language: 'English', question: 'Describe a difficult bug you fixed. Use the STAR method.', expectedPoints: ['situation', 'task', 'action', 'result'] },
];

function scoreAnswerFallback(answer, expectedPoints, language) {
  const text = String(answer || '');
  const lower = norm(text);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const points = expectedPoints || [];
  const hit = points.filter((p) => lower.includes(norm(p)));
  const hasExample = /(example|project|built|jemon|amar project|i made|i built)/.test(lower);
  let score = 35;
  if (words >= 25) score += 15;
  if (words >= 60) score += 10;
  score += points.length ? Math.round((hit.length / points.length) * 30) : 10;
  if (hasExample) score += 10;
  score = Math.max(15, Math.min(95, score));
  const banglish = /bangla/i.test(language || '');
  const feedback = banglish
    ? `Score ${score}/100. ${hit.length ? `Bhalo point esheche: ${hit.join(', ')}.` : 'Main point-gulo clear asheni.'} ${hasExample ? 'Example deya bhalo hoyeche.' : 'Ekta real project-er example dile answer aro strong hobe.'} ${words < 25 ? 'Answer-ta ektu lomba kore bujhiye bolo.' : ''}`
    : `Score ${score}/100. ${hit.length ? `Good points covered: ${hit.join(', ')}.` : 'Key points were not clear.'} ${hasExample ? 'Giving a real example helped.' : 'Add a real project example to make it stronger.'} ${words < 25 ? 'Explain a bit more in detail.' : ''}`;
  return { score, feedback, coveredPoints: hit };
}

module.exports = { SKILLS, extractSkills, analyseCvFallback, jobMatchFallback, coverLetterFallback, BUILTIN_QUESTIONS, scoreAnswerFallback };
