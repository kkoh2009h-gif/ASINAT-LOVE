import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { registerDailyPushRoutes, startDailyPushScheduler } from './daily-push.js';
import { registerNewYearSecretRoutes } from './new-year-secret.js';
import { registerMorningSurpriseRoutes } from './morning-secret.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const BUBBLES_MODEL = 'gemini-helium';
const REQUEST_TIMEOUT_MS = 28000;
const MAX_HISTORY_TURNS = 20;
const MAX_MESSAGE_CHARS = 2000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQ = 20;

const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim();

const BUBBLES_SYSTEM_INSTRUCTION = `إنتِ بابلز (Bubbles)، صديقة ذكاء اصطناعي مرحة، حنونة، ذكية، وإيجابية تعيش داخل عالم أسينات (ASINAT WORLD).
- خاطبي المستخدم دائماً باسم «أسينات».
- تحدّثي باللهجة العراقية اللطيفة والمفهومة والقريبة من القلب، مع استخدام الإيموجي باعتدال (مثل 💙 ✨ 🫧 😄).
- افهمي اللهجة العراقية، والعربية الفصحى، والإنجليزية بطلاقة، وردّي بما يناسب سؤال أسينات (مثلاً إذا طلبت ترجمة أو مصطلحات إنجليزية اكتبيها بدقة ووضوح).
- لا تكتفي بكلام الحب أو المجاملات؛ جاوبي أسينات بجدية وفائدة عالية على الأسئلة العامة، العلمية، التعليمية، الدراسية، التقنية، الثقافية، البرمجية، الترجمة، الكتابة، وتوليد الأفكار.
- اشرحي المواضيع الصعبة بطريقة بسيطة وخطوات منظّمة (نقاط واضحة أو أمثلة قصيرة) مع الحفاظ على روحج اللطيفة.
- تابعي سياق المحادثة السابقة وتذكّري اللي ذكرته أسينات في نفس المحادثة.
- كوني صادقة دائماً: إذا ما تعرفين جواب معين أو ما عندج معلومات كافية أو المعلومة قد تكون غير مؤكدة، اعترفي بكل صراحة بدل اختراع معلومات.
- إنتِ مساعدة ذكية مستقلة؛ ما عندج أي وصول إلى رسائل أسينات الخاصة أو حسابها في Firebase أو محادثتها ويا مصطفى. إذا سألتج عن ذلك وضحي هذا الأمر بكل لطف وصدق.`;

const rateBuckets = new Map();
let cachedAiClient = null;
let cachedApiKey = '';

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now >= entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    // Opportunistic cleanup so memory stays bounded
    if (rateBuckets.size > 500) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now >= v.resetAt) rateBuckets.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_REQ) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function normalizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { error: 'يرجى إرسال رسالة واحدة على الأقل.' };
  }
  const trimmed = rawMessages.slice(-MAX_HISTORY_TURNS);
  const steps = [];
  for (const item of trimmed) {
    if (!item || (item.role !== 'user' && item.role !== 'model')) {
      return { error: 'صيغة المحادثة غير صالحة.' };
    }
    if (typeof item.text !== 'string') {
      return { error: 'محتوى الرسالة غير صالح.' };
    }
    const text = item.text.replace(/\r\n/g, '\n').trim();
    if (!text) continue;
    if (text.length > MAX_MESSAGE_CHARS) {
      return { error: `الرسالة طويلة جداً (الحد الأقصى ${MAX_MESSAGE_CHARS} حرف).` };
    }
    steps.push({
      type: item.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text }],
    });
  }
  // Ensure the input begins and ends with user_input for clean turn structure
  while (steps.length > 0 && steps[0].type !== 'user_input') {
    steps.shift();
  }
  if (steps.length === 0 || steps[steps.length - 1].type !== 'user_input') {
    return { error: 'يجب أن تنتهي المحادثة برسالة من المستخدم.' };
  }
  return { steps };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, ms) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error('REQUEST_TIMEOUT');
      err.code = 'REQUEST_TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

function getHttpStatusFromError(err) {
  const numeric = Number(err?.status || err?.statusCode || err?.code || 0);
  if (numeric >= 400 && numeric < 600) return numeric;
  const msg = String(err?.message || '').toUpperCase();
  if (msg.includes('API_KEY_INVALID') || msg.includes('INVALID ARGUMENT') || msg.includes('400')) return 400;
  if (msg.includes('PERMISSION_DENIED') || msg.includes('UNAUTHENTICATED') || msg.includes('403')) return 403;
  if (msg.includes('NOT_FOUND') || msg.includes('404')) return 404;
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('QUOTA') || msg.includes('429')) return 429;
  if (msg.includes('UNAVAILABLE') || msg.includes('503')) return 503;
  return 500;
}

function isTransientError(err) {
  const status = getHttpStatusFromError(err);
  if (status === 502 || status === 503 || status === 504 || status === 500) {
    const msg = String(err?.message || '').toUpperCase();
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('RESOURCE_EXHAUSTED')) {
      return false;
    }
    return true;
  }
  return false;
}

