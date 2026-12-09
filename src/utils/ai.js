// Multi-provider AI layer. All providers use OpenAI-compatible chat APIs.
// Groq = free primary for chat. Gemini = free primary for analysis.
// OpenRouter :free = backup. Grok (xAI) = optional paid. No keys -> null,
// and callers fall back to the rule-based engines in fallback.js.
const prisma = require('../prisma');

const PROVIDERS = {
  groq: {
    key: () => process.env.GROQ_API_KEY,
    base: 'https://api.groq.com/openai/v1',
    model: () => process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    costPer1M: 0,
  },
  gemini: {
    key: () => process.env.GEMINI_API_KEY,
    base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: () => process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite',
    costPer1M: 0,
  },
  openrouter: {
    key: () => process.env.OPENROUTER_API_KEY,
    base: 'https://openrouter.ai/api/v1',
    model: () => process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
    costPer1M: 0,
  },
  grok: {
    key: () => process.env.XAI_API_KEY,
    base: 'https://api.x.ai/v1',
    model: () => process.env.XAI_MODEL || 'grok-4.3',
    costPer1M: 2.5,
  },
};

function providerOrder(feature) {
  const chat = (process.env.AI_CHAT_PROVIDER || 'groq').toLowerCase();
  const analysis = (process.env.AI_ANALYSIS_PROVIDER || 'gemini').toLowerCase();
  const first = feature === 'analysis' || feature === 'job-match' ? analysis : chat;
  const all = [first, 'groq', 'gemini', 'openrouter', 'grok'];
  return [...new Set(all)].filter((p) => PROVIDERS[p] && PROVIDERS[p].key());
}

async function callProvider(name, messages, maxTokens) {
  const p = PROVIDERS[name];
  const res = await fetch(`${p.base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key()}` },
    body: JSON.stringify({ model: p.model(), messages, max_tokens: maxTokens || 700, temperature: 0.4 }),
  });
  if (!res.ok) {
    const err = new Error(`${name} HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!content) throw new Error(`${name} empty response`);
  return { content, provider: name, model: p.model(), usage: data.usage || {} };
}

// Returns {content, provider, model} or null when no provider works.
async function callAI({ feature, messages, userId, maxTokens }) {
  for (const name of providerOrder(feature)) {
    try {
      const out = await callProvider(name, messages, maxTokens);
      const inputTokens = out.usage.prompt_tokens || 0;
      const outputTokens = out.usage.completion_tokens || 0;
      const costEstimate = ((inputTokens + outputTokens) / 1e6) * (PROVIDERS[name].costPer1M || 0);
      if (userId) {
        prisma.aiUsageLog.create({
          data: { userId, provider: name, model: out.model, feature, inputTokens, outputTokens, costEstimate },
        }).catch(() => {});
      }
      return out;
    } catch (e) {
      // 429 / any error -> try next provider automatically.
      console.warn(`AI provider ${name} failed (${e.message}), trying next`);
    }
  }
  return null;
}

function parseJsonLoose(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/```json|```/g, '').trim();
  try { return JSON.parse(cleaned); } catch (e) { /* try slice */ }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e) { return null; }
  }
  return null;
}

// Structured JSON call with one repair retry. Returns parsed object or null.
async function callAIJson({ feature, system, user, userId, validate }) {
  const messages = [
    { role: 'system', content: system + '\nReply with ONLY valid JSON. No markdown, no extra text.' },
    { role: 'user', content: user },
  ];
  let out = await callAI({ feature, messages, userId, maxTokens: 1200 });
  if (!out) return null;
  let parsed = parseJsonLoose(out.content);
  if (parsed && (!validate || validate(parsed))) return { data: parsed, provider: out.provider, model: out.model };
  // repair retry
  out = await callAI({
    feature,
    userId,
    maxTokens: 1200,
    messages: [
      { role: 'system', content: 'Fix the following into valid JSON matching the requested schema. Reply with ONLY JSON.' },
      { role: 'user', content: out.content },
    ],
  });
  if (!out) return null;
  parsed = parseJsonLoose(out.content);
  if (parsed && (!validate || validate(parsed))) return { data: parsed, provider: out.provider, model: out.model };
  return null;
}

const DAILY_LIMITS = { analysis: 10, 'job-match': 20, interview: 60 };
async function checkDailyLimit(userId, feature) {
  if (!userId) return true;
  const limit = DAILY_LIMITS[feature] || 50;
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const count = await prisma.aiUsageLog.count({
    where: { userId, feature, createdAt: { gte: start } },
  }).catch(() => 0);
  return count < limit;
}

module.exports = { callAI, callAIJson, parseJsonLoose, providerOrder, checkDailyLimit };
