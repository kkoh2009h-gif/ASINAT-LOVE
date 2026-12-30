/* ASINAT WORLD — Cinematic Surprise Experience: «إلى أسينات، من عالم مصطفى ❤️»
 * - Lightweight perspective 3D galaxy + starfield on Canvas 2D (0% CPU when closed)
 * - 4 smooth scenes: Galaxy Name -> 3D Golden Envelope -> Typewriter Love Letter -> Finale
 * - Optional background audio (never autoplays — explicit toggle button)
 * - Zero external dependencies, zero innerHTML, full prefers-reduced-motion support
 */

(() => {
  'use strict';

  const LETTER_TEXT = [
    'إلى أسينات...',
    'يمكن العالم بيه ملايين النجوم، بس إنتِ النجمة اللي اختارها گلبي.',
    'سويت لج عالم، مو حتى تشوفين جماله، بل حتى تعرفين شگد إنتِ غالية عندي.',
    'وكل زاوية بهذا العالم تحمل إلج رسالة حب واهتمام.',
    'من يوم 10 ديسمبر 2026 بدأت حكايتنا، وأتمنى تبقى أيامنا مليانة فرح ومحبة.',
    'من مصطفى إلى أسينات، بكل الحب ❤️',
  ].join('\n');

  const AUDIO_SRC = './public/audio/asinat-song.m4a';

  let overlay = null;
  let canvas = null;
  let ctx = null;
  let audioEl = null;
  let lastTriggerEl = null;

  let isOpen = false;
  let currentScene = 0;
  let rafId = null;
  let sceneTimers = [];
  let typeTimer = null;
  let typedIndex = 0;
  let isTyping = false;
  let envelopeOpening = false;
  let reducedMotion = false;

  // 3D galaxy engine state
  let width = 1;
  let height = 1;
  let dpr = 1;
  let stars = [];
  let dust = [];
  let shooters = [];
  let bursts = [];
  let parallaxX = 0;
  let parallaxY = 0;
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let timeSec = 0;
  let lastFrameMs = 0;
  let nextShooterAt = 3.5;

  function el(id) {
    return document.getElementById(id);
  }

  function clearSceneTimers() {
    for (const id of sceneTimers) clearTimeout(id);
    sceneTimers = [];
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    sceneTimers.push(id);
    return id;
  }

  function stopTypewriter() {
    if (typeTimer) {
      clearTimeout(typeTimer);
      typeTimer = null;
    }
    isTyping = false;
  }

  function checkReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function buildGalaxyData() {
    const isMobile = width < 700;
    const starCount = isMobile ? 140 : 280;
    const dustCount = isMobile ? 75 : 150;

    stars = [];
    const starPalette = ['#ffffff', '#fff2d2', '#ffd8e8', '#cde4ff', '#ffe29e'];
    for (let i = 0; i < starCount; i += 1) {
      stars.push({
        x: (Math.random() - 0.5) * 2.2,
        y: (Math.random() - 0.5) * 2.0,
        z: Math.random() * 1.6 + 0.12,
        speed: 0.032 + Math.random() * 0.07,
        size: 0.7 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        color: starPalette[i % starPalette.length],
      });
    }

    // Spiral galaxy disk dust (3 soft arms tilted slightly for cinematic depth)
    dust = [];
    const dustPalette = [
      'rgba(255, 224, 152, ',
      'rgba(232, 146, 186, ',
      'rgba(148, 178, 255, ',
      'rgba(255, 245, 225, ',
    ];
    const arms = 3;
    for (let i = 0; i < dustCount; i += 1) {
      const arm = i % arms;
      const radius = Math.pow(Math.random(), 0.72) * 0.92;
      const spin = radius * 4.4;
      const armAngle = (arm * Math.PI * 2) / arms;
      const spread = (Math.random() - 0.5) * (0.42 + radius * 0.35);
      dust.push({
        radius,
        angle: armAngle + spin + spread,
        zOffset: (Math.random() - 0.5) * 0.14,
        size: 1.0 + Math.random() * 2.6,
        alpha: 0.14 + Math.random() * 0.44,
        colorPrefix: dustPalette[i % dustPalette.length],
      });
    }

    shooters = [];
    bursts = [];
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildGalaxyData();
  }

  function spawnBurst(cx, cy, count, includeHearts) {
    if (reducedMotion) return;
    const colors = ['#ffe5a3', '#fff6dc', '#f5b1cf', '#ffcf7d', '#ffffff'];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 55 + Math.random() * 220;
      bursts.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (includeHearts ? 40 : 0),
        life: 0,
        maxLife: 1.1 + Math.random() * 1.1,
        size: 1.8 + Math.random() * 3.2,
        color: colors[i % colors.length],
        heart: Boolean(includeHearts && i % 6 === 0),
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

  function drawFrame(dt) {
    if (!ctx) return;
    timeSec += dt;

    // Smooth camera parallax
    parallaxX += (targetParallaxX - parallaxX) * Math.min(1, dt * 2.5);
    parallaxY += (targetParallaxY - parallaxY) * Math.min(1, dt * 2.5);

    // Deep cosmic backdrop gradient
    const bgGrad = ctx.createRadialGradient(
      width * 0.5 + parallaxX * 18,
      height * 0.47 + parallaxY * 14,
      20,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78,
    );
    bgGrad.addColorStop(0, '#1c1030');
    bgGrad.addColorStop(0.32, '#0d0920');
    bgGrad.addColorStop(0.68, '#050410');
    bgGrad.addColorStop(1, '#010104');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.5 + parallaxX * 26;
    const cy = height * 0.48 + parallaxY * 20;
    const scale = Math.min(width, height) * 0.56;

    // Soft rotating nebula clouds
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const nebulaAngle = reducedMotion ? 0.2 : timeSec * 0.045;
    const n1x = cx + Math.cos(nebulaAngle) * scale * 0.26;
    const n1y = cy + Math.sin(nebulaAngle) * scale * 0.14;
    const n1 = ctx.createRadialGradient(n1x, n1y, 10, n1x, n1y, scale * 0.92);
    n1.addColorStop(0, 'rgba(208, 92, 146, 0.16)');
    n1.addColorStop(0.45, 'rgba(92, 74, 184, 0.09)');
    n1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = n1;
    ctx.fillRect(0, 0, width, height);

    const n2x = cx - Math.cos(nebulaAngle * 0.8) * scale * 0.28;
    const n2y = cy - Math.sin(nebulaAngle * 0.8) * scale * 0.16;
    const n2 = ctx.createRadialGradient(n2x, n2y, 10, n2x, n2y, scale * 0.85);
    n2.addColorStop(0, 'rgba(235, 180, 96, 0.14)');
    n2.addColorStop(0.5, 'rgba(66, 118, 210, 0.07)');
    n2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = n2;
    ctx.fillRect(0, 0, width, height);

    // Core galactic glow
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 0.55);
    core.addColorStop(0, 'rgba(255, 224, 162, 0.18)');
    core.addColorStop(0.35, 'rgba(220, 128, 174, 0.08)');
    core.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Tilted rotating 3D spiral galaxy dust
    const galaxySpin = reducedMotion ? 0 : timeSec * 0.07;
    const tiltCos = 0.44;
    for (let i = 0; i < dust.length; i += 1) {
      const p = dust[i];
      const ang = p.angle + galaxySpin;
      const gx = Math.cos(ang) * p.radius;
      const gy = Math.sin(ang) * p.radius * tiltCos + p.zOffset;
      const depth = 1 + Math.sin(ang) * p.radius * 0.25;
      const sx = cx + gx * scale;
      const sy = cy + gy * scale;
      const twinkle = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(timeSec * 1.4 + i);
      ctx.fillStyle = `${p.colorPrefix}${(p.alpha * twinkle).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * depth * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Perspective 3D deep-space stars drifting slowly toward viewer
    const focal = Math.min(width, height) * 0.72;
    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      if (!reducedMotion) {
        s.z -= s.speed * dt;
        if (s.z <= 0.08) {
          s.x = (Math.random() - 0.5) * 2.2;
          s.y = (Math.random() - 0.5) * 2.0;
          s.z = 1.65;
        }
      }
      const invZ = 1 / s.z;
      const sx = cx + s.x * invZ * focal * 0.58;
      const sy = cy + s.y * invZ * focal * 0.58;
      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

      const twinkle = reducedMotion ? 0.85 : 0.55 + 0.45 * Math.sin(timeSec * 2.1 + s.phase);
      const r = Math.min(3.4, s.size * invZ * 0.62);
      const alpha = Math.min(0.95, (1.7 - s.z) * 0.65 * twinkle);

      ctx.globalAlpha = Math.max(0.08, alpha);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      if (r > 1.75) {
        ctx.globalAlpha = alpha * 0.25;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Occasional gentle shooting star
    if (!reducedMotion) {
      if (timeSec >= nextShooterAt) {
        nextShooterAt = timeSec + 4.5 + Math.random() * 5.5;
        shooters.push({
          x: Math.random() * width * 0.85 + width * 0.1,
          y: Math.random() * height * 0.35,
          vx: -260 - Math.random() * 140,
          vy: 120 + Math.random() * 80,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.45,
        });
      }
      for (let i = shooters.length - 1; i >= 0; i -= 1) {
        const sh = shooters[i];
        sh.life += dt;
        if (sh.life >= sh.maxLife) {
          shooters.splice(i, 1);
          continue;
        }
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        const p = 1 - sh.life / sh.maxLife;
        const tx = sh.x - sh.vx * 0.18;
        const ty = sh.y - sh.vy * 0.18;
        const grad = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
        grad.addColorStop(0, `rgba(255, 240, 200, ${(p * 0.9).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 240, 200, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    }

    // Golden particle / heart bursts
    for (let i = bursts.length - 1; i >= 0; i -= 1) {
      const b = bursts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        bursts.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.97;
      b.vy *= 0.97;
      b.vy += 28 * dt;
      const alpha = Math.max(0, 1 - b.life / b.maxLife);
      if (b.heart) {
        drawMiniHeart(b.x, b.y, b.size * 2.4, b.color, alpha);
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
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

  function populateFinaleAura() {
    const aura = el('cinemaFinaleAura');
    if (!aura || aura.childElementCount > 0) return;
    const glyphs = ['❤️', '✨', '⭐', '💛', '✧', '♥'];
    const count = window.innerWidth < 640 ? 14 : 22;
    for (let i = 0; i < count; i += 1) {
      const span = document.createElement('span');
      span.className = 'cinema-float-glyph';
      span.textContent = glyphs[i % glyphs.length];
      span.style.left = `${4 + (i * 92) / count + (Math.random() * 4 - 2)}%`;
      span.style.setProperty('--glyph-size', `${14 + Math.random() * 14}px`);
      span.style.setProperty('--glyph-dur', `${6.2 + Math.random() * 4.8}s`);
      span.style.setProperty('--glyph-delay', `${Math.random() * 5.2}s`);
      span.style.setProperty('--glyph-drift', `${(Math.random() > 0.5 ? 1 : -1) * (12 + Math.random() * 24)}px`);
      span.style.setProperty('--glyph-alpha', (0.48 + Math.random() * 0.42).toFixed(2));
      aura.appendChild(span);
    }
  }

  function updateSceneDots(sceneNum) {
    const dots = overlay.querySelectorAll('.cinema-dot');
    dots.forEach((dot) => {
      const target = Number(dot.getAttribute('data-cinema-dot'));
      dot.classList.toggle('is-active', target === sceneNum);
      dot.setAttribute('aria-current', target === sceneNum ? 'true' : 'false');
    });
  }

  function showSceneElements(sceneNum) {
    const s1 = el('cinemaScene1');
    const s2 = el('cinemaScene2');
    const s3 = el('cinemaScene3');
    const finaleFooter = el('cinemaFinaleFooter');
    const skipBtn = el('cinemaSkipTypeBtn');
    const caret = el('cinemaCaret');

    if (s1) s1.classList.toggle('is-active', sceneNum === 1);
    if (s2) s2.classList.toggle('is-active', sceneNum === 2);
    if (s3) s3.classList.toggle('is-active', sceneNum === 3 || sceneNum === 4);

    if (finaleFooter) {
      finaleFooter.classList.toggle('is-visible', sceneNum === 4);
    }
    if (sceneNum !== 3 && skipBtn) {
      skipBtn.classList.add('hidden');
    }
    if (sceneNum === 4 && caret) {
      caret.classList.add('hidden');
    }
  }

  function finishLetterToFinale() {
    stopTypewriter();
    const textEl = el('cinemaLetterText');
    const caret = el('cinemaCaret');
    const skipBtn = el('cinemaSkipTypeBtn');
    if (textEl) textEl.textContent = LETTER_TEXT;
    if (caret) caret.classList.add('hidden');
    if (skipBtn) skipBtn.classList.add('hidden');

    currentScene = 4;
    overlay.setAttribute('data-scene', '4');
    showSceneElements(4);
    updateSceneDots(4);
    populateFinaleAura();
    spawnBurst(width * 0.5, height * 0.36, 42, true);
    schedule(() => {
      if (isOpen && currentScene === 4) {
        spawnBurst(width * 0.25, height * 0.45, 22, true);
        spawnBurst(width * 0.75, height * 0.42, 22, true);
      }
    }, 950);
  }

  function runTypewriter() {
    stopTypewriter();
    const textEl = el('cinemaLetterText');
    const caret = el('cinemaCaret');
    const skipBtn = el('cinemaSkipTypeBtn');
    if (!textEl) return;

    if (reducedMotion) {
      textEl.textContent = LETTER_TEXT;
      finishLetterToFinale();
      return;
    }

    typedIndex = 0;
    isTyping = true;
    textEl.textContent = '';
    if (caret) caret.classList.remove('hidden');
    if (skipBtn) skipBtn.classList.remove('hidden');

    const step = () => {
      if (!isOpen || !isTyping) return;
      typedIndex += 1;
      textEl.textContent = LETTER_TEXT.slice(0, typedIndex);

      const card = el('cinemaLetterCard');
      if (card) {
        card.scrollTop = card.scrollHeight;
      }

      if (typedIndex >= LETTER_TEXT.length) {
        isTyping = false;
        if (skipBtn) skipBtn.classList.add('hidden');
        schedule(() => {
          if (isOpen && currentScene === 3) finishLetterToFinale();
        }, 900);
        return;
      }

      const ch = LETTER_TEXT[typedIndex - 1];
      let delay = 44;
      if (ch === '\n') delay = 360;
      else if (ch === '.' || ch === '،') delay = 140;
      typeTimer = setTimeout(step, delay);
    };

    typeTimer = setTimeout(step, 420);
  }

  function goToScene(sceneNum) {
    if (!overlay || !isOpen) return;
    clearSceneTimers();
    stopTypewriter();
    currentScene = sceneNum;
    overlay.setAttribute('data-scene', String(sceneNum));
    updateSceneDots(sceneNum);
    showSceneElements(sceneNum);

    if (sceneNum === 1) {
      envelopeOpening = false;
      const envBtn = el('cinemaEnvelopeBtn');
      if (envBtn) envBtn.classList.remove('is-opening');
      const letterText = el('cinemaLetterText');
      if (letterText) letterText.textContent = '';

      schedule(() => {
        if (isOpen && currentScene === 1) {
          spawnBurst(width * 0.5, height * 0.45, 28, false);
        }
      }, 900);

      // Gentle auto-advance into Scene 2 after enjoying the galaxy name
      schedule(() => {
        if (isOpen && currentScene === 1) {
          goToScene(2);
        }
      }, reducedMotion ? 3600 : 6200);
    } else if (sceneNum === 2) {
      envelopeOpening = false;
      const envBtn = el('cinemaEnvelopeBtn');
      if (envBtn) {
        envBtn.classList.remove('is-opening');
        envBtn.disabled = false;
      }
    } else if (sceneNum === 3) {
      runTypewriter();
    } else if (sceneNum === 4) {
      finishLetterToFinale();
    }
  }

  function handleEnvelopeOpen() {
    if (!isOpen || envelopeOpening || currentScene !== 2) return;
    envelopeOpening = true;
    const envBtn = el('cinemaEnvelopeBtn');
    if (envBtn) {
      envBtn.classList.add('is-opening');
      envBtn.disabled = true;
      const rect = envBtn.getBoundingClientRect();
      spawnBurst(rect.left + rect.width / 2, rect.top + rect.height * 0.4, 46, true);
    }
    schedule(() => {
      if (isOpen && currentScene === 2) {
        goToScene(3);
      }
    }, reducedMotion ? 350 : 1250);
  }

  function ensureAudio() {
    if (audioEl) return audioEl;
    audioEl = new Audio(AUDIO_SRC);
    audioEl.loop = true;
    audioEl.volume = 0.55;
    audioEl.preload = 'none';
    audioEl.addEventListener('play', syncMusicButton);
    audioEl.addEventListener('pause', syncMusicButton);
    return audioEl;
  }

  function syncMusicButton() {
    const btn = el('cinemaMusicBtn');
    if (!btn) return;
    const playing = Boolean(audioEl && !audioEl.paused && !audioEl.ended);
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.setAttribute('aria-label', playing ? 'إيقاف الموسيقى' : 'تشغيل موسيقى خلفية');
    const lbl = btn.querySelector('.cinema-hud-label');
    if (lbl) lbl.textContent = playing ? 'إيقاف الموسيقى' : 'موسيقى';
  }

  function pauseCinemaMusic() {
    if (audioEl && !audioEl.paused) {
      audioEl.pause();
    }
    syncMusicButton();
  }

  function toggleCinemaMusic() {
    const a = ensureAudio();
    if (a.paused || a.ended) {
      // Pause site's gifted song player if currently playing so two tracks never overlap
      const roomAudio = el('specialSongAudio');
      if (roomAudio && !roomAudio.paused) roomAudio.pause();
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          syncMusicButton();
        });
      }
    } else {
      a.pause();
    }
    syncMusicButton();
  }

  function openCinema(triggerEl) {
    if (!overlay || isOpen) return;
    lastTriggerEl = triggerEl || document.activeElement;
    reducedMotion = checkReducedMotion();
    isOpen = true;

    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    resizeCanvas();

    // Force reflow so black-to-cosmos fade plays cleanly every time
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    // Start from pure black, awaken galaxy smoothly
    overlay.classList.remove('cosmos-awake');
    schedule(() => {
      if (isOpen) overlay.classList.add('cosmos-awake');
    }, 140);

    startLoop();
    goToScene(1);

    const closeBtn = el('cinemaCloseBtn');
    if (closeBtn) closeBtn.focus();
  }

  function closeCinema() {
    if (!overlay || !isOpen) return;
    isOpen = false;
    clearSceneTimers();
    stopTypewriter();
    stopLoop();
    pauseCinemaMusic();

    overlay.classList.remove('is-open', 'cosmos-awake');
    document.body.style.overflow = '';

    setTimeout(() => {
      if (!isOpen && overlay) {
        overlay.classList.add('hidden');
        overlay.setAttribute('data-scene', '0');
      }
    }, 760);

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  function replayCinema() {
    if (!isOpen) return;
    clearSceneTimers();
    stopTypewriter();
    overlay.classList.remove('cosmos-awake');
    schedule(() => {
      if (isOpen) overlay.classList.add('cosmos-awake');
    }, 140);
    goToScene(1);
  }

  function initCinema() {
    overlay = el('cinemaOverlay');
    canvas = el('cinemaCanvas');
    if (!overlay || !canvas) return;
    ctx = canvas.getContext('2d', { alpha: false });

    const homeTrigger = el('openCinemaSurpriseBtn');
    const sheetTrigger = el('openCinemaFromSheetBtn');
    const closeBtn = el('cinemaCloseBtn');
    const returnBtn = el('cinemaReturnBtn');
    const replayTopBtn = el('cinemaReplayBtn');
    const replayEndBtn = el('cinemaReplayEndBtn');
    const musicBtn = el('cinemaMusicBtn');
    const nextFromS1Btn = el('cinemaToEnvelopeBtn');
    const envelopeBtn = el('cinemaEnvelopeBtn');
    const skipTypeBtn = el('cinemaSkipTypeBtn');

    if (homeTrigger) homeTrigger.addEventListener('click', () => openCinema(homeTrigger));
    if (sheetTrigger) {
      sheetTrigger.addEventListener('click', () => {
        const closeSheet = el('closeRealmsSheetBtn');
        if (closeSheet) closeSheet.click();
        openCinema(sheetTrigger);
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeCinema);
    if (returnBtn) returnBtn.addEventListener('click', closeCinema);
    if (replayTopBtn) replayTopBtn.addEventListener('click', replayCinema);
    if (replayEndBtn) replayEndBtn.addEventListener('click', replayCinema);
    if (musicBtn) musicBtn.addEventListener('click', toggleCinemaMusic);
    if (nextFromS1Btn) nextFromS1Btn.addEventListener('click', () => goToScene(2));
    if (envelopeBtn) envelopeBtn.addEventListener('click', handleEnvelopeOpen);
    if (skipTypeBtn) skipTypeBtn.addEventListener('click', finishLetterToFinale);

    overlay.querySelectorAll('.cinema-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const target = Number(dot.getAttribute('data-cinema-dot'));
        if (target >= 1 && target <= 4) goToScene(target);
      });
    });

    window.addEventListener('resize', () => {
      if (isOpen) resizeCanvas();
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (!isOpen || reducedMotion) return;
      targetParallaxX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetParallaxY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!isOpen) return;
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        closeCinema();
      }
    });

    syncMusicButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCinema);
  } else {
    initCinema();
  }
})();