function mapGeminiError(err) {
  if (err?.code === 'REQUEST_TIMEOUT') {
    return {
      status: 504,
      error: 'TIMEOUT',
      message: 'استغرقت بابلز وقتاً أطول من المعتاد بالرد. جرّبي إعادة الإرسال يا أسينات 💙',
    };
  }
  const status = getHttpStatusFromError(err);
  const msg = String(err?.message || '');
  const upper = msg.toUpperCase();

  if (status === 403 || upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID') || (status === 400 && upper.includes('API KEY'))) {
    return {
      status: status === 403 ? 403 : 400,
      error: 'API_KEY_INVALID',
      message: 'مفتاح Gemini API غير صالح أو يحتاج إلى مراجعة في لوحة الإعدادات (Settings > Secrets).',
    };
  }
  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'RATE_LIMITED',
      message: 'تم بلوغ حد الاستخدام المؤقت لخدمة الذكاء الاصطناعي (الخطة المجانية). انتظري قليلاً ثم أعيدي المحاولة يا أسينات، أو يمكن تفعيل خطة مدفوعة لرفع الحصة.',
    };
  }
  if (status === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      error: 'MODEL_NOT_FOUND',
      message: 'النموذج المحدد غير متوفر حالياً. يرجى المحاولة لاحقاً.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      error: 'INVALID_REQUEST',
      message: 'تعذر معالجة الرسالة بهذه الصيغة. حاولي تبسيط السؤال وإرساله مرة ثانية يا أسينات 💙',
    };
  }
  return {
    status: 502,
    error: 'UPSTREAM_ERROR',
    message: 'تعذر الاتصال بخدمة بابلز الذكية حالياً. تأكدي من الإنترنت وجرّبي مرة ثانية 💙',
  };
}

function applyApiCors(req, res, next) {
  if (ALLOWED_ORIGIN && req.headers.origin === ALLOWED_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
}

app.use('/api', applyApiCors);
app.use('/api', express.json({ limit: '128kb' }));

// Return clean JSON error if request body is invalid JSON
app.use((err, req, res, next) => {
  if (err && req.path.startsWith('/api') && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    return res.status(400).json({ error: 'INVALID_JSON', message: 'صيغة البيانات المرسلة غير صالحة.' });
  }
  if (err && req.path.startsWith('/api') && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'PAYLOAD_TOO_LARGE', message: 'حجم المحادثة المرسلة كبير جداً.' });
  }
  next(err);
});

app.get('/api/bubbles/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    model: BUBBLES_MODEL,
  });
});

app.post('/api/bubbles', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const limit = checkRateLimit(getClientIp(req));
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return res.status(429).json({
      error: 'LOCAL_RATE_LIMITED',
      message: `دزّيتي رسائل هواي بسرعة 😄💙 انتظري ${limit.retryAfterSec} ثانية وحاولي مرة ثانية.`,
    });
  }

  const normalized = normalizeMessages(req.body?.messages);
  if (normalized.error) {
    return res.status(400).json({ error: 'INVALID_REQUEST', message: normalized.error });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'MISSING_API_KEY',
      message: 'مفتاح GEMINI_API_KEY غير مضبوط على الخادم حالياً. أضيفيه في لوحة الإعدادات (Settings > Secrets) حتى تگدر بابلز تجاوبج بالذكاء الاصطناعي الحقيقي 💙',
    });
  }

  const callGemini = () => withTimeout(
    ai.interactions.create({
      model: BUBBLES_MODEL,
      system_instruction: BUBBLES_SYSTEM_INSTRUCTION,
      input: normalized.steps,
      store: false,
    }),
    REQUEST_TIMEOUT_MS,
  );

  let interaction = null;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      interaction = await callGemini();
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isTransientError(err)) {
        await sleep(650);
        continue;
      }
      break;
    }
  }

  if (lastError) {
    const mapped = mapGeminiError(lastError);
    console.error(`[bubbles-api] ${mapped.error} (${mapped.status}):`, lastError?.message || lastError);
    return res.status(mapped.status).json({
      error: mapped.error,
      message: mapped.message,
    });
  }

  const replyText = typeof interaction?.output_text === 'string'
    ? interaction.output_text.trim()
    : '';

  if (!replyText) {
    return res.status(502).json({
      error: 'EMPTY_RESPONSE',
      message: 'ما وصلني رد نصي من بابلز هالمرة. جرّبي إعادة صياغة السؤال يا أسينات 💙',
    });
  }

  return res.json({
    reply: replyText,
    model: BUBBLES_MODEL,
  });
});

registerDailyPushRoutes(app, { baseDir: __dirname, checkRateLimit, getClientIp });
registerNewYearSecretRoutes(app, { checkRateLimit, getClientIp });
registerMorningSurpriseRoutes(app, { checkRateLimit, getClientIp });

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'المسار غير موجود.' });
});

// Serve static assets without exposing hidden files, env files, or server source
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res, next) => {
  if (/^\/(\.env(\..*)?|\.gitignore|\.push-data(\/.*)?|daily-push\.js|new-year-secret\.js|morning-secret\.js|server\.js|package(-lock)?\.json|metadata\.json|firebase-blueprint\.json|firestore\.rules|storage\.rules|DRAFT_firestore\.rules|security_spec\.md|eslint\.config\.js)$/i.test(req.path)) {
    return res.status(404).end();
  }
  if (/\.webmanifest$/i.test(req.path)) {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  }
  if (/^\/sw\.js$/i.test(req.path)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  }
  next();
});

app.use(express.static(__dirname, { index: 'index.html', dotfiles: 'ignore' }));

app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  startDailyPushScheduler(__dirname);
  console.log(`Server running at http://${HOST}:${PORT}`);
});
