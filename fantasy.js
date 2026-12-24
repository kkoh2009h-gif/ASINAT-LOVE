(() => {
  'use strict';

  const STORAGE_GARDEN = 'asinat_world_garden_v1';
  const STORAGE_EXPLORE = 'asinat_world_explore_v1';
  const STORAGE_STARS = 'asinat_world_stars_v1';
  const STORAGE_CUSTOM_WISHES = 'asinat_world_custom_wishes_v1';
  const STORAGE_SETTINGS = 'asinat_world_settings_v1';

  const GARDEN_ROSES = [
    {
      id: 'rose-1',
      label: 'وردة البداية',
      color: '#e86f9a',
      inner: '#ffd9e6',
      aura: 'rgba(232, 111, 154, 0.42)',
      title: 'أول ما عرفتج',
      message: 'من أول لحظة دخلتي بيها يومي، صار كلشي أهدأ وألطف… وكأن الحياة رتبت نفسها حتى ألتقي بيج يا {name}.',
    },
    {
      id: 'rose-2',
      label: 'وردة الضحكة',
      color: '#f2a2b8',
      inner: '#fff0f4',
      aura: 'rgba(242, 162, 184, 0.42)',
      title: 'ضحكتج اللي أحبها',
      message: 'ضحكتج مو بس صوت حلو… ضحكتج هي الطمأنينة اللي تخليني أنسى تعب اليوم كله وأبتسم وياج بدون سبب.',
    },
    {
      id: 'rose-3',
      label: 'وردة الذهب',
      color: '#dca95c',
      inner: '#fff5dd',
      aura: 'rgba(220, 169, 92, 0.40)',
      title: 'قيمتج بعيوني',
      message: 'لا يجي يوم تحسين بيه إنج عادية… بعيوني إنتِ نادرة وغالية هواية، وتستاهلين دايماً الأجمل والأرقى.',
    },
    {
      id: 'rose-4',
      label: 'وردة اللافندر',
      color: '#b48cd8',
      inner: '#f2e8fb',
      aura: 'rgba(180, 140, 216, 0.40)',
      title: 'بوقت التعب',
      message: 'إذا تعبتي بيومج وحسيتي الدنيا ثقيلة، خلي هالوردة تذكرج إنج مو وحدج… أكو قلب يدعي لج بالراحة بكل لحظة.',
    },
    {
      id: 'rose-5',
      label: 'وردة اللؤلؤ',
      color: '#e8c4c8',
      inner: '#ffffff',
      aura: 'rgba(232, 196, 200, 0.40)',
      title: 'التفاصيل الصغيرة',
      message: 'أحب تفاصيلج اللي ما تنتبهين إلها: طريقتج بالسوالف، اهتمامج العفوي، وطيبة قلبج الواضحة بكل كلمة.',
    },
    {
      id: 'rose-6',
      label: 'وردة الياقوت',
      color: '#c84b76',
      inner: '#ffd1e0',
      aura: 'rgba(200, 75, 118, 0.44)',
      title: 'وعد الثبات',
      message: 'المسافات والأيام المشغولة ما تغيّر مكانتج أبداً. تبقين أول اسم يخطر ببالي كل صباح وآخر دعاء كل ليلة.',
    },
    {
      id: 'rose-7',
      label: 'وردة الأمل',
      color: '#e59a7a',
      inner: '#fff0e8',
      aura: 'rgba(229, 154, 122, 0.42)',
      title: 'أحلامج القريبة',
      message: 'كل حلم بديتي بيه وكل خطوة تخطيها بدراستج راح توصلج لمكان يشبه تعبج الحلو. أني مؤمن بيج دايماً يا {name}.',
    },
    {
      id: 'rose-8',
      label: 'وردة القلب',
      color: '#d95884',
      inner: '#ffe4ee',
      aura: 'rgba(217, 88, 132, 0.48)',
      title: 'من كل گلبي',
      message: 'لو جان أگدر أجمع لج كل ورود الدنيا بباقة وحدة، جان تبقى أقل من شكد أحبج وأتمنى أشوفج سعيدة.',
    },
  ];

  const SKY_WISHES = [
    { id: 's1', name: 'نجمة السلام', text: 'يا رب يملي قلبج سلام وراحة بال ما تنقطع أبداً يا {name}.' },
    { id: 's2', name: 'نجمة النجاح', text: 'أتمنى كل تعبج بدراستج يرجع لج فرحة وفخر يلمع بعيونج.' },
    { id: 's3', name: 'نجمة الضحكة', text: 'أمنيتي تبقى ضحكتج منورة كل أيامج مثل نور النجوم.' },
    { id: 's4', name: 'نجمة القرب', text: 'لو بيننا أي مسافة، تبقين الأقرب لقلبي وروحي دايماً.' },
    { id: 's5', name: 'نجمة الحلم', text: 'خلي عندج يقين إن أحلامج الحلوة جاية في طريقها إلج بهدوء.' },
    { id: 's6', name: 'نجمة الدعاء', text: 'بكل ليلة أرفع دعوة وحدة: الله يحفظج لي ويبعد عنج كل ضيق.' },
  ];

  const REALM_CHECKLIST = [
    { id: 'garden', label: 'الحديقة السحرية' },
    { id: 'messages', label: 'بريد مصطفى' },
    { id: 'stars', label: 'سماء النجوم' },
    { id: 'music', label: 'غرفة الموسيقى' },
    { id: 'gifts', label: 'غرفة الهدايا' },
    { id: 'study', label: 'ركن أحلام أسينات' },
    { id: 'memories', label: 'مكتبة الذكريات' },
    { id: 'covenant', label: 'عهد المحبة والاهتمام' },
    { id: 'mood', label: 'شلون تحسين اليوم؟' },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) ?? fallback) : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_e) {}
  }

  function getSettings() {
    return readJSON(STORAGE_SETTINGS, { displayName: 'أسينات', effectsEnabled: true });
  }

  function personalize(str) {
    const s = getSettings();
    const name = (s.displayName || 'أسينات').trim() || 'أسينات';
    return String(str).replaceAll('{name}', name);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  let bloomedRoses = readJSON(STORAGE_GARDEN, []);
  if (!Array.isArray(bloomedRoses)) bloomedRoses = [];

  let visitedRealms = readJSON(STORAGE_EXPLORE, []);
  if (!Array.isArray(visitedRealms)) visitedRealms = [];

  let seenStars = readJSON(STORAGE_STARS, []);
  if (!Array.isArray(seenStars)) seenStars = [];

  let activeRoseId = null;

  // ==================== Background Starfield ====================
  function buildStarfield() {
    const layer = document.getElementById('starfieldLayer');
    if (!layer) return;
    layer.textContent = '';
    const s = getSettings();
    if (s.effectsEnabled === false || prefersReducedMotion()) return;

    const count = window.innerWidth < 640 ? 28 : 48;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'bg-star';
      const size = (1.5 + Math.random() * 2.4).toFixed(1);
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${(Math.random() * 98 + 1).toFixed(1)}%`;
      dot.style.top = `${(Math.random() * 96 + 1).toFixed(1)}%`;
      dot.style.setProperty('--op', (0.35 + Math.random() * 0.55).toFixed(2));
      dot.style.setProperty('--dur', `${(3.2 + Math.random() * 4.2).toFixed(1)}s`);
      dot.style.setProperty('--delay', `${(Math.random() * 3.5).toFixed(1)}s`);
      frag.appendChild(dot);
    }
    layer.appendChild(frag);
  }

  // ==================== Glowing Inline SVG Rose Factory ====================
  function createRoseSVG(rose) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 80 90');
    svg.setAttribute('class', 'rose-svg');
    svg.setAttribute('aria-hidden', 'true');

    // Glow halo
    const halo = document.createElementNS(ns, 'circle');
    halo.setAttribute('cx', '40');
    halo.setAttribute('cy', '34');
    halo.setAttribute('r', '26');
    halo.setAttribute('fill', rose.aura);
    halo.setAttribute('class', 'rose-halo');
    svg.appendChild(halo);

    // Stem
    const stem = document.createElementNS(ns, 'path');
    stem.setAttribute('d', 'M40 48 C39 62, 41 74, 40 86');
    stem.setAttribute('stroke', '#5c9170');
    stem.setAttribute('stroke-width', '2.8');
    stem.setAttribute('stroke-linecap', 'round');
    stem.setAttribute('fill', 'none');
    svg.appendChild(stem);

    // Leaves
    const leafL = document.createElementNS(ns, 'path');
    leafL.setAttribute('d', 'M39 64 C28 58, 22 65, 25 71 C30 73, 36 69, 39 64 Z');
    leafL.setAttribute('fill', '#4f8264');
    leafL.setAttribute('opacity', '0.88');
    svg.appendChild(leafL);

    const leafR = document.createElementNS(ns, 'path');
    leafR.setAttribute('d', 'M41 58 C52 52, 58 58, 55 65 C50 67, 44 63, 41 58 Z');
    leafR.setAttribute('fill', '#5b9472');
    leafR.setAttribute('opacity', '0.88');
    svg.appendChild(leafR);

    // Layered rose bud/bloom group
    const bud = document.createElementNS(ns, 'g');
    bud.setAttribute('class', 'rose-bud-group');

    const petalAngles = [0, 72, 144, 216, 288];
    petalAngles.forEach((deg) => {
      const p = document.createElementNS(ns, 'ellipse');
      p.setAttribute('cx', '40');
      p.setAttribute('cy', '24');
      p.setAttribute('rx', '11');
      p.setAttribute('ry', '13');
      p.setAttribute('fill', rose.color);
      p.setAttribute('opacity', '0.86');
      p.setAttribute('transform', `rotate(${deg} 40 36)`);
      bud.appendChild(p);
    });

    const innerAngles = [36, 108, 180, 252, 324];
    innerAngles.forEach((deg) => {
      const p = document.createElementNS(ns, 'ellipse');
      p.setAttribute('cx', '40');
      p.setAttribute('cy', '29');
      p.setAttribute('rx', '8');
      p.setAttribute('ry', '9');
      p.setAttribute('fill', rose.inner);
      p.setAttribute('opacity', '0.82');
      p.setAttribute('transform', `rotate(${deg} 40 36)`);
      bud.appendChild(p);
    });

    const core = document.createElementNS(ns, 'circle');
    core.setAttribute('cx', '40');
    core.setAttribute('cy', '36');
    core.setAttribute('r', '6');
    core.setAttribute('fill', rose.color);
    bud.appendChild(core);

    const sparkle = document.createElementNS(ns, 'circle');
    sparkle.setAttribute('cx', '38');
    sparkle.setAttribute('cy', '34');
    sparkle.setAttribute('r', '2.2');
    sparkle.setAttribute('fill', '#ffffff');
    sparkle.setAttribute('opacity', '0.85');
    bud.appendChild(sparkle);

    svg.appendChild(bud);
    return svg;
  }

  // ==================== Magical Garden Logic ====================
  function showRoseLetter(roseId) {
    const rose = GARDEN_ROSES.find((r) => r.id === roseId);
    if (!rose) return;
    activeRoseId = roseId;

    const panel = document.getElementById('roseLetterPanel');
    const titleEl = document.getElementById('roseLetterTitle');
    const bodyEl = document.getElementById('roseLetterBody');
    const kickerEl = document.getElementById('roseLetterKicker');
    if (!panel || !titleEl || !bodyEl) return;

    if (kickerEl) kickerEl.textContent = rose.label;
    titleEl.textContent = personalize(rose.title);
    bodyEl.textContent = personalize(rose.message);
    panel.classList.remove('hidden');

    document.querySelectorAll('.rose-plot').forEach((btn) => {
      btn.classList.toggle('active-rose', btn.getAttribute('data-rose-id') === roseId);
    });
  }

  function renderGarden() {
    const grid = document.getElementById('gardenGrid');
    const progText = document.getElementById('gardenProgressText');
    const progFill = document.getElementById('gardenProgressFill');
    const blessing = document.getElementById('gardenBlessing');
    if (!grid) return;

    grid.textContent = '';
    const count = GARDEN_ROSES.filter((r) => bloomedRoses.includes(r.id)).length;
    if (progText) progText.textContent = `تفتّحت ${count} من ${GARDEN_ROSES.length} ورود سحرية`;
    if (progFill) progFill.style.width = `${(count / GARDEN_ROSES.length) * 100}%`;
    if (blessing) blessing.classList.toggle('hidden', count < GARDEN_ROSES.length);

    GARDEN_ROSES.forEach((rose, idx) => {
      const isBloomed = bloomedRoses.includes(rose.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rose-plot${isBloomed ? ' bloomed' : ''}${activeRoseId === rose.id ? ' active-rose' : ''}`;
      btn.setAttribute('data-rose-id', rose.id);
      btn.style.setProperty('--rose-aura', rose.aura);

      const visual = document.createElement('span');
      visual.className = 'rose-visual';
      visual.style.setProperty('--sway-dur', `${(5 + (idx % 3) * 0.9).toFixed(1)}s`);
      visual.style.setProperty('--sway-delay', `${(idx * 0.25).toFixed(2)}s`);
      visual.appendChild(createRoseSVG(rose));

      const label = document.createElement('span');
      label.className = 'rose-label';
      label.textContent = rose.label;

      const sub = document.createElement('span');
      sub.className = 'rose-sub';
      sub.textContent = isBloomed ? personalize(rose.title) : 'اضغطي لتفتيح الوردة';

      btn.append(visual, label, sub);
      btn.addEventListener('click', () => {
        if (!bloomedRoses.includes(rose.id)) {
          bloomedRoses.push(rose.id);
          writeJSON(STORAGE_GARDEN, bloomedRoses);
        }
        renderGarden();
        showRoseLetter(rose.id);
        const panel = document.getElementById('roseLetterPanel');
        if (panel && window.innerWidth < 720) {
          panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      grid.appendChild(btn);
    });
  }

  function setupGarden() {
    renderGarden();
    const nextBtn = document.getElementById('roseNextBtn');
    const resetBtn = document.getElementById('resetGardenBtn');
    const closeBtn = document.getElementById('roseCloseBtn');

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const idx = GARDEN_ROSES.findIndex((r) => r.id === activeRoseId);
        const nextRose = GARDEN_ROSES[(idx + 1) % GARDEN_ROSES.length];
        if (!bloomedRoses.includes(nextRose.id)) {
          bloomedRoses.push(nextRose.id);
          writeJSON(STORAGE_GARDEN, bloomedRoses);
        }
        renderGarden();
        showRoseLetter(nextRose.id);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        activeRoseId = null;
        document.getElementById('roseLetterPanel').classList.add('hidden');
        document.querySelectorAll('.rose-plot').forEach((b) => b.classList.remove('active-rose'));
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        bloomedRoses = [];
        activeRoseId = null;
        writeJSON(STORAGE_GARDEN, bloomedRoses);
        const panel = document.getElementById('roseLetterPanel');
        if (panel) panel.classList.add('hidden');
        renderGarden();
      });
    }
  }

  // ==================== Starry Sky Foundation ====================
  let customWishes = readJSON(STORAGE_CUSTOM_WISHES, []);
  if (!Array.isArray(customWishes)) customWishes = [];
  let pendingDeleteWishId = null;

  const METEOR_BLESSINGS = [
    'مرّ شهاب مضيء بسمائج… تمني شي يفرح قلبج هسه ✨',
    'يا رب تتحقق كل أمنياتج الحلوة وحدة بعد وحدة يا {name}.',
    'كل دعوة صافية بقلبج، الله يكتب لج بيها خير وراحة.',
  ];
  let meteorIdx = 0;

  function launchShootingStar() {
    const layer = document.getElementById('shootingLayer');
    const panel = document.getElementById('skyWishPanel');
    const s = getSettings();
    if (layer && s.effectsEnabled !== false && !prefersReducedMotion()) {
      const m = document.createElement('span');
      m.className = 'shooting-star';
      m.style.setProperty('--st-top', `${(8 + Math.random() * 44).toFixed(1)}%`);
      layer.appendChild(m);
      setTimeout(() => m.remove(), 1300);
    }
    if (panel) {
      panel.textContent = personalize(METEOR_BLESSINGS[meteorIdx % METEOR_BLESSINGS.length]);
      meteorIdx += 1;
      panel.classList.remove('hidden');
    }
  }

  function renderCustomWishes() {
    const card = document.getElementById('customWishesCard');
    const grid = document.getElementById('customWishesGrid');
    if (!card || !grid) return;

    grid.textContent = '';
    if (customWishes.length === 0) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');

    customWishes
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .forEach((wish) => {
        const box = document.createElement('article');
        box.className = 'custom-wish-card';

        const head = document.createElement('div');
        head.className = 'custom-wish-head';

        const title = document.createElement('h3');
        title.className = 'custom-wish-title';
        title.textContent = `✦ ${wish.title}`;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger-ghost';
        delBtn.textContent = pendingDeleteWishId === wish.id ? 'تأكيد؟' : 'حذف';
        delBtn.addEventListener('click', () => {
          if (pendingDeleteWishId !== wish.id) {
            pendingDeleteWishId = wish.id;
            renderCustomWishes();
            setTimeout(() => {
              if (pendingDeleteWishId === wish.id) {
                pendingDeleteWishId = null;
                renderCustomWishes();
              }
            }, 3500);
            return;
          }
          customWishes = customWishes.filter((w) => w.id !== wish.id);
          pendingDeleteWishId = null;
          writeJSON(STORAGE_CUSTOM_WISHES, customWishes);
          renderCustomWishes();
          renderStarSky();
        });

        head.append(title, delBtn);

        const meta = document.createElement('div');
        meta.className = 'meta-line';
        meta.style.marginBottom = '2px';
        meta.textContent = wish.date ? `${wish.category || 'أمنية'} · ${wish.date}` : `${wish.category || 'أمنية'}`;

        const body = document.createElement('p');
        body.className = 'custom-wish-body';
        body.textContent = wish.body;

        box.append(head, meta, body);
        grid.appendChild(box);
      });
  }

  function renderStarSky() {
    const grid = document.getElementById('skyConstellationGrid');
    const prog = document.getElementById('skyProgressText');
    if (!grid) return;
    grid.textContent = '';

    const seenCount = SKY_WISHES.filter((s) => seenStars.includes(s.id)).length;
    if (prog) {
      prog.textContent = customWishes.length > 0
        ? `اكتشفتي ${seenCount} من ${SKY_WISHES.length} نجوم · ${customWishes.length} أمنيات أضفتيها`
        : `اكتشفتي ${seenCount} من ${SKY_WISHES.length} نجوم أمنيات`;
    }

    SKY_WISHES.forEach((star) => {
      const seen = seenStars.includes(star.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wish-star-btn${seen ? ' seen' : ''}`;

      const glyph = document.createElement('span');
      glyph.className = 'wish-star-glyph';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = seen ? '✦' : '✧';

      const name = document.createElement('span');
      name.className = 'wish-star-name';
      name.textContent = star.name;

      btn.append(glyph, name);
      btn.addEventListener('click', () => {
        if (!seenStars.includes(star.id)) {
          seenStars.push(star.id);
          writeJSON(STORAGE_STARS, seenStars);
        }
        const panel = document.getElementById('skyWishPanel');
        if (panel) {
          panel.textContent = personalize(star.text);
          panel.classList.remove('hidden');
        }
        renderStarSky();
      });

      grid.appendChild(btn);
    });
  }

  function setupStarSky() {
    renderStarSky();
    renderCustomWishes();

    const meteorBtn = document.getElementById('launchMeteorBtn');
    if (meteorBtn) meteorBtn.addEventListener('click', launchShootingStar);

    const form = document.getElementById('customWishForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const titleEl = document.getElementById('wishTitleInput');
        const catEl = document.getElementById('wishCategorySelect');
        const bodyEl = document.getElementById('wishBodyInput');
        const title = titleEl.value.trim();
        const body = bodyEl.value.trim();
        if (!title || !body) return;

        let dateLabel = '';
        try {
          dateLabel = new Intl.DateTimeFormat('ar-IQ', { dateStyle: 'medium' }).format(new Date());
        } catch (_err) {
          dateLabel = '';
        }

        customWishes.push({
          id: `wish-${Date.now()}`,
          title,
          category: catEl.value || 'أمنية',
          body,
          date: dateLabel,
          createdAt: Date.now(),
        });
        writeJSON(STORAGE_CUSTOM_WISHES, customWishes);
        form.reset();
        renderCustomWishes();
        renderStarSky();
        launchShootingStar();
      });
    }
  }

  // ==================== Realm Exploration & Finale Progress ====================
  function markRealmVisited(viewName) {
    if (!REALM_CHECKLIST.some((r) => r.id === viewName)) return;
    if (!visitedRealms.includes(viewName)) {
      visitedRealms.push(viewName);
      writeJSON(STORAGE_EXPLORE, visitedRealms);
    }
    renderExplorationProgress();
  }

  function renderExplorationProgress() {
    const total = REALM_CHECKLIST.length;
    const count = REALM_CHECKLIST.filter((r) => visitedRealms.includes(r.id)).length;
    const pct = Math.round((count / total) * 100);

    const meta = document.getElementById('worldProgressMeta');
    const fill = document.getElementById('worldProgressFill');
    if (meta) meta.textContent = `${count} من ${total} عوالم تم استكشافها`;
    if (fill) fill.style.width = `${pct}%`;

    document.querySelectorAll('.realm-tile[data-nav]').forEach((tile) => {
      const id = tile.getAttribute('data-nav');
      const visited = visitedRealms.includes(id);
      tile.classList.toggle('visited', visited);
      const badge = tile.querySelector('.realm-visited-mark');
      if (badge) badge.textContent = visited ? 'تمت زيارتها' : '';
    });

    // Update Grand Finale view checklist & unlock state
    const checklist = document.getElementById('finaleChecklist');
    const crest = document.getElementById('finaleCrest');
    const title = document.getElementById('finaleTitle');
    const desc = document.getElementById('finaleDesc');
    const btn = document.getElementById('finaleRevealBtn');
    const msg = document.getElementById('finaleGrandMessage');

    if (checklist) {
      checklist.textContent = '';
      REALM_CHECKLIST.forEach((realm) => {
        const done = visitedRealms.includes(realm.id);
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `finale-check-item${done ? ' done' : ''}`;
        item.setAttribute('data-nav-jump', realm.id);
        const icon = document.createElement('span');
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = done ? '✦' : '○';
        const txt = document.createElement('span');
        txt.textContent = realm.label;
        item.append(icon, txt);
        item.addEventListener('click', () => {
          const targetBtn = document.querySelector(`.nav-link[data-nav="${realm.id}"]`) || document.querySelector(`.realm-tile[data-nav="${realm.id}"]`);
          if (targetBtn) targetBtn.click();
        });
        checklist.appendChild(item);
      });
    }

    const unlocked = count >= total;
    if (btn) btn.disabled = !unlocked;
    if (crest) crest.textContent = unlocked ? '👑' : '🔒';
    if (title) title.textContent = unlocked ? 'المفاجأة النهائية مفتوحة!' : 'المفاجأة النهائية';
    if (desc) {
      desc.textContent = unlocked
        ? 'استكشفتي كل أنحاء عالمج… اضغطي لفتح رسالتي الأخيرة إلج.'
        : `تفتح تلقائياً بعد استكشاف كل العوالم (${total - count} عوالم متبقية).`;
    }
    if (!unlocked && msg) msg.classList.add('hidden');
  }

  function setupFinale() {
    const btn = document.getElementById('finaleRevealBtn');
    const msg = document.getElementById('finaleGrandMessage');
    if (btn && msg) {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        msg.classList.remove('hidden');
        btn.classList.add('hidden');
      });
    }
  }

  // ==================== Mobile Realms Bottom Sheet ====================
  function setupRealmsSheet() {
    const trigger = document.getElementById('openRealmsSheetBtn');
    const sheet = document.getElementById('realmsSheet');
    const backdrop = document.getElementById('realmsSheetBackdrop');
    const closeBtn = document.getElementById('closeRealmsSheetBtn');
    if (!trigger || !sheet || !backdrop) return;

    function openSheet() {
      backdrop.classList.add('open');
      sheet.classList.add('open');
      sheet.focus();
    }

    function closeSheet() {
      backdrop.classList.remove('open');
      sheet.classList.remove('open');
    }

    trigger.addEventListener('click', openSheet);
    backdrop.addEventListener('click', closeSheet);
    if (closeBtn) closeBtn.addEventListener('click', closeSheet);

    document.querySelectorAll('.sheet-realm-btn[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeSheet();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sheet.classList.contains('open')) {
        closeSheet();
      }
    });
  }

  // ==================== Init ====================
  function initFantasy() {
    buildStarfield();
    setupGarden();
    setupStarSky();
    setupFinale();
    setupRealmsSheet();
    renderExplorationProgress();

    // Sync active sheet highlights & exploration tracker on every view change
    window.addEventListener('asinat:viewchange', (e) => {
      const view = e.detail && e.detail.view;
      if (!view) return;
      markRealmVisited(view);
      document.querySelectorAll('.sheet-realm-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-nav') === view);
      });
    });

    // React to effects toggle & display name updates smoothly
    const fxBtn = document.getElementById('effectsSwitch');
    if (fxBtn) {
      fxBtn.addEventListener('click', () => {
        setTimeout(buildStarfield, 60);
      });
    }

    const nameBtn = document.getElementById('saveDisplayNameBtn');
    if (nameBtn) {
      nameBtn.addEventListener('click', () => {
        setTimeout(() => {
          renderGarden();
          if (activeRoseId) showRoseLetter(activeRoseId);
        }, 40);
      });
    }

    window.addEventListener('resize', () => {
      buildStarfield();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFantasy);
  } else {
    initFantasy();
  }
})();
