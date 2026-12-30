/* ASINAT WORLD — Cinematic Experience: «رسالة من بين النجوم — إلى أسينات، من عالم مصطفى ❤️»
 * - 7 fullscreen animated cosmic & fantasy landscapes (Scenes 1–6 bespoke local art + Scene 7 live falling star canvas)
 * - Seamless transition to 3D Golden Envelope (Scene 8) -> Typewriter Love Letter (Scene 9) -> Finale (Scene 10)
 * - Smooth Ken Burns motion, Canvas twinkling stars / fireflies / falling-star love letter, pointer & DeviceOrientation parallax
 * - Touch swipe + prev/next buttons + scene dots + keyboard navigation
 * - Optional background audio (never autoplays — explicit toggle button)
 * - Zero external URLs, zero innerHTML, full prefers-reduced-motion & idle-pause support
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
  const LANDSCAPE_COUNT = 7;
  const TOTAL_SCENES = 10; // 1–7 landscapes, 8 envelope, 9 typewriter letter, 10 finale

  const SCENES = [
    {
      num: 1,
      eyebrow: 'المشهد ١ · مجرة درب التبانة',
      heading: 'رسالة من بين النجوم',
      quote: 'بين كل هالنجوم، أكو نجمة وحدة اختارها گلبي... أسينات ❤️',
      sub: 'إلى أسينات، من عالم مصطفى',
      mode: 'stars',
      cta: '',
    },
    {
      num: 2,
      eyebrow: 'المشهد ٢ · سحب السديم',
      heading: '',
      quote: 'لو أگدر أهديج السما، جان خليت كل نجمة تكتب اسمج',
      sub: 'مجرة بنفسجية ووردية مضيئة باسمج وبس.',
      mode: 'nebula',
      cta: '',
    },
    {
      num: 3,
      eyebrow: 'المشهد ٣ · جبال الليل وضوء القمر',
      heading: '',
      quote: 'هدوء الليل وانعكاس القمر... كل شي حلو بهالكون يذكّرني بيج',
      sub: 'ضوء هادئ يشبه طمأنينتي من أكون وياج.',
      mode: 'moon',
      cta: '',
    },
    {
      num: 4,
      eyebrow: 'المشهد ٤ · حديقة النور الخيالية',
      heading: '',
      quote: 'هذا العالم صغير، بس الحب اللي بداخله كبير',
      sub: 'أشجار مضيئة وأزهار متوهجة تفتح كل ما تفرحين.',
      mode: 'fireflies',
      cta: '',
    },
    {
      num: 5,
      eyebrow: 'المشهد ٥ · الشفق القطبي',
      heading: '',
      quote: 'ألوان السما ترقص فوك الجبال... مثل فرحتي كل ما أحجي وياج',
      sub: 'نور أخضر وبنفسجي يشبه سحر وجودج بحياتي.',
      mode: 'aurora',
      cta: '',
    },
    {
      num: 6,
      eyebrow: 'المشهد ٦ · الجزر العائمة بين المجرات',
      heading: '',
      quote: 'كل طريق بهذا العالم ينتهي عندج',
      sub: 'وين ما أروح وسط هالكون، گلبي يرجع يدلج وحدج.',
      mode: 'islands',
      cta: '',
    },
    {
      num: 7,
      eyebrow: 'المشهد ٧ · النجمة الساقطة',
      heading: '',
      quote: 'هالنجمة جايتج من آخر هالكون... شايلة رسالة حب باسمج',
      sub: 'اضغطي بالأسفل حتى تفتحين الظرف الذهبي وتقرين رسالتج.',
      mode: 'falling_star',
      cta: 'افتحي الرسالة ✨',
    },
  ];

  const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function toArabicNum(n) {
    return String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] || d);
  }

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
  let preloadedImages = false;
  let orientationBound = false;

  // Canvas animation state
  let width = 1;
  let height = 1;
  let dpr = 1;
  let stars = [];
  let dust = [];
  let fireflies = [];
  let bursts = [];
  let shooters = [];
  let heroStar = null;
  let nextHeroStarAt = 0.6;
  let nextShooterAt = 3.2;
  let timeSec = 0;
  let lastFrameMs = 0;

  // Parallax state
  let parallaxX = 0;
  let parallaxY = 0;
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let bgParallaxEls = [];

  // Swipe state
  let touchStartX = 0;
  let touchStartY = 0;
  let touchActive = false;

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

  function preloadSceneImages() {
    if (preloadedImages) return;
    preloadedImages = true;
    const imgs = overlay.querySelectorAll('.cinema-bg-img[data-src]');
    imgs.forEach((img) => {
      const src = img.getAttribute('data-src');
      if (src && !img.getAttribute('src')) {
        img.setAttribute('src', src);
      }
    });
  }

  function buildParticles() {
    const isMobile = width < 700;
    const starCount = isMobile ? 110 : 190;
    const dustCount = isMobile ? 55 : 105;
    const flyCount = isMobile ? 24 : 42;

    const palette = ['#ffffff', '#fff2d2', '#ffd8e8', '#cde4ff', '#ffe29e'];
    stars = [];
    for (let i = 0; i < starCount; i += 1) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.6 + Math.random() * 1.9,
        depth: 0.25 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.8 + Math.random() * 2.1,
        driftX: (Math.random() - 0.5) * 4,
        driftY: (Math.random() - 0.5) * 2.6,
        color: palette[i % palette.length],
      });
    }

    // Soft rotating spiral dust for Scenes 7–10
    const dustColors = [
      'rgba(255, 224, 152, ',
      'rgba(232, 146, 186, ',
      'rgba(148, 178, 255, ',
      'rgba(255, 245, 225, ',
    ];
    dust = [];
    for (let i = 0; i < dustCount; i += 1) {
      const arm = i % 3;
      const radius = Math.pow(Math.random(), 0.72) * 0.92;
      const armAngle = (arm * Math.PI * 2) / 3;
      dust.push({
        radius,
        angle: armAngle + radius * 4.4 + (Math.random() - 0.5) * (0.42 + radius * 0.35),
        zOffset: (Math.random() - 0.5) * 0.14,
        size: 1.0 + Math.random() * 2.4,
        alpha: 0.12 + Math.random() * 0.38,
        colorPrefix: dustColors[i % dustColors.length],
      });
    }

    // Luminous fireflies for Scene 4 (Fantasy Garden) & soft glowing orbs
    fireflies = [];
    for (let i = 0; i < flyCount; i += 1) {
      fireflies.push({
        x: Math.random() * width,
        y: height * (0.28 + Math.random() * 0.68),
        r: 1.6 + Math.random() * 3.2,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
        hue: i % 3 === 0 ? 'rgba(130, 236, 220,' : 'rgba(255, 224, 144,',
      });
    }

    shooters = [];
    bursts = [];
    heroStar = null;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildParticles();
  }

  function spawnBurst(cx, cy, count, includeHearts) {
    if (reducedMotion) return;
    const colors = ['#ffe5a3', '#fff6dc', '#f5b1cf', '#ffcf7d', '#ffffff'];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 55 + Math.random() * 210;
      bursts.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (includeHearts ? 40 : 0),
        life: 0,
        maxLife: 1.1 + Math.random() * 1.1,
        size: 1.8 + Math.random() * 3.1,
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

  function drawGlowingLetterBadge(x, y, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    // Soft golden aura
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
    aura.addColorStop(0, 'rgba(255, 234, 174, 0.85)');
    aura.addColorStop(0.42, 'rgba(244, 178, 92, 0.34)');
    aura.addColorStop(1, 'rgba(244, 178, 92, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    // Small glowing golden envelope icon carried by the falling star
    ctx.fillStyle = '#ffe9b8';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-14, -9, 28, 18, 4);
    } else {
      ctx.rect(-14, -9, 28, 18);
    }
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#9c6318';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-13, -7);
    ctx.lineTo(0, 3);
    ctx.lineTo(13, -7);
    ctx.stroke();

    drawMiniHeart(0, 1, 7, '#c73164', alpha);
    ctx.restore();
  }

  function spawnHeroFallingStar() {
    heroStar = {
      t: 0,
      duration: 4.4,
      startX: width * 0.88,
      startY: height * 0.1,
      ctrlX: width * 0.56,
      ctrlY: height * 0.24,
      endX: width * 0.22,
      endY: height * 0.44,
      trail: [],
    };
  }

  function evalQuad(p0, p1, p2, t) {
    const mt = 1 - t;
    return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
  }

  function applyBackgroundParallax() {
    if (reducedMotion || !bgParallaxEls.length) return;
    const tx = (-parallaxX * 16).toFixed(2);
    const ty = (-parallaxY * 12).toFixed(2);
    for (let i = 0; i < bgParallaxEls.length; i += 1) {
      bgParallaxEls[i].style.setProperty('--px', `${tx}px`);
      bgParallaxEls[i].style.setProperty('--py', `${ty}px`);
    }
  }

  function drawFrame(dt) {
    if (!ctx) return;
    timeSec += dt;

    // Smooth camera parallax
    parallaxX += (targetParallaxX - parallaxX) * Math.min(1, dt * 3.0);
    parallaxY += (targetParallaxY - parallaxY) * Math.min(1, dt * 3.0);
    applyBackgroundParallax();

    // Transparent canvas over scenes 1–6 photos; rich deep-space backdrop for scenes 7–10
    ctx.clearRect(0, 0, width, height);

    const isSpaceCanvasScene = currentScene >= 7;
    if (isSpaceCanvasScene) {
      const cx = width * 0.5 + parallaxX * 24;
      const cy = height * 0.44 + parallaxY * 18;
      const scale = Math.min(width, height) * 0.58;

      const bgGrad = ctx.createRadialGradient(cx, cy, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.85);
      bgGrad.addColorStop(0, currentScene === 7 ? '#1d1440' : '#1c1030');
      bgGrad.addColorStop(0.38, '#0c0820');
      bgGrad.addColorStop(0.76, '#04030e');
      bgGrad.addColorStop(1, '#010105');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Soft galaxy glow band + rotating spiral stardust
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const core = ctx.createRadialGradient(cx, cy, 6, cx, cy, scale * 0.72);
      core.addColorStop(0, 'rgba(255, 224, 162, 0.2)');
      core.addColorStop(0.35, 'rgba(182, 118, 222, 0.14)');
      core.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 0.72, 0, Math.PI * 2);
      ctx.fill();

      const galaxySpin = reducedMotion ? 0 : timeSec * 0.05;
      for (let i = 0; i < dust.length; i += 1) {
        const p = dust[i];
        const ang = p.angle + galaxySpin;
        const sx = cx + Math.cos(ang) * p.radius * scale;
        const sy = cy + (Math.sin(ang) * p.radius * 0.46 + p.zOffset) * scale;
        const twinkle = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(timeSec * 1.4 + i);
        ctx.fillStyle = `${p.colorPrefix}${(p.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle twinkling stars drifting gently over ALL scenes
    const starAlphaBoost = isSpaceCanvasScene ? 0.95 : currentScene === 4 ? 0.42 : 0.62;
    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      if (!reducedMotion) {
        s.x += s.driftX * dt * s.depth;
        s.y += s.driftY * dt * s.depth;
        if (s.x < -10) s.x = width + 10;
        if (s.x > width + 10) s.x = -10;
        if (s.y < -10) s.y = height + 10;
        if (s.y > height + 10) s.y = -10;
      }
      const px = s.x + parallaxX * 14 * s.depth;
      const py = s.y + parallaxY * 10 * s.depth;
      const twinkle = reducedMotion ? 0.8 : 0.42 + 0.58 * Math.sin(timeSec * s.twinkleSpeed + s.phase);
      const alpha = Math.max(0.05, twinkle * starAlphaBoost * (0.45 + s.depth * 0.55));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Scene 4 & 6 enchanted floating fireflies / stardust orbs
    if (currentScene === 4 || currentScene === 6) {
      const boost = currentScene === 4 ? 1 : 0.55;
      for (let i = 0; i < fireflies.length; i += 1) {
        const f = fireflies[i];
        if (!reducedMotion) {
          f.x += (f.vx + Math.sin(timeSec + f.phase) * 9) * dt;
          f.y += f.vy * dt;
          if (f.y < height * 0.14 || f.x < -20 || f.x > width + 20) {
            f.x = Math.random() * width;
            f.y = height * (0.86 + Math.random() * 0.16);
          }
        }
        const glow = (0.45 + 0.55 * Math.sin(timeSec * 2.2 + f.phase)) * boost;
        const grad = ctx.createRadialGradient(f.x, f.y, 0.4, f.x, f.y, f.r * 4.2);
        grad.addColorStop(0, `${f.hue}${(glow * 0.92).toFixed(3)})`);
        grad.addColorStop(0.45, `${f.hue}${(glow * 0.34).toFixed(3)})`);
        grad.addColorStop(1, `${f.hue}0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Occasional delicate background shooting stars
    if (!reducedMotion) {
      if (timeSec >= nextShooterAt) {
        nextShooterAt = timeSec + (isSpaceCanvasScene ? 3.2 : 6.0) + Math.random() * 4.5;
        shooters.push({
          x: Math.random() * width * 0.8 + width * 0.12,
          y: Math.random() * height * 0.28,
          vx: -240 - Math.random() * 140,
          vy: 110 + Math.random() * 85,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.45,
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
        grad.addColorStop(0, `rgba(255, 244, 210, ${(p * 0.92).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 244, 210, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    }

    // Hero falling star carrying a glowing love letter in Scene 7
    if (currentScene === 7) {
      if (reducedMotion) {
        drawGlowingLetterBadge(width * 0.5, height * 0.36, 0.96);
      } else {
        if (!heroStar && timeSec >= nextHeroStarAt) {
          spawnHeroFallingStar();
        }
        if (heroStar) {
          heroStar.t += dt / heroStar.duration;
          const clamped = Math.min(1, heroStar.t);
          // Smooth ease-out arc so the letter gently slows into the center-left sky
          const eased = 1 - Math.pow(1 - clamped, 2.2);
          const hx = evalQuad(heroStar.startX, heroStar.ctrlX, heroStar.endX, eased);
          const hy = evalQuad(heroStar.startY, heroStar.ctrlY, heroStar.endY, eased);
          heroStar.trail.push({ x: hx, y: hy, life: 1 });
          if (heroStar.trail.length > 42) heroStar.trail.shift();

          // Draw luminous golden stardust ribbon tail
          for (let i = 1; i < heroStar.trail.length; i += 1) {
            const p0 = heroStar.trail[i - 1];
            const p1 = heroStar.trail[i];
            const frac = i / heroStar.trail.length;
            ctx.strokeStyle = `rgba(255, 224, 152, ${(frac * 0.72).toFixed(3)})`;
            ctx.lineWidth = frac * 5.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }

          const badgeAlpha = clamped < 0.1 ? clamped * 10 : clamped > 0.85 ? (1 - clamped) / 0.15 : 1;
          drawGlowingLetterBadge(hx, hy, Math.max(0, Math.min(1, badgeAlpha)));

          if (heroStar.t >= 1) {
            spawnBurst(hx, hy, 22, true);
            heroStar = null;
            nextHeroStarAt = timeSec + 2.1;
          }
        }
      }
    }

    // Golden sparkle / heart bursts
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

  function updateBackgroundLayers(sceneNum) {
    const bgTarget = sceneNum <= LANDSCAPE_COUNT ? sceneNum : 7;
    const layers = overlay.querySelectorAll('.cinema-bg-layer');
    layers.forEach((layer) => {
      const num = Number(layer.getAttribute('data-bg'));
      layer.classList.toggle('is-active', num === bgTarget);
    });
  }

  function updateLandscapeCaption(sceneNum) {
    const box = el('cinemaLandscapeCaption');
    if (!box) return;
    if (sceneNum > LANDSCAPE_COUNT) {
      box.classList.remove('is-visible');
      box.classList.add('hidden');
      return;
    }
    const meta = SCENES[sceneNum - 1];
    if (!meta) return;

    box.classList.remove('hidden', 'is-visible');
    const eyebrow = el('cinemaSceneEyebrow');
    const heading = el('cinemaSceneHeading');
    const quote = el('cinemaSceneQuote');
    const sub = el('cinemaSceneSub');
    const cta = el('cinemaStarCta');

    if (eyebrow) eyebrow.textContent = meta.eyebrow;
    if (heading) {
      heading.textContent = meta.heading;
      heading.classList.toggle('hidden', !meta.heading);
      heading.style.display = meta.heading ? '' : 'none';
    }
    if (quote) quote.textContent = meta.quote;
    if (sub) {
      sub.textContent = meta.sub;
      sub.style.display = meta.sub ? '' : 'none';
    }
    if (cta) {
      cta.classList.toggle('hidden', !meta.cta);
      if (meta.cta) cta.textContent = meta.cta;
    }

    // Smooth progressive fade-in after brief crossfade beat
    schedule(() => {
      if (isOpen && currentScene === sceneNum) {
        box.classList.add('is-visible');
      }
    }, reducedMotion ? 20 : 120);
  }

  function updateControls(sceneNum) {
    const counter = el('cinemaSceneCounter');
    const prevBtn = el('cinemaPrevBtn');
    const nextBtn = el('cinemaNextBtn');
    const dock = el('cinemaNavDock');
    const stage = el('cinemaStage');

    if (counter) {
      if (sceneNum <= LANDSCAPE_COUNT) {
        counter.textContent = `${toArabicNum(sceneNum)} / ${toArabicNum(LANDSCAPE_COUNT)}`;
      } else if (sceneNum === 8) {
        counter.textContent = 'الرسالة';
      } else {
        counter.textContent = 'من مصطفى ❤️';
      }
    }

    if (stage) {
      stage.classList.toggle('is-centered-scene', sceneNum >= 8);
    }

    // Hide bottom dock on final love letter reveal so action buttons breathe cleanly
    if (dock) {
      dock.style.display = sceneNum >= 9 ? 'none' : '';
    }

    if (prevBtn) {
      prevBtn.disabled = sceneNum <= 1;
    }
    if (nextBtn) {
      nextBtn.disabled = sceneNum >= 8;
      nextBtn.classList.toggle('primary', sceneNum === LANDSCAPE_COUNT);
      const nextLbl = nextBtn.querySelector('.cinema-nav-label');
      if (nextLbl) {
        nextLbl.textContent = sceneNum === LANDSCAPE_COUNT ? 'الرسالة' : 'التالي';
      }
    }

    const dots = overlay.querySelectorAll('.cinema-dot');
    dots.forEach((dot) => {
      const target = Number(dot.getAttribute('data-cinema-dot'));
      const active = target === sceneNum || (target === 8 && sceneNum >= 8);
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-current', active ? 'true' : 'false');
    });
  }

  function showInteractiveScenes(sceneNum) {
    const s8 = el('cinemaScene8');
    const s9 = el('cinemaScene9');
    const finaleFooter = el('cinemaFinaleFooter');
    const skipBtn = el('cinemaSkipTypeBtn');
    const caret = el('cinemaCaret');

    if (s8) s8.classList.toggle('is-active', sceneNum === 8);
    if (s9) s9.classList.toggle('is-active', sceneNum === 9 || sceneNum === 10);
    if (finaleFooter) finaleFooter.classList.toggle('is-visible', sceneNum === 10);
    if (sceneNum !== 9 && skipBtn) skipBtn.classList.add('hidden');
    if (sceneNum === 10 && caret) caret.classList.add('hidden');
  }

  function finishLetterToFinale() {
    stopTypewriter();
    const textEl = el('cinemaLetterText');
    const caret = el('cinemaCaret');
    const skipBtn = el('cinemaSkipTypeBtn');
    if (textEl) textEl.textContent = LETTER_TEXT;
    if (caret) caret.classList.add('hidden');
    if (skipBtn) skipBtn.classList.add('hidden');

    currentScene = 10;
    overlay.setAttribute('data-scene', '10');
    updateBackgroundLayers(10);
    updateLandscapeCaption(10);
    showInteractiveScenes(10);
    updateControls(10);
    populateFinaleAura();
    spawnBurst(width * 0.5, height * 0.36, 42, true);
    schedule(() => {
      if (isOpen && currentScene === 10) {
        spawnBurst(width * 0.25, height * 0.45, 20, true);
        spawnBurst(width * 0.75, height * 0.42, 20, true);
      }
    }, 900);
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
      if (card) card.scrollTop = card.scrollHeight;

      if (typedIndex >= LETTER_TEXT.length) {
        isTyping = false;
        if (skipBtn) skipBtn.classList.add('hidden');
        schedule(() => {
          if (isOpen && currentScene === 9) finishLetterToFinale();
        }, 850);
        return;
      }

      const ch = LETTER_TEXT[typedIndex - 1];
      let delay = 44;
      if (ch === '\n') delay = 340;
      else if (ch === '.' || ch === '،') delay = 140;
      typeTimer = setTimeout(step, delay);
    };

    typeTimer = setTimeout(step, 380);
  }

  function goToScene(sceneNum) {
    if (!overlay || !isOpen) return;
    const clamped = Math.max(1, Math.min(TOTAL_SCENES, sceneNum));
    clearSceneTimers();
    stopTypewriter();

    currentScene = clamped;
    overlay.setAttribute('data-scene', String(clamped));
    updateBackgroundLayers(clamped);
    updateLandscapeCaption(clamped);
    showInteractiveScenes(clamped);
    updateControls(clamped);

    if (clamped === 7) {
      heroStar = null;
      nextHeroStarAt = timeSec + 0.35;
    } else if (clamped === 8) {
      envelopeOpening = false;
      const envBtn = el('cinemaEnvelopeBtn');
      if (envBtn) {
        envBtn.classList.remove('is-opening');
        envBtn.disabled = false;
      }
      const letterText = el('cinemaLetterText');
      if (letterText) letterText.textContent = '';
    } else if (clamped === 9) {
      runTypewriter();
    } else if (clamped === 10) {
      finishLetterToFinale();
    }

    if (reducedMotion) {
      drawFrame(0.016);
    }
  }

  function handleEnvelopeOpen() {
    if (!isOpen || envelopeOpening || currentScene !== 8) return;
    envelopeOpening = true;
    const envBtn = el('cinemaEnvelopeBtn');
    if (envBtn) {
      envBtn.classList.add('is-opening');
      envBtn.disabled = true;
      const rect = envBtn.getBoundingClientRect();
      spawnBurst(rect.left + rect.width / 2, rect.top + rect.height * 0.4, 46, true);
    }
    schedule(() => {
      if (isOpen && currentScene === 8) {
        goToScene(9);
      }
    }, reducedMotion ? 320 : 1200);
  }

  function bindOrientationParallaxOnce() {
    if (orientationBound || reducedMotion) return;
    if (typeof window.DeviceOrientationEvent === 'undefined') return;
    // Skip explicit permission gate on iOS unless already granted; desktop/Android work immediately
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') return;
    orientationBound = true;
    window.addEventListener('deviceorientation', (e) => {
      if (!isOpen || reducedMotion) return;
      if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
      targetParallaxX = Math.max(-1, Math.min(1, e.gamma / 28));
      targetParallaxY = Math.max(-1, Math.min(1, (e.beta - 42) / 32));
    }, { passive: true });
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
    if (lbl) lbl.textContent = playing ? 'إيقاف' : 'موسيقى';
  }

  function pauseCinemaMusic() {
    if (audioEl && !audioEl.paused) audioEl.pause();
    syncMusicButton();
  }

  function toggleCinemaMusic() {
    const a = ensureAudio();
    if (a.paused || a.ended) {
      const roomAudio = el('specialSongAudio');
      if (roomAudio && !roomAudio.paused) roomAudio.pause();
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => syncMusicButton());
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

    preloadSceneImages();
    bindOrientationParallaxOnce();

    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    resizeCanvas();

    void overlay.offsetWidth;
    overlay.classList.add('is-open');
    overlay.classList.remove('cosmos-awake');
    schedule(() => {
      if (isOpen) overlay.classList.add('cosmos-awake');
    }, 100);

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
    }, 720);

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  function replayCinema() {
    if (!isOpen) return;
    clearSceneTimers();
    stopTypewriter();
    goToScene(1);
  }

  function initCinema() {
    overlay = el('cinemaOverlay');
    canvas = el('cinemaCanvas');
    if (!overlay || !canvas) return;
    ctx = canvas.getContext('2d');
    bgParallaxEls = Array.from(overlay.querySelectorAll('.cinema-bg-parallax'));

    // Zero-Broken-Image fallback handler on every scene photo
    overlay.querySelectorAll('.cinema-bg-img').forEach((img) => {
      img.addEventListener('error', () => {
        const layer = img.closest('.cinema-bg-layer');
        if (layer) layer.classList.add('is-img-broken');
      });
    });

    const homeTrigger = el('openCinemaSurpriseBtn');
    const sheetTrigger = el('openCinemaFromSheetBtn');
    const closeBtn = el('cinemaCloseBtn');
    const returnBtn = el('cinemaReturnBtn');
    const replayTopBtn = el('cinemaReplayBtn');
    const replayEndBtn = el('cinemaReplayEndBtn');
    const musicBtn = el('cinemaMusicBtn');
    const prevBtn = el('cinemaPrevBtn');
    const nextBtn = el('cinemaNextBtn');
    const starCta = el('cinemaStarCta');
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
    if (prevBtn) prevBtn.addEventListener('click', () => goToScene(currentScene - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => goToScene(currentScene + 1));
    if (starCta) starCta.addEventListener('click', () => goToScene(8));
    if (envelopeBtn) envelopeBtn.addEventListener('click', handleEnvelopeOpen);
    if (skipTypeBtn) skipTypeBtn.addEventListener('click', finishLetterToFinale);

    overlay.querySelectorAll('.cinema-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const target = Number(dot.getAttribute('data-cinema-dot'));
        if (target >= 1 && target <= 8) goToScene(target);
      });
    });

    // Touch swipe navigation on phones
    overlay.addEventListener('touchstart', (e) => {
      if (!isOpen || !e.touches || !e.touches.length) return;
      if (e.target.closest('button, .cinema-letter-card')) {
        touchActive = false;
        return;
      }
      touchActive = true;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    overlay.addEventListener('touchend', (e) => {
      if (!isOpen || !touchActive || !e.changedTouches || !e.changedTouches.length) return;
      touchActive = false;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4 && currentScene <= 8) {
        if (dx < 0 && currentScene < 8) goToScene(currentScene + 1);
        else if (dx > 0 && currentScene > 1) goToScene(currentScene - 1);
      }
    }, { passive: true });

    // Subtle scroll-tilt parallax when scrolling over the fullscreen stage
    window.addEventListener('wheel', (e) => {
      if (!isOpen || reducedMotion || currentScene >= 9) return;
      if (Math.abs(e.deltaY) > 12) {
        targetParallaxY = Math.max(-1, Math.min(1, targetParallaxY + Math.sign(e.deltaY) * 0.14));
      }
    }, { passive: true });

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
      if (document.hidden) stopLoop();
      else startLoop();
    });

    document.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') closeCinema();
      else if (e.key === 'ArrowLeft' && currentScene < 8) goToScene(currentScene + 1);
      else if (e.key === 'ArrowRight' && currentScene > 1 && currentScene <= 8) goToScene(currentScene - 1);
    });

    syncMusicButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCinema);
  } else {
    initCinema();
  }
})();
