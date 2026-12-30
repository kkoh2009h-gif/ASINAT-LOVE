/* Server-only New Year 2027 Secret Surprise Module («أول سر بسنتنا الجديدة ❤️»)
 * - Target unlock instant: 2027-01-01 00:00:00 Asia/Baghdad (UTC+03:00) = 2026-12-31T21:00:00.000Z
 * - Strictly blocked from static HTTP serving in server.js and excluded from GitHub Pages artifacts.
 * - Zero secret content is ever sent before server clock >= UNLOCK_AT_MS.
 */

export const NEW_YEAR_TIMEZONE = 'Asia/Baghdad';
export const UNLOCK_AT_ISO = '2027-01-01T00:00:00+03:00';
export const UNLOCK_AT_MS = Date.parse(UNLOCK_AT_ISO); // 1798750800000 (2026-12-31T21:00:00.000Z)

const LOCKED_PHRASE = 'هديتج الجديدة تنتظر اللحظة المناسبة يا أسينات ❤️';

const SECRET_PAYLOAD = Object.freeze({
  title: 'أول سر بسنتنا الجديدة ❤️',
  mainMessage: [
    'أسينات حبيبتي ❤️',
    'سنة جديدة بدت، وأمنيتي بيها تبقين سعيدة، وتتحقق كل أحلامج، ونعيش أيام أجمل من كل اللي فات.',
    'ما أعرف شنو مخبيلنا المستقبل، بس أعرف أني أتمنى الخير والفرح إلج بكل يوم.',
    'كل عام وإنتِ أجمل هدية بحياتي.',
    'من مصطفى إلى أسينات، بكل الحب ❤️',
  ].join('\n'),
  gifts: Object.freeze([
    Object.freeze({
      id: 'love-letter',
      order: 1,
      title: 'رسالة حب',
      subtitle: 'كلام من گلب مصطفى إلج',
      icon: 'heart',
      finalLock: false,
      body: [
        'أسينات، أول شي أريده بهالسنة الجديدة هو إنّج تعرفين شگد وجودج يغيّر أيامي للأجمل.',
        'ضحكتج تخلي التعب يختفي، وحكاياتج الصغيرة صارت أحلى جزء من يومي.',
        'يمكن مو دايماً أگدر أعبّر بكل الكلام اللي بداخلي، بس كل نبضة بگلبي تعرف إنّج أغلى من كل شي عندي.',
      ].join('\n'),
    }),
    Object.freeze({
      id: 'new-year-wish',
      order: 2,
      title: 'أمنية للسنة الجديدة',
      subtitle: 'دعوة صادقـة إلج بسنة ٢٠٢٧',
      icon: 'star',
      finalLock: false,
      body: [
        'أتمنى لج بسنة ٢٠٢٧ راحة بال ما تنقطع، وتوفيق بكل خطوة تمشين بيها.',
        'أتمنى تتحقق كل أحلامج، سواء الكبيرة اللي تخلي عيونج تلمع أو الصغيرة اللي تفرح گلبج، وتبقين دايماً بهالقوة والنقاء اللي أحبه بيج.',
        'والله يكتب إلنا أيام هادية، حلوة، ومليانة بركة وسعادة.',
      ].join('\n'),
    }),
    Object.freeze({
      id: 'promise',
      order: 3,
      title: 'وعد من مصطفى',
      subtitle: 'كلمة ألتزم بيها قدامج',
      icon: 'ribbon',
      finalLock: false,
      body: [
        'أوعدج أبقى دايماً سندج، أسمعج بكل صبر، وأفرح لفرحج أكثر من فرحي لنفسي.',
        'أوعدج أحترم گلبج وأحافظ على طمأنينتج، وأحاول بكل يوم أكون السبب بابتسامتج مو دمعتج.',
        'وأي تحدي يمر بينا بسنتنا الجديدة، نعدّيه سوى ويدنا بيد بعض.',
      ].join('\n'),
    }),
    Object.freeze({
      id: 'romantic-surprise',
      order: 4,
      title: 'مفاجأة رومانسية',
      subtitle: 'لحظة خاصة مني إلج',
      icon: 'sparkle',
      finalLock: false,
      specialType: 'coupon',
      body: [
        'تذكرة مفتوحة لأسينات بسنة ٢٠٢٧:',
        'لما تتمنين أي يوم يطلع حلو على ذوقج — كعدة هادية، قهوة أو عشاء تحبيه، نتمشى ونسولف بالساعات، أو نخطط لذكرة جديدة — اختاري اليوم، وكل شي عليّ ❤️',
        'لأن أجمل مفاجأة عندي هي أشوفج مبسوطة ومرتاحة.',
      ].join('\n'),
    }),
    Object.freeze({
      id: 'final-letter',
      order: 5,
      title: 'رسالة أخيرة',
      subtitle: 'تنفتح بعد ما تفتحين الهدايا الأربع',
      icon: 'crown',
      finalLock: true,
      body: [
        'وصلتي لآخر سر بهديتنا يا أسينات ❤️',
        'تذكري إنّه من يوم ١٠ ديسمبر ٢٠٢٦ تغيّرت حكايتي وصار إلها طعم ومعنى ثاني، ومع بداية ٢٠٢٧ أختارج مرة ثانية وبنفس الشغف والصدق.',
        'هذا العالم الصغير اللي بنيته إلج مجرد بداية... القصة الحلوة صدگ هي اللي جاية وياج.',
        'كل عام وإنتِ بخير، وكل عام وإنتِ حبيبتي ونجمتي الأولى — مصطفى.',
      ].join('\n'),
    }),
  ]),
});

export function getNewYearStatus(nowMs = Date.now()) {
  const safeNow = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  const remainingMs = Math.max(0, UNLOCK_AT_MS - safeNow);
  const unlocked = safeNow >= UNLOCK_AT_MS;
  return {
    title: SECRET_PAYLOAD.title,
    timezone: NEW_YEAR_TIMEZONE,
    unlockAtIso: UNLOCK_AT_ISO,
    unlockAtMs: UNLOCK_AT_MS,
    serverNowMs: safeNow,
    remainingMs,
    unlocked,
    lockedMessage: unlocked ? '' : LOCKED_PHRASE,
  };
}

export function buildSecretContentResponse(nowMs = Date.now()) {
  const status = getNewYearStatus(nowMs);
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
        message: LOCKED_PHRASE,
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
      title: SECRET_PAYLOAD.title,
      mainMessage: SECRET_PAYLOAD.mainMessage,
      gifts: SECRET_PAYLOAD.gifts,
    },
  };
}

export function registerNewYearSecretRoutes(app, { checkRateLimit, getClientIp }) {
  app.get('/api/new-year-secret/status', (req, res) => {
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
    return res.json(getNewYearStatus(Date.now()));
  });

  app.get('/api/new-year-secret/content', (req, res) => {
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
    const result = buildSecretContentResponse(Date.now());
    return res.status(result.httpStatus).json(result.body);
  });
}
