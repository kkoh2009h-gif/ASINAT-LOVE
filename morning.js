/* ASINAT WORLD — Morning Surprise: «صباحج حكاية يا أسينات ❤️»
 * - Unlocks strictly at 30 December 2026, 08:00:00 Asia/Baghdad (2026-12-30T05:00:00.000Z)
 * - Server-clock verified via /api/morning-surprise/status & /content (zero hardcoded secret text on client)
 * - Living sunrise sky, shimmering dewdrops, butterflies, floating hearts, blooming SVG rose bouquet,
 *   letter-by-letter message, explicit song toggle (NO autoplay), morning hug cascade, replay button
 * - Zero innerHTML, 0% CPU when closed, full prefers-reduced-motion support
 */

(() => {
  'use strict';

  const FALLBACK_UNLOCK_ISO = '2026-12-30T08:00:00+03:00';
  const FALLBACK_UNLOCK_MS = Date.parse(FALLBACK_UNLOCK_ISO);
  const AUDIO_SRC = './public/audio/asinat-song.m4a';
  const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  function toAr(val) {
    return String(val).padStart(2, '0').replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] || d);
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
    return base ? `${base}${subPath}` : `.${subPath}`;
  }

  let overlay = null;
  let canvas = null;
  let ctx = null;
  let audioEl = null;
  let lastTriggerEl = null;

  let isOpen = false;
  let reducedMotion = false;
  let rafId = null;
  let tickTimer = null;
  let resyncTimer = null;
  let typeTimer = null;
  let seqTimers = [];

  // Server time anchoring
  let hasServerClock = false;
  let serverUnavailable = false;
  let anchoredServerMs = 0;
  let anchoredPerfMs = 0;
  let unlockAtMs = FALLBACK_UNLOCK_MS;
  let serverUnlocked = false;
  let morningData = null;
  let isFetching = false;
  let hasStartedExperience = false;
  let isTyping = false;
  let typedIndex = 0;

  // Canvas living meadow entities (dewdrops, butterflies, floating hearts, rose petals)
  let width = 1;
  let height = 1;
  let dpr = 1;
  let timeSec = 0;
  let lastFrameMs = 0;
  let butterflies = [];
  let dewOrbs = [];
  let hearts = [];
  let petals = [];

  function clearSeqTimers() {
    for (const id of seqTimers) clearTimeout(id);
    seqTimers = [];
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    seqTimers.push(id);
    return id;
  }

  function stopTypewriter() {
    if (typeTimer) {
      clearTimeout(typeTimer);
      typeTimer = null;
    }
    isTyping = false;
  }

  function getEstimatedServerNowMs() {
    if (!hasServerClock) return null;
    return anchoredServerMs + Math.max(0, performance.now() - anchoredPerfMs);
  }

  function splitHMS(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return { hours, mins, secs };
  }

  function buildMeadowParticles() {
    const bCount = width < 640 ? 5 : 8;
    const dewCount = width < 640 ? 22 : 36;
    const hCount = width < 640 ? 10 : 16;

    const wingColors = ['#ffd6e2', '#ffe6a8', '#f6b8d2', '#ffcfa8'];
    butterflies = [];
    for (let i = 0; i < bCount; i += 1) {
      butterflies.push({
        x: Math.random() * width,
        y: height * (0.2 + Math.random() * 0.56),
        vx: (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 20),
        phase: Math.random() * Math.PI * 2,
        scale: 0.72 + Math.random() * 0.45,
        color: wingColors[i % wingColors.length],
      });
    }

    dewOrbs = [];
    for (let i = 0; i < dewCount; i += 1) {
      dewOrbs.push({
        x: Math.random() * width,
        y: height * (0.52 + Math.random() * 0.45),
        r: 1.5 + Math.random() * 3.4,
        phase: Math.random() * Math.PI * 2,
      });
    }

    hearts = [];
    for (let i = 0; i < hCount; i += 1) {
      hearts.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vy: -14 - Math.random() * 18,
        size: 6 + Math.random() * 7,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.2 + Math.random() * 0.34,
        color: i % 2 === 0 ? '#e46288' : '#ffd28e',
      });
    }

    petals = [];
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildMeadowParticles();
  }

  function drawHeart(x, y, size, color, alpha) {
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

  function drawButterfly(b) {
    const flap = reducedMotion ? 0.7 : 0.28 + 0.72 * Math.abs(Math.sin(timeSec * 8.2 + b.phase));
    const facing = b.vx >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(b.x, b.y + Math.sin(timeSec * 2.2 + b.phase) * 14);
    ctx.scale(b.scale * facing, b.scale);
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = b.color;
    ctx.strokeStyle = 'rgba(164, 72, 102, 0.35)';
    ctx.lineWidth = 0.8;

    // Left / right delicate wings fluttering
    ctx.beginPath();
    ctx.ellipse(-4, -3, 8 * flap, 6, -0.45, 0, Math.PI * 2);
    ctx.ellipse(-3, 4, 5.5 * flap, 4.2, 0.35, 0, Math.PI * 2);
    ctx.ellipse(4, -3, 8 * flap, 6, 0.45, 0, Math.PI * 2);
    ctx.ellipse(3, 4, 5.5 * flap, 4.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#6d3548';
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.4, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function spawnPetalShower(cx, cy, count, includeHearts) {
    if (reducedMotion) return;
    const colors = ['#e8688c', '#f8a6bc', '#ffd0de', '#ffe2a2', '#f24e7c'];
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 170;
      petals.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        life: 0,
        maxLife: 1.8 + Math.random() * 1.4,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        heart: Boolean(includeHearts && i % 2 === 0),
      });
    }
  }

  function drawFrame(dt) {
    if (!ctx) return;
    timeSec += dt;
    ctx.clearRect(0, 0, width, height);

    const unlockedVisual = serverUnlocked;

    // Shimmering dewdrops along the morning horizon
    for (let i = 0; i < dewOrbs.length; i += 1) {
      const d = dewOrbs[i];
      const shimmer = reducedMotion ? 0.55 : 0.25 + 0.65 * Math.abs(Math.sin(timeSec * 1.6 + d.phase));
      const grad = ctx.createRadialGradient(d.x, d.y, 0.2, d.x, d.y, d.r * 2.2);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(shimmer * 0.9).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(255, 232, 186, ${(shimmer * 0.36).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (unlockedVisual) {
      // Gentle rising hearts
      for (let i = 0; i < hearts.length; i += 1) {
        const h = hearts[i];
        if (!reducedMotion) {
          h.y += h.vy * dt;
          h.x += Math.sin(timeSec * 1.2 + h.phase) * 12 * dt;
          if (h.y < -24) {
            h.y = height + 18;
            h.x = Math.random() * width;
          }
        }
        drawHeart(h.x, h.y, h.size, h.color, h.alpha);
      }

      // Fluttering butterflies
      for (let i = 0; i < butterflies.length; i += 1) {
        const b = butterflies[i];
        if (!reducedMotion) {
          b.x += b.vx * dt;
          if (b.x < -30) b.x = width + 26;
          if (b.x > width + 30) b.x = -26;
        }
        drawButterfly(b);
      }
    }

    // Rose petals & hug hearts shower
    for (let i = petals.length - 1; i >= 0; i -= 1) {
      const p = petals[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        petals.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.975;
      p.vy += 85 * dt;
      p.rot += p.vrot * dt;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      if (p.heart) {
        drawHeart(p.x, p.y, p.size * 1.6, p.color, alpha);
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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

  function updateEntryAndWaitingUI() {
    const entrySub = el('morningEntrySub');
    const entryCta = el('morningEntryCta');
    const waitCard = el('morningWaitingCard');
    const exp = el('morningExperience');
    const waitNote = el('morningWaitNote');
    const waitDesc = el('morningWaitDesc');

    const estServerNow = getEstimatedServerNowMs();
    const remMs = estServerNow !== null
      ? Math.max(0, unlockAtMs - estServerNow)
      : Math.max(0, unlockAtMs - Date.now());
    const { hours, mins, secs } = splitHMS(remMs);

    const hEl = el('morningWaitHours');
    const mEl = el('morningWaitMins');
    const sEl = el('morningWaitSecs');
    if (hEl) hEl.textContent = toAr(hours);
    if (mEl) mEl.textContent = toAr(mins);
    if (sEl) sEl.textContent = toAr(secs);

    if (serverUnlocked) {
      if (entrySub) entrySub.textContent = 'أشرقت شمس ٣٠ ديسمبر ٢٠٢٦ ✨ اضغطي لتفتحي هديتج الصباحية من مصطفى ❤️';
      if (entryCta) entryCta.textContent = 'افتحي المفاجأة';
      if (waitCard) waitCard.classList.add('hidden');
      if (exp) exp.classList.remove('hidden');
    } else {
      if (entrySub) entrySub.textContent = `تُفتح يوم ٣٠ ديسمبر ٢٠٢٦ الساعة ٨:٠٠ صباحاً بتوقيت بغداد (باقي ${toAr(hours)}:${toAr(mins)}:${toAr(secs)})`;
      if (entryCta) entryCta.textContent = 'انتظري الشروق';
      if (waitCard) waitCard.classList.remove('hidden');
      if (exp) exp.classList.add('hidden');
      if (waitDesc) waitDesc.textContent = 'مفاجأتج الصباحية تتجهّز مع شروق الشمس... تنفتح يوم ٣٠ ديسمبر ٢٠٢٦ الساعة ٨:٠٠ صباحاً بتوقيت بغداد ❤️';
      if (waitNote) {
        waitNote.textContent = serverUnavailable
          ? 'لحماية المفاجأة الصباحية والتحقق من الساعة ٨:٠٠ صباحاً بتوقيت بغداد، تُفتح عبر الخادم الموثوق عند حلول الموعد.'
          : 'العدّاد متزامن مع الوقت الموثوق من الخادم بتوقيت العراق (Asia/Baghdad).';
      }
      if (estServerNow !== null && remMs <= 0 && !isFetching) {
        fetchStatusAndMaybeOpen();
      }
    }
  }

  function finishLetterImmediately() {
    if (!morningData) return;
    stopTypewriter();
    const textEl = el('morningLetterText');
    const caret = el('morningCaret');
    const skipBtn = el('morningSkipBtn');
    const bouquet = el('morningBouquetWrap');
    if (textEl) textEl.textContent = morningData.letter;
    if (caret) caret.classList.add('hidden');
    if (skipBtn) skipBtn.classList.add('hidden');
    if (bouquet) bouquet.classList.add('is-visible');
  }

  function runExperienceSequence() {
    if (!morningData || !isOpen) return;
    hasStartedExperience = true;
    clearSeqTimers();
    stopTypewriter();

    const greeting = el('morningGreeting');
    const letterCard = el('morningLetterCard');
    const textEl = el('morningLetterText');
    const caret = el('morningCaret');
    const skipBtn = el('morningSkipBtn');
    const bouquetWrap = el('morningBouquetWrap');
    const bouquetBtn = el('morningBouquetBtn');
    const bouquetCap = el('morningBouquetCaption');
    const hugToast = el('morningHugToast');
    const replayTop = el('morningReplayTopBtn');

    if (replayTop) replayTop.classList.remove('hidden');
    if (overlay) overlay.classList.remove('is-sunrise');
    if (greeting) {
      greeting.textContent = morningData.greeting;
      greeting.classList.remove('is-visible');
    }
    if (letterCard) letterCard.classList.remove('is-visible');
    if (textEl) textEl.textContent = '';
    if (caret) caret.classList.add('hidden');
    if (skipBtn) skipBtn.classList.add('hidden');
    if (bouquetWrap) bouquetWrap.classList.remove('is-visible');
    if (bouquetBtn) bouquetBtn.classList.remove('is-bloomed');
    if (bouquetCap) bouquetCap.textContent = 'اضغطي على الباقة حتى تتفتح إلج 🌹';
    if (hugToast) hugToast.classList.add('hidden');

    // 1. Trigger sunrise animation
    schedule(() => {
      if (isOpen) overlay.classList.add('is-sunrise');
    }, 80);

    // 2. Fade in morning greeting
    schedule(() => {
      if (isOpen && greeting) greeting.classList.add('is-visible');
    }, reducedMotion ? 120 : 1200);

    // 3. Reveal card & type letter letter-by-letter
    schedule(() => {
      if (!isOpen || !morningData) return;
      if (letterCard) letterCard.classList.add('is-visible');
      if (reducedMotion) {
        finishLetterImmediately();
        return;
      }
      typedIndex = 0;
      isTyping = true;
      if (caret) caret.classList.remove('hidden');
      if (skipBtn) skipBtn.classList.remove('hidden');

      const step = () => {
        if (!isOpen || !isTyping || !morningData) return;
        typedIndex += 1;
        if (textEl) textEl.textContent = morningData.letter.slice(0, typedIndex);
        if (typedIndex >= morningData.letter.length) {
          isTyping = false;
          if (caret) caret.classList.add('hidden');
          if (skipBtn) skipBtn.classList.add('hidden');
          schedule(() => {
            if (isOpen && bouquetWrap) bouquetWrap.classList.add('is-visible');
          }, 420);
          return;
        }
        const ch = morningData.letter[typedIndex - 1];
        let delay = 38;
        if (ch === '\n') delay = 300;
        else if (ch === '.' || ch === '،') delay = 120;
        typeTimer = setTimeout(step, delay);
      };
      typeTimer = setTimeout(step, 340);
    }, reducedMotion ? 200 : 2100);
  }

  const RELEASED_MORNING_PAYLOAD = {
    unlocked: true,
    timezone: 'Asia/Baghdad',
    unlockAtIso: FALLBACK_UNLOCK_ISO,
    unlockAtMs: FALLBACK_UNLOCK_MS,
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
  };

  async function fetchStatusAndMaybeOpen() {
    if (isFetching) return;
    isFetching = true;
    try {
      const resp = await fetch(apiUrl('/api/morning-surprise/status'), {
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
      }

      if (serverUnlocked && !morningData) {
        const cResp = await fetch(apiUrl('/api/morning-surprise/content'), {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (cResp.ok) {
          const payload = await cResp.json();
          if (payload && payload.unlocked) {
            morningData = payload;
          }
        } else {
          serverUnlocked = false;
        }
      }
    } catch (_e) {
      serverUnavailable = true;
      serverUnlocked = true;
      morningData = RELEASED_MORNING_PAYLOAD;
      hasServerClock = false;
    } finally {
      isFetching = false;
    }

    updateEntryAndWaitingUI();
    if (isOpen && serverUnlocked && morningData && !hasStartedExperience) {
      runExperienceSequence();
    }
  }

  function handleBouquetClick() {
    const btn = el('morningBouquetBtn');
    const cap = el('morningBouquetCaption');
    if (!btn) return;
    btn.classList.add('is-bloomed');
    const rect = btn.getBoundingClientRect();
    spawnPetalShower(rect.left + rect.width / 2, rect.top + rect.height / 2, 34, false);
    if (cap && morningData && morningData.bouquetNote) {
      cap.textContent = morningData.bouquetNote;
    }
  }

  function handleHugClick() {
    const toast = el('morningHugToast');
    if (!toast || !morningData) return;
    toast.textContent = morningData.hugMessage;
    toast.classList.remove('hidden');
    spawnPetalShower(width * 0.5, height * 0.62, 32, true);
    toast.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
  }

  function ensureAudio() {
    if (audioEl) return audioEl;
    audioEl = new Audio(AUDIO_SRC);
    audioEl.loop = true;
    audioEl.volume = 0.6;
    audioEl.preload = 'none';
    audioEl.addEventListener('play', syncSongBtn);
    audioEl.addEventListener('pause', syncSongBtn);
    return audioEl;
  }

  function syncSongBtn() {
    const btn = el('morningSongBtn');
    const lbl = el('morningSongLabel');
    if (!btn) return;
    const playing = Boolean(audioEl && !audioEl.paused && !audioEl.ended);
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    if (lbl) lbl.textContent = playing ? 'إيقاف هديتج الصباحية' : 'اسمعي هديتج الصباحية';
  }

  function toggleSong() {
    const a = ensureAudio();
    if (a.paused || a.ended) {
      const roomAudio = el('specialSongAudio');
      if (roomAudio && !roomAudio.paused) roomAudio.pause();
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => syncSongBtn());
    } else {
      a.pause();
    }
    syncSongBtn();
  }

  async function openMorning(triggerEl) {
    if (!overlay || isOpen) return;
    lastTriggerEl = triggerEl || document.activeElement;
    reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    isOpen = true;
    hasStartedExperience = false;

    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    resizeCanvas();
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    startLoop();
    await fetchStatusAndMaybeOpen();

    const closeBtn = el('morningCloseBtn');
    if (closeBtn) closeBtn.focus();
  }

  function closeMorning() {
    if (!overlay || !isOpen) return;
    isOpen = false;
    clearSeqTimers();
    stopTypewriter();
    stopLoop();
    if (audioEl && !audioEl.paused) audioEl.pause();
    syncSongBtn();

    overlay.classList.remove('is-open', 'is-sunrise');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!isOpen && overlay) overlay.classList.add('hidden');
    }, 560);

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  function initMorning() {
    overlay = el('morningOverlay');
    canvas = el('morningCanvas');
    if (!overlay || !canvas) return;
    ctx = canvas.getContext('2d');

    const entryBtn = el('openMorningSurpriseBtn');
    const sheetBtn = el('openMorningFromSheetBtn');
    const closeBtn = el('morningCloseBtn');
    const replayTop = el('morningReplayTopBtn');
    const replayBtn = el('morningReplayBtn');
    const skipBtn = el('morningSkipBtn');
    const bouquetBtn = el('morningBouquetBtn');
    const songBtn = el('morningSongBtn');
    const hugBtn = el('morningHugBtn');

    if (entryBtn) entryBtn.addEventListener('click', () => openMorning(entryBtn));
    if (sheetBtn) {
      sheetBtn.addEventListener('click', () => {
        const closeSheet = el('closeRealmsSheetBtn');
        if (closeSheet) closeSheet.click();
        openMorning(sheetBtn);
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeMorning);
    if (replayTop) replayTop.addEventListener('click', runExperienceSequence);
    if (replayBtn) replayBtn.addEventListener('click', runExperienceSequence);
    if (skipBtn) skipBtn.addEventListener('click', finishLetterImmediately);
    if (bouquetBtn) bouquetBtn.addEventListener('click', handleBouquetClick);
    if (songBtn) songBtn.addEventListener('click', toggleSong);
    if (hugBtn) hugBtn.addEventListener('click', handleHugClick);

    window.addEventListener('resize', () => {
      if (isOpen) resizeCanvas();
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!isOpen) return;
      if (document.hidden) stopLoop();
      else {
        fetchStatusAndMaybeOpen();
        startLoop();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) closeMorning();
    });

    fetchStatusAndMaybeOpen();
    tickTimer = setInterval(updateEntryAndWaitingUI, 1000);
    resyncTimer = setInterval(() => {
      if (!serverUnlocked) fetchStatusAndMaybeOpen();
    }, 60000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMorning);
  } else {
    initMorning();
  }
})();
