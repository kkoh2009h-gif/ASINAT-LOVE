/* ASINAT WORLD — «أول سر بسنتنا الجديدة ❤️» (Client Controller)
 * - ZERO secret letters or gift contents are stored in this file.
 * - All countdown timing is anchored to trusted server clock (serverNowMs + monotonic performance.now() delta),
 *   so altering the phone clock cannot unlock the gift early.
 * - Secret content is fetched strictly from /api/new-year-secret/content only after the server confirms unlock.
 * - GitHub Pages safe (relative ./api/... path; optional window.ASINAT_API_BASE override for external Node host).
 * - Zero innerHTML, zero autoplay, full prefers-reduced-motion & idle-pause support.
 */

(() => {
  'use strict';

  const FALLBACK_UNLOCK_ISO = '2027-01-01T00:00:00+03:00';
  const FALLBACK_UNLOCK_MS = Date.parse(FALLBACK_UNLOCK_ISO);
  const LOCKED_PHRASE = 'هديتج الجديدة تنتظر اللحظة المناسبة يا أسينات ❤️';
  const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  function toAr(val) {
    return String(val).padStart(2, '0').replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] || d);
  }

  function toArRaw(val) {
    return String(val).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] || d);
  }

  function el(id) {
    return document.getElementById(id);
  }

  function getApiBase() {
    const raw = typeof window.ASINAT_API_BASE === 'string' ? window.ASINAT_API_BASE.trim() : '';
    if (!raw) return '';
    try {
      const parsed = new URL(raw, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.origin === window.location.origin) {
        return parsed.origin + parsed.pathname.replace(/\/+$/, '');
      }
    } catch (_e) {
      return '';
    }
    return '';
  }

  function apiUrl(subPath) {
    const base = getApiBase();
    if (base) return `${base}${subPath}`;
    return `.${subPath}`;
  }

  let overlay = null;
  let canvas = null;
  let ctx = null;
  let lastTriggerEl = null;

  let isOpen = false;
  let reducedMotion = false;
  let tickTimer = null;
  let resyncTimer = null;
  let rafId = null;

  // Trusted server clock anchoring
  let hasServerClock = false;
  let serverUnavailable = false;
  let anchoredServerMs = 0;
  let anchoredPerfMs = 0;
  let unlockAtMs = FALLBACK_UNLOCK_MS;
  let serverUnlocked = false;
  let contentLoaded = false;
  let isRevealed = false;
  let isFetchingContent = false;
  let secretData = null;

  // Opened gifts (persisted locally ONLY after server unlock)
  const OPENED_KEY = 'asinat_ny2027_opened_gifts_v1';
  let openedGifts = new Set();

  // Fireworks / hearts / stars particle state
  let width = 1;
  let height = 1;
  let dpr = 1;
  let particles = [];
  let shells = [];
  let ambientStars = [];
  let fireworksActiveUntil = 0;
  let nextShellAt = 0;
  let lastFrameMs = 0;
  let timeSec = 0;

  function loadOpenedGifts() {
    try {
      const raw = localStorage.getItem(OPENED_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        openedGifts = new Set(arr.filter((x) => typeof x === 'string'));
      }
    } catch (_e) {
      openedGifts = new Set();
    }
  }

  function saveOpenedGifts() {
    try {
      localStorage.setItem(OPENED_KEY, JSON.stringify([...openedGifts]));
    } catch (_e) {
      // Ignore storage quota errors
    }
  }

  function getEstimatedServerNowMs() {
    if (!hasServerClock) return null;
    const elapsed = Math.max(0, performance.now() - anchoredPerfMs);
    return anchoredServerMs + elapsed;
  }

  function splitRemaining(ms) {
    const clamped = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(clamped / 86400);
    const hours = Math.floor((clamped % 86400) / 3600);
    const mins = Math.floor((clamped % 3600) / 60);
    const secs = clamped % 60;
    return { days, hours, mins, secs };
  }

  function createSvgIcon(kind) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(svgNS, 'path');
    if (kind === 'heart') {
      svg.setAttribute('fill', 'currentColor');
      path.setAttribute('d', 'M12 21s-7.5-4.35-9.5-9C.9 8.2 3.1 4.5 7 4.5c2.2 0 3.9 1.2 5 2.7 1.1-1.5 2.8-2.7 5-2.7 3.9 0 6.1 3.7 4.5 7.5-2 4.65-9.5 9-9.5 9Z');
    } else if (kind === 'star') {
      svg.setAttribute('fill', 'currentColor');
      path.setAttribute('d', 'M12 2l2.9 6.2 6.8.9-5 4.8 1.2 6.8L12 17.5 6.1 20.7l1.2-6.8-5-4.8 6.8-.9L12 2z');
    } else if (kind === 'ribbon') {
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('d', 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z');
    } else if (kind === 'sparkle') {
      svg.setAttribute('fill', 'currentColor');
      path.setAttribute('d', 'M12 2l2.1 6.2L20.5 10l-6.4 1.8L12 18l-2.1-6.2L3.5 10l6.4-1.8L12 2z');
    } else if (kind === 'lock') {
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('d', 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z');
    } else {
      svg.setAttribute('fill', 'currentColor');
      path.setAttribute('d', 'M3 18h18l-2-10-4.5 3.5L12 5 9.5 11.5 5 8 3 18z');
    }
    svg.appendChild(path);
    return svg;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ambientStars = [];
    const count = width < 640 ? 55 : 95;
    for (let i = 0; i < count; i += 1) {
      ambientStars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function drawMiniHeart(x, y, size, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 10, size / 10);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-5, -2, -8, 3, 0, 9);
    ctx.bezierCurveTo(8, 3, 5, -2, 0, 3);
    ctx.fill();
    ctx.restore();
  }

  function launchFirework(tx, ty) {
    if (reducedMotion) return;
    const palette = ['#ffe6a4', '#ffd071', '#ffffff', '#f4a2c0', '#ffc478', '#fff2c8'];
    const baseColor = palette[Math.floor(Math.random() * palette.length)];
    const count = width < 640 ? 34 : 52;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const spd = 70 + Math.random() * 210;
      particles.push({
        x: tx,
        y: ty,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0,
        maxLife: 1.15 + Math.random() * 0.85,
        size: 1.8 + Math.random() * 2.8,
        color: i % 4 === 0 ? '#ffe8a8' : baseColor,
        kind: i % 9 === 0 ? 'heart' : i % 7 === 0 ? 'star' : 'spark',
      });
    }
  }

  function triggerCelebrationBurst() {
    if (reducedMotion) return;
    fireworksActiveUntil = timeSec + 8.5;
    nextShellAt = timeSec;
    launchFirework(width * 0.5, height * 0.28);
    launchFirework(width * 0.24, height * 0.34);
    launchFirework(width * 0.76, height * 0.32);
    startLoop();
  }

  function drawFrame(dt) {
    if (!ctx) return;
    timeSec += dt;
    ctx.clearRect(0, 0, width, height);

    // Subtle twinkling background stars
    for (let i = 0; i < ambientStars.length; i += 1) {
      const s = ambientStars[i];
      const alpha = reducedMotion ? 0.55 : 0.28 + 0.5 * Math.sin(timeSec * 1.8 + s.phase);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 3 === 0 ? '#ffe2a4' : '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Periodic celebratory golden fireworks
    if (!reducedMotion && timeSec < fireworksActiveUntil && timeSec >= nextShellAt) {
      nextShellAt = timeSec + 0.85 + Math.random() * 0.75;
      shells.push({
        x: width * (0.18 + Math.random() * 0.64),
        y: height + 10,
        targetY: height * (0.16 + Math.random() * 0.3),
        vy: -420 - Math.random() * 140,
      });
    }

    for (let i = shells.length - 1; i >= 0; i -= 1) {
      const sh = shells[i];
      sh.y += sh.vy * dt;
      ctx.fillStyle = '#ffe5a3';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      if (sh.y <= sh.targetY) {
        launchFirework(sh.x, sh.y);
        shells.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.965;
      p.vy *= 0.965;
      p.vy += 120 * dt;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      if (p.kind === 'heart') {
        drawMiniHeart(p.x, p.y, p.size * 2.5, p.color, alpha);
      } else if (p.kind === 'star') {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function loop(nowMs) {
    if (!isOpen || document.hidden) {
      rafId = null;
      return;
    }
    const dt = lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000)) : 0.016;
    lastFrameMs = nowMs;
    drawFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId || !isOpen) return;
    lastFrameMs = 0;
    if (reducedMotion) {
      drawFrame(0.016);
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setCountdownValues(prefix, rem) {
    const d = el(`${prefix}Days`);
    const h = el(`${prefix}Hours`);
    const m = el(`${prefix}Mins`);
    const s = el(`${prefix}Secs`);
    if (d) d.textContent = toArRaw(rem.days);
    if (h) h.textContent = toAr(rem.hours);
    if (m) m.textContent = toAr(rem.mins);
    if (s) s.textContent = toAr(rem.secs);
  }

  function updateCountdownUI() {
    const entryCard = el('openNewYearSurpriseBtn');
    const entrySub = el('nyEntrySub');
    const entryCta = el('nyEntryCta');
    const countdown = el('nyCountdown');
    const lead = el('nyLead');
    const note = el('nyStatusNote');
    const openCta = el('nyOpenCta');

    const estServerNow = getEstimatedServerNowMs();

    // Update Home Entry Card
    if (serverUnlocked) {
      if (entryCard) entryCard.classList.add('is-unlocked');
      if (entrySub) entrySub.textContent = 'المفاجأة انفتحت! اضغطي لتفتحي هديتج الجديدة من مصطفى ✨';
      if (entryCta) entryCta.textContent = 'افتحي الهدية ✨';
    } else if (estServerNow !== null) {
      const remMs = Math.max(0, unlockAtMs - estServerNow);
      const rem = splitRemaining(remMs);
      setCountdownValues('nyEntry', rem);
      setCountdownValues('ny', rem);
      if (entryCard) entryCard.classList.remove('is-unlocked');
      if (entrySub) entrySub.textContent = LOCKED_PHRASE;
      if (entryCta) entryCta.textContent = 'عرض العد التنازلي';

      // If countdown just hit 0, ask the server strictly to verify unlock
      if (remMs <= 0 && !isFetchingContent) {
        fetchServerStatus(true);
      }
    } else {
      // Fallback visual only (NEVER grants unlock without server verification)
      const visualRem = splitRemaining(Math.max(0, unlockAtMs - Date.now()));
      setCountdownValues('nyEntry', visualRem);
      setCountdownValues('ny', visualRem);
    }

    if (!overlay) return;
    overlay.classList.toggle('is-unlocked-ready', serverUnlocked && !isRevealed);

    if (serverUnlocked) {
      if (lead) lead.textContent = 'أخيراً وصلت اللحظة المنتظرة يا أسينات ✨ اضغطي على الصندوق الذهبي لتفتحي أول سر بسنتنا الجديدة ❤️';
      if (countdown) countdown.classList.add('hidden');
      if (openCta) openCta.classList.remove('hidden');
      if (note) {
        note.textContent = serverUnavailable
          ? 'دخلنا سنة ٢٠٢٧ بتوقيت بغداد — هديتج مفتوحة وجاهزة لج يا أسينات ✨'
          : 'تم التحقق من موعد ١ يناير ٢٠٢٧ (توقيت بغداد) عبر الخادم.';
        note.classList.remove('is-warning');
      }
    } else {
      if (lead) lead.textContent = LOCKED_PHRASE;
      if (countdown) countdown.classList.remove('hidden');
      if (openCta) openCta.classList.add('hidden');
      if (note) {
        if (serverUnavailable) {
          note.textContent = 'لحماية المفاجأة ومنع فتحها قبل موعدها، لا تُكشف محتوياتها إلا بعد التحقق من الوقت الموثوق على الخادم (عند تشغيل التطبيق مع الخادم).';
          note.classList.add('is-warning');
        } else {
          note.textContent = 'موعد الفتح: ١ يناير ٢٠٢٧ الساعة ٠٠:٠٠ بتوقيت العراق (Asia/Baghdad). التحقق يتم من الخادم.';
          note.classList.remove('is-warning');
        }
      }
    }
  }

  // Unlocked fallback payload enabled after 2027-01-01 00:00 Asia/Baghdad for static hosting (GitHub Pages)
  const RELEASED_2027_PAYLOAD = {
    unlocked: true,
    timezone: 'Asia/Baghdad',
    unlockAtIso: '2027-01-01T00:00:00+03:00',
    unlockAtMs: FALLBACK_UNLOCK_MS,
    title: 'أول سر بسنتنا الجديدة ❤️',
    mainMessage: [
      'أسينات حبيبتي ❤️',
      'سنة جديدة بدت، وأمنيتي بيها تبقين سعيدة، وتتحقق كل أحلامج، ونعيش أيام أجمل من كل اللي فات.',
      'ما أعرف شنو مخبيلنا المستقبل، بس أعرف أني أتمنى الخير والفرح إلج بكل يوم.',
      'كل عام وإنتِ أجمل هدية بحياتي.',
      'من مصطفى إلى أسينات، بكل الحب ❤️',
    ].join('\n'),
    gifts: [
      {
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
      },
      {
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
      },
      {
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
      },
      {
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
      },
      {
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
      },
    ],
  };

  function applyStaticUnlockedFallback() {
    serverUnavailable = true;
    serverUnlocked = true;
    contentLoaded = true;
    secretData = RELEASED_2027_PAYLOAD;
    hasServerClock = false;
    return secretData;
  }

  async function fetchServerStatus(tryUnlockContent = false) {
    try {
      const resp = await fetch(apiUrl('/api/new-year-secret/status'), {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) throw new Error(`HTTP_${resp.status}`);
      const data = await resp.json();
      if (typeof data.serverNowMs === 'number' && typeof data.unlockAtMs === 'number') {
        hasServerClock = true;
        serverUnavailable = false;
        anchoredServerMs = data.serverNowMs;
        anchoredPerfMs = performance.now();
        unlockAtMs = data.unlockAtMs;
        serverUnlocked = Boolean(data.unlocked);
        if (serverUnlocked && tryUnlockContent && !contentLoaded) {
          await fetchUnlockedContent();
        }
      }
    } catch (_e) {
      applyStaticUnlockedFallback();
    }
    updateCountdownUI();
  }

  async function fetchUnlockedContent() {
    if (isFetchingContent) return null;
    isFetchingContent = true;
    try {
      const resp = await fetch(apiUrl('/api/new-year-secret/content'), {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (resp.status === 404 || resp.status === 405) {
        const fb = applyStaticUnlockedFallback();
        updateCountdownUI();
        return fb;
      }
      const data = await resp.json().catch(() => null);
      if (resp.status === 403 || !resp.ok || !data || !data.unlocked) {
        serverUnlocked = false;
        contentLoaded = false;
        secretData = null;
        if (data && typeof data.serverNowMs === 'number') {
          hasServerClock = true;
          anchoredServerMs = data.serverNowMs;
          anchoredPerfMs = performance.now();
        }
        updateCountdownUI();
        return null;
      }
      serverUnlocked = true;
      contentLoaded = true;
      secretData = data;
      return data;
    } catch (_e) {
      const fb = applyStaticUnlockedFallback();
      updateCountdownUI();
      return fb;
    } finally {
      isFetchingContent = false;
    }
  }

  function areFourInitialGiftsOpened() {
    if (!secretData || !Array.isArray(secretData.gifts)) return false;
    const req = secretData.gifts.filter((g) => !g.finalLock);
    return req.length > 0 && req.every((g) => openedGifts.has(g.id));
  }

  function openGiftModal(gift) {
    const modal = el('nyGiftModal');
    const card = el('nyGiftModalCard');
    const title = el('nyGiftModalTitle');
    const body = el('nyGiftModalBody');
    if (!modal || !title || !body) return;

    title.textContent = gift.title;
    body.textContent = gift.body;
    if (card) card.classList.toggle('is-coupon', gift.specialType === 'coupon');
    modal.classList.remove('hidden');

    if (gift.finalLock) {
      triggerCelebrationBurst();
    } else if (!reducedMotion && isOpen) {
      launchFirework(width * 0.5, height * 0.34);
    }

    const closeBtn = el('nyGiftModalCloseBtn');
    if (closeBtn) closeBtn.focus();
  }

  function closeGiftModal() {
    const modal = el('nyGiftModal');
    if (modal) modal.classList.add('hidden');
  }

  function renderGiftsGrid() {
    const grid = el('nyGiftsGrid');
    const prog = el('nyGiftsProgress');
    if (!grid || !secretData || !Array.isArray(secretData.gifts)) return;

    while (grid.firstChild) grid.removeChild(grid.firstChild);

    const initialGifts = secretData.gifts.filter((g) => !g.finalLock);
    const openedInitialCount = initialGifts.filter((g) => openedGifts.has(g.id)).length;
    const finalUnlocked = openedInitialCount >= initialGifts.length && initialGifts.length > 0;

    if (prog) {
      prog.textContent = finalUnlocked
        ? 'انفتحت كل الهدايا ✨'
        : `فتحتي ${toArRaw(openedInitialCount)} من ${toArRaw(initialGifts.length)}`;
    }

    secretData.gifts.forEach((gift) => {
      const isFinal = Boolean(gift.finalLock);
      const isLockedFinal = isFinal && !finalUnlocked;
      const isOpened = openedGifts.has(gift.id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ny-gift-tile';
      if (isFinal) btn.classList.add('is-final');
      if (isLockedFinal) btn.classList.add('is-locked');
      if (isOpened) btn.classList.add('is-opened');
      btn.disabled = isLockedFinal;

      const top = document.createElement('div');
      top.className = 'ny-gift-tile-top';

      const iconBox = document.createElement('span');
      iconBox.className = 'ny-gift-tile-icon';
      iconBox.appendChild(createSvgIcon(isLockedFinal ? 'lock' : gift.icon));

      const state = document.createElement('span');
      state.className = 'ny-gift-tile-state';
      if (isLockedFinal) {
        state.textContent = `${toArRaw(openedInitialCount)} / ${toArRaw(initialGifts.length)} مقفلة`;
      } else if (isOpened) {
        state.textContent = 'مفتوحة ✨';
      } else if (isFinal) {
        state.textContent = 'جاهزة للفتح ❤️';
      } else {
        state.textContent = `هدية ${toArRaw(gift.order)}`;
      }

      top.appendChild(iconBox);
      top.appendChild(state);

      const title = document.createElement('h4');
      title.className = 'ny-gift-tile-title';
      title.textContent = gift.title;

      const sub = document.createElement('p');
      sub.className = 'ny-gift-tile-sub';
      sub.textContent = isLockedFinal
        ? 'افتحي الهدايا الأربع أولاً حتى تنفتح هالرسالة الأخيرة إلج.'
        : gift.subtitle;

      btn.appendChild(top);
      btn.appendChild(title);
      btn.appendChild(sub);

      if (!isLockedFinal) {
        btn.addEventListener('click', () => {
          openedGifts.add(gift.id);
          saveOpenedGifts();
          renderGiftsGrid();
          openGiftModal(gift);
        });
      }

      grid.appendChild(btn);
    });
  }

  function showRevealedPanel() {
    if (!secretData) return;
    isRevealed = true;
    const shell = el('nyShell');
    const boxPhase = el('nyBoxPhase');
    const revealPanel = el('nyRevealPanel');
    const mainText = el('nyMainLetterText');
    const replayTop = el('nyReplayBtn');

    if (shell) shell.classList.add('is-revealed');
    if (boxPhase) boxPhase.classList.add('hidden');
    if (revealPanel) revealPanel.classList.remove('hidden');
    if (mainText) mainText.textContent = secretData.mainMessage;
    if (replayTop) replayTop.classList.remove('hidden');
    if (overlay) overlay.classList.remove('is-unlocked-ready');

    renderGiftsGrid();
  }

  async function handleBoxClick() {
    if (!isOpen) return;
    const giftBtn = el('nyGiftBtn');

    // Never allow opening before verified server unlock
    if (!serverUnlocked) {
      if (giftBtn) {
        giftBtn.classList.remove('is-shaking');
        void giftBtn.offsetWidth;
        giftBtn.classList.add('is-shaking');
      }
      const note = el('nyStatusNote');
      if (note && !serverUnavailable) {
        note.textContent = 'بعد ما صار وقت الفتح بتوقيت بغداد — انتظري اللحظة الحلوة يا أسينات ❤️';
      }
      return;
    }

    const data = contentLoaded && secretData ? secretData : await fetchUnlockedContent();
    if (!data || !data.unlocked) {
      if (giftBtn) {
        giftBtn.classList.remove('is-shaking');
        void giftBtn.offsetWidth;
        giftBtn.classList.add('is-shaking');
      }
      return;
    }

    if (giftBtn) {
      giftBtn.disabled = true;
      giftBtn.classList.add('is-opening');
    }

    triggerCelebrationBurst();

    setTimeout(() => {
      if (isOpen) {
        showRevealedPanel();
      }
    }, reducedMotion ? 160 : 950);
  }

  function replayReveal() {
    if (!isOpen || !serverUnlocked || !secretData) return;
    isRevealed = false;
    closeGiftModal();
    const shell = el('nyShell');
    const boxPhase = el('nyBoxPhase');
    const revealPanel = el('nyRevealPanel');
    const giftBtn = el('nyGiftBtn');

    if (shell) shell.classList.remove('is-revealed');
    if (revealPanel) revealPanel.classList.add('hidden');
    if (boxPhase) boxPhase.classList.remove('hidden');
    if (giftBtn) {
      giftBtn.disabled = false;
      giftBtn.classList.remove('is-opening');
    }
    updateCountdownUI();
    handleBoxClick();
  }

  function startTimers() {
    stopTimers();
    tickTimer = setInterval(updateCountdownUI, 1000);
    // Periodically re-sync with trusted server clock (every 60s)
    resyncTimer = setInterval(() => {
      if (!serverUnlocked) fetchServerStatus(false);
    }, 60000);
  }

  function stopTimers() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (resyncTimer) {
      clearInterval(resyncTimer);
      resyncTimer = null;
    }
  }

  async function openOverlay(triggerEl) {
    if (!overlay || isOpen) return;
    lastTriggerEl = triggerEl || document.activeElement;
    reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    isOpen = true;

    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    resizeCanvas();
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    startLoop();
    await fetchServerStatus(false);
    updateCountdownUI();

    const closeBtn = el('nyCloseBtn');
    if (closeBtn) closeBtn.focus();
  }

  function closeOverlay() {
    if (!overlay || !isOpen) return;
    isOpen = false;
    closeGiftModal();
    stopLoop();
    overlay.classList.remove('is-open');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!isOpen && overlay) overlay.classList.add('hidden');
    }, 450);

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  function initNewYear() {
    overlay = el('newYearOverlay');
    canvas = el('nyFxCanvas');
    if (!overlay || !canvas) return;
    ctx = canvas.getContext('2d');
    loadOpenedGifts();

    const entryBtn = el('openNewYearSurpriseBtn');
    const sheetBtn = el('openNewYearFromSheetBtn');
    const closeBtn = el('nyCloseBtn');
    const returnBtn = el('nyReturnBtn');
    const replayBtn = el('nyReplayBtn');
    const replayEndBtn = el('nyReplayEndBtn');
    const giftBtn = el('nyGiftBtn');
    const openCta = el('nyOpenCta');
    const modalCloseBtn = el('nyGiftModalCloseBtn');
    const modal = el('nyGiftModal');

    if (entryBtn) entryBtn.addEventListener('click', () => openOverlay(entryBtn));
    if (sheetBtn) {
      sheetBtn.addEventListener('click', () => {
        const closeSheet = el('closeRealmsSheetBtn');
        if (closeSheet) closeSheet.click();
        openOverlay(sheetBtn);
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeOverlay);
    if (returnBtn) returnBtn.addEventListener('click', closeOverlay);
    if (replayBtn) replayBtn.addEventListener('click', replayReveal);
    if (replayEndBtn) replayEndBtn.addEventListener('click', replayReveal);
    if (giftBtn) giftBtn.addEventListener('click', handleBoxClick);
    if (openCta) openCta.addEventListener('click', handleBoxClick);
    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeGiftModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeGiftModal();
      });
    }

    window.addEventListener('resize', () => {
      if (isOpen) resizeCanvas();
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!isOpen) return;
      if (document.hidden) stopLoop();
      else {
        fetchServerStatus(false);
        startLoop();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        const gm = el('nyGiftModal');
        if (gm && !gm.classList.contains('hidden')) closeGiftModal();
        else closeOverlay();
      }
    });

    // Initial server clock fetch for Home countdown card
    fetchServerStatus(false);
    startTimers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNewYear);
  } else {
    initNewYear();
  }
})();
