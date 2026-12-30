/* Server-only Morning Surprise Module («صباحج حكاية يا أسينات ❤️»)
 * - Target unlock instant: 30 December 2026, 08:00:00 Asia/Baghdad (UTC+03:00) = 2026-12-30T05:00:00.000Z
 * - Strictly blocked from static HTTP serving in server.js and excluded from GitHub Pages artifacts.
 */

export const MORNING_TIMEZONE = 'Asia/Baghdad';
export const MORNING_UNLOCK_ISO = '2026-12-30T08:00:00+03:00';
export const MORNING_UNLOCK_MS = Date.parse(MORNING_UNLOCK_ISO); // 2026-12-30T05:00:00.000Z

const MORNING_WAITING_MESSAGE = 'مفاجأتج الصباحية تتجهّز مع شروق الشمس... تنفتح يوم ٣٠ ديسمبر ٢٠٢٦ الساعة ٨:٠٠ صباحاً بتوقيت بغداد (Asia/Baghdad) ❤️';

const MORNING_PAYLOAD = Object.freeze({
  title: 'صباحج حكاية يا أسينات ❤️',
  greeting: 'صباح الخير يا أجمل أسينات بالدنيا ❤️',
  letter: [
    'صباح الخير يا كريمتـي وحبيبتي أسينات ❤️',
    'أتمنى من أول لحظة تفتحين بيها عيونج اليوم، تكون ابتسامتج حاضرة.',
    'أريدج تعرفين أن وجودج بحياتي شيء جميل، وأن كل يوم يمر أتمنى أشوفج بيه سعيدة ومرتاحة ومحققة كل أحلامج.',
    'مو كل الهدايا تنشرى، مرات أجمل هدية هي كلمة حلوة من شخص يحبج ويتمنى لج الخير.',
    'صباحج حب وراحة وفرح، يا أجمل حكاية بحياتي.',
    'من مصطفى، بكل الحب ❤️',
  ].join('\n'),
  bouquetNote: 'تفتحت باقة الورود إلج يا أسينات... صباحج معطّر بالفرح والورد 🌹❤️',
  hugMessage: 'أدفى وأحنّ حضن صباحي إلج يا أسينات 🤗❤️\nتذكري دايماً إنّي أتمنى لج يوم هادي وجميل يشبه طيبة گلبج، وإنّه ابتسامتج هي أحلى بداية لكل صباح.',
});

export function getMorningStatus(nowMs = Date.now()) {
  const safeNow = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  const remainingMs = Math.max(0, MORNING_UNLOCK_MS - safeNow);
  const unlocked = safeNow >= MORNING_UNLOCK_MS;
  return {
    title: MORNING_PAYLOAD.title,
    timezone: MORNING_TIMEZONE,
    unlockAtIso: MORNING_UNLOCK_ISO,
    unlockAtMs: MORNING_UNLOCK_MS,
    serverNowMs: safeNow,
    remainingMs,
    unlocked,
    waitingMessage: unlocked ? '' : MORNING_WAITING_MESSAGE,
  };
}

export function buildMorningContentResponse(nowMs = Date.now()) {
  const status = getMorningStatus(nowMs);
  if (!status.unlocked) {
    return {
      httpStatus: 403,
      body: {
        unlocked: false,
        timezone: status.timezone,
        unlockAtIso: status.unlockAtIso,
        unlockAtMs: status.unlockAtMs,
        serverNowMs: status.serverNowMs,
        remainingMs: status.remainingMs,
        message: MORNING_WAITING_MESSAGE,
      },
    };
  }
  return {
    httpStatus: 200,
    body: {
      unlocked: true,
      timezone: status.timezone,
      unlockAtIso: status.unlockAtIso,
      unlockAtMs: status.unlockAtMs,
      serverNowMs: status.serverNowMs,
      remainingMs: 0,
      ...MORNING_PAYLOAD,
    },
  };
}

export function registerMorningSurpriseRoutes(app, { checkRateLimit, getClientIp }) {
  app.get('/api/morning-surprise/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const limit = checkRateLimit(getClientIp(req));
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'حاولي مرة ثانية بعد ثوانٍ قليلة ❤️',
      });
    }
    return res.json(getMorningStatus(Date.now()));
  });

  app.get('/api/morning-surprise/content', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const limit = checkRateLimit(getClientIp(req));
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'حاولي مرة ثانية بعد ثوانٍ قليلة ❤️',
      });
    }
    const result = buildMorningContentResponse(Date.now());
    return res.status(result.httpStatus).json(result.body);
  });
}
