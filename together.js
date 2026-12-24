(() => {
  'use strict';

  const BAGHDAD_TZ = 'Asia/Baghdad';
  const START = { year: 2026, month: 12, day: 10 }; // 1-indexed month: 10 December 2026, 00:00 Asia/Baghdad
  const START_UTC_MS = Date.UTC(2026, 11, 10, -3, 0, 0); // 2026-12-10T00:00:00+03:00
  const MS_PER_DAY = 86400000;
  const STORAGE_SETTINGS = 'asinat_world_settings_v1';

  const baghdadPartsFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: BAGHDAD_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const baghdadDateLongFmt = new Intl.DateTimeFormat('ar-IQ', {
    timeZone: BAGHDAD_TZ,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const baghdadTimeFmt = new Intl.DateTimeFormat('ar-IQ', {
    timeZone: BAGHDAD_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function effectsAllowed() {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS);
      if (!raw) return true;
      const s = JSON.parse(raw);
      return s.effectsEnabled !== false;
    } catch (_e) {
      return true;
    }
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysInMonth(year, month1) {
    return new Date(Date.UTC(year, month1, 0)).getUTCDate();
  }

  function getBaghdadParts(date) {
    const parts = baghdadPartsFmt.formatToParts(date);
    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    return {
      year: map.year,
      month: map.month, // 1..12
      day: map.day,     // 1..31
      hour: map.hour === 24 ? 0 : map.hour,
      minute: map.minute,
      second: map.second,
    };
  }

  function addCalendarMonths(base, monthsToAdd) {
    const zeroIdx = base.month - 1 + monthsToAdd;
    const year = base.year + Math.floor(zeroIdx / 12);
    const month = ((zeroIdx % 12) + 12) % 12 + 1;
    const day = Math.min(base.day, daysInMonth(year, month));
    return { year, month, day };
  }

  function diffCalendarDays(a, b) {
    const ua = Date.UTC(a.year, a.month - 1, a.day);
    const ub = Date.UTC(b.year, b.month - 1, b.day);
    return Math.round((ub - ua) / MS_PER_DAY);
  }

  function computeTogetherStats(nowDate) {
    const now = getBaghdadParts(nowDate);
    const totalDaysSigned = diffCalendarDays(START, now);
    const hasStarted = nowDate.getTime() >= START_UTC_MS && totalDaysSigned >= 0;

    if (!hasStarted) {
      const msUntil = Math.max(0, START_UTC_MS - nowDate.getTime());
      const daysUntil = Math.ceil(msUntil / MS_PER_DAY);
      return {
        hasStarted: false,
        daysUntil,
        totalDays: 0,
        weeks: 0,
        weekRemDays: 0,
        totalMonths: 0,
        monthRemDays: 0,
        years: 0,
        yearRemMonths: 0,
        yearRemDays: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        nowParts: now,
      };
    }

    const totalDays = totalDaysSigned;
    const weeks = Math.floor(totalDays / 7);
    const weekRemDays = totalDays % 7;

    let totalMonths = (now.year - START.year) * 12 + (now.month - START.month);
    let anchor = addCalendarMonths(START, totalMonths);
    if (diffCalendarDays(anchor, now) < 0) {
      totalMonths -= 1;
      anchor = addCalendarMonths(START, totalMonths);
    }
    const monthRemDays = Math.max(0, diffCalendarDays(anchor, now));

    const years = Math.floor(totalMonths / 12);
    const yearRemMonths = totalMonths % 12;
    const yearRemDays = monthRemDays;

    return {
      hasStarted: true,
      daysUntil: 0,
      totalDays,
      weeks,
      weekRemDays,
      totalMonths,
      monthRemDays,
      years,
      yearRemMonths,
      yearRemDays,
      hours: now.hour,
      minutes: now.minute,
      seconds: now.second,
      nowParts: now,
    };
  }

  // Arabic unit labels (natural Iraqi/MSA blend)
  function arDays(n) {
    if (n === 0) return '0 أيام';
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومين';
    if (n >= 3 && n <= 10) return `${n} أيام`;
    return `${n} يوم`;
  }

  function arDaysUnit(n) {
    if (n === 1) return 'يوم';
    if (n === 2) return 'يومان';
    if (n >= 3 && n <= 10) return 'أيام';
    return 'يوماً';
  }

  function arWeeksUnit(n) {
    if (n === 1) return 'أسبوع';
    if (n === 2) return 'أسبوعان';
    if (n >= 3 && n <= 10) return 'أسابيع';
    return 'أسبوعاً';
  }

  function arMonthsUnit(n) {
    if (n === 1) return 'شهر';
    if (n === 2) return 'شهران';
    if (n >= 3 && n <= 10) return 'أشهر';
    return 'شهراً';
  }

  function arMonthsRem(n) {
    if (n === 0) return '0 أشهر';
    if (n === 1) return 'شهر واحد';
    if (n === 2) return 'شهرين';
    if (n >= 3 && n <= 10) return `${n} أشهر`;
    return `${n} شهر`;
  }

  function arYearsUnit(n) {
    if (n === 1) return 'سنة';
    if (n === 2) return 'سنتان';
    if (n >= 3 && n <= 10) return 'سنوات';
    return 'سنة';
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatMilestoneDate(y, m, d) {
    try {
      // Noon UTC safely lands on the exact same date in Asia/Baghdad (+3)
      return new Intl.DateTimeFormat('ar-IQ', {
        timeZone: BAGHDAD_TZ,
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
    } catch (_e) {
      return `${d}/${m}/${y}`;
    }
  }

  function buildMilestones(stats) {
    const items = [
      {
        title: 'بداية الحكاية',
        note: 'أول يوم جمعنا أنا وأسينات — النقطة اللي بدأ بيها كلشي حلو.',
        date: { year: 2026, month: 12, day: 10 },
      },
      {
        title: 'أول أسبوع معنا',
        note: 'سبعة أيام من السوالف الحلوة والطمأنينة.',
        date: { year: 2026, month: 12, day: 17 },
      },
      {
        title: 'أول أسبوعين معنا',
        note: 'أسبوعين مرّن بسرعة، وكل يوم بيهم كان ألطف من اللي قبله.',
        date: { year: 2026, month: 12, day: 24 },
      },
      {
        title: 'أول شهر كامل',
        note: 'شهر كامل من بداية تعارفنا وبقلبي مكانج يكبر أكثر.',
        date: addCalendarMonths(START, 1),
      },
      {
        title: 'مئة يوم من المحبة',
        note: 'مئة يوم مرّوا وضحكتج ما فارگت بالي ولا لحظة.',
        date: (() => {
          const dt = new Date(Date.UTC(2026, 11, 10 + 100, 12, 0, 0));
          return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
        })(),
      },
      {
        title: 'نصف سنة سوية',
        note: 'ستة أشهر من الاهتمام والدعاء والوجود الحلو بحياتي.',
        date: addCalendarMonths(START, 6),
      },
      {
        title: 'الذكرى السنوية الأولى',
        note: 'سنة كاملة منذ 10 ديسمبر 2026… وبداية سنوات أجمل جاية بإذن الله.',
        date: addCalendarMonths(START, 12),
      },
    ];

    // If past 1 year, also append the next upcoming anniversary year automatically
    if (stats.hasStarted && stats.years >= 1) {
      const nextYearNum = stats.years + 1;
      items.push({
        title: `الذكرى السنوية رقم ${nextYearNum}`,
        note: `${nextYearNum} سنوات من حكايتنا المستمرة بكل حب ووفاء.`,
        date: addCalendarMonths(START, nextYearNum * 12),
      });
    }

    return items.map((item) => {
      const offsetDays = diffCalendarDays(item.date, stats.nowParts);
      const reached = stats.hasStarted && offsetDays >= 0;
      const remaining = reached ? 0 : Math.max(0, -offsetDays);
      return { ...item, reached, remaining };
    });
  }

  let tickTimer = null;
  let hasAnimated = false;
  let countAnimRaf = null;
  let lastRenderedDayKey = null;

  function buildTogetherAtmosphere() {
    const sky = document.getElementById('togetherSkyLayer');
    if (!sky) return;
    sky.textContent = '';
    if (!effectsAllowed() || prefersReducedMotion()) return;

    const starCount = window.innerWidth < 640 ? 22 : 36;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < starCount; i += 1) {
      const s = document.createElement('span');
      s.className = 'together-star';
      const size = (1.5 + Math.random() * 2.5).toFixed(1);
      s.style.width = `${size}px`;
      s.style.height = `${size}px`;
      s.style.left = `${(Math.random() * 96 + 2).toFixed(1)}%`;
      s.style.top = `${(Math.random() * 92 + 4).toFixed(1)}%`;
      s.style.setProperty('--tw-dur', `${(2.8 + Math.random() * 3.8).toFixed(1)}s`);
      s.style.setProperty('--tw-delay', `${(Math.random() * 3).toFixed(1)}s`);
      frag.appendChild(s);
    }

    const heartCount = 6;
    for (let i = 0; i < heartCount; i += 1) {
      const h = document.createElement('span');
      h.className = 'together-glow-heart';
      h.textContent = '❤';
      h.style.left = `${(10 + i * 16 + Math.random() * 4).toFixed(1)}%`;
      h.style.top = `${(18 + (i % 3) * 26).toFixed(1)}%`;
      h.style.setProperty('--fh-dur', `${(5.5 + (i % 3) * 1.4).toFixed(1)}s`);
      h.style.setProperty('--fh-delay', `${(i * 0.65).toFixed(2)}s`);
      frag.appendChild(h);
    }

    sky.appendChild(frag);
  }

  function animateNumbers(targets) {
    if (countAnimRaf) {
      cancelAnimationFrame(countAnimRaf);
      countAnimRaf = null;
    }

    const applyDirect = () => {
      for (const t of targets) {
        if (t.el) t.el.textContent = String(t.value);
      }
    };

    if (prefersReducedMotion()) {
      applyDirect();
      return;
    }

    const duration = 680;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      // Ease-out cubic for gentle, calm rise
      const eased = 1 - Math.pow(1 - progress, 3);
      for (const t of targets) {
        if (t.el) {
          t.el.textContent = String(Math.round(t.value * eased));
        }
      }
      if (progress < 1) {
        countAnimRaf = requestAnimationFrame(step);
      } else {
        countAnimRaf = null;
        applyDirect();
      }
    }

    countAnimRaf = requestAnimationFrame(step);
  }

  function renderTimeline(stats) {
    const list = document.getElementById('togetherTimeline');
    if (!list) return;
    list.textContent = '';

    const items = buildMilestones(stats);
    const frag = document.createDocumentFragment();

    items.forEach((m) => {
      const li = document.createElement('li');
      li.className = `together-tl-item${m.reached ? ' reached' : ''}`;

      const dot = document.createElement('span');
      dot.className = 'together-tl-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = m.reached ? '✦' : '';

      const body = document.createElement('div');
      body.className = 'together-tl-body';

      const head = document.createElement('div');
      head.className = 'together-tl-head';

      const title = document.createElement('h3');
      title.className = 'together-tl-title';
      title.textContent = m.title;

      const status = document.createElement('span');
      status.className = `together-tl-status${m.reached ? ' done' : ''}`;
      if (m.reached) {
        status.textContent = 'تحققت ✓';
      } else if (m.remaining === 1) {
        status.textContent = 'باقي يوم واحد';
      } else if (m.remaining === 2) {
        status.textContent = 'باقي يومين';
      } else {
        status.textContent = `باقي ${m.remaining} ${arDaysUnit(m.remaining)}`;
      }

      head.append(title, status);

      const dateEl = document.createElement('p');
      dateEl.className = 'together-tl-date';
      dateEl.textContent = formatMilestoneDate(m.date.year, m.date.month, m.date.day);

      const noteEl = document.createElement('p');
      noteEl.className = 'together-tl-note';
      noteEl.textContent = m.note;

      body.append(head, dateEl, noteEl);
      li.append(dot, body);
      frag.appendChild(li);
    });

    list.appendChild(frag);
  }

  function renderTogether(animateNow) {
    const view = document.getElementById('view-together');
    if (!view) return;

    const nowDate = new Date();
    const stats = computeTogetherStats(nowDate);

    const daysEl = document.getElementById('tgDaysVal');
    const daysUnitEl = document.getElementById('tgDaysUnit');
    const daysSubEl = document.getElementById('tgDaysSub');

    const weeksEl = document.getElementById('tgWeeksVal');
    const weeksUnitEl = document.getElementById('tgWeeksUnit');
    const weeksSubEl = document.getElementById('tgWeeksSub');

    const monthsEl = document.getElementById('tgMonthsVal');
    const monthsUnitEl = document.getElementById('tgMonthsUnit');
    const monthsSubEl = document.getElementById('tgMonthsSub');

    const yearsEl = document.getElementById('tgYearsVal');
    const yearsUnitEl = document.getElementById('tgYearsUnit');
    const yearsSubEl = document.getElementById('tgYearsSub');

    const clockLineEl = document.getElementById('tgElapsedClock');
    const iraqDateEl = document.getElementById('tgIraqDateNow');
    const iraqTimeEl = document.getElementById('tgIraqTimeNow');
    const stateNoteEl = document.getElementById('tgStateNote');

    if (animateNow && !countAnimRaf) {
      animateNumbers([
        { el: daysEl, value: stats.totalDays },
        { el: weeksEl, value: stats.weeks },
        { el: monthsEl, value: stats.totalMonths },
        { el: yearsEl, value: stats.years },
      ]);
    } else if (!countAnimRaf) {
      if (daysEl) daysEl.textContent = String(stats.totalDays);
      if (weeksEl) weeksEl.textContent = String(stats.weeks);
      if (monthsEl) monthsEl.textContent = String(stats.totalMonths);
      if (yearsEl) yearsEl.textContent = String(stats.years);
    }

    if (daysUnitEl) daysUnitEl.textContent = arDaysUnit(stats.totalDays);
    if (daysSubEl) {
      daysSubEl.textContent = stats.hasStarted
        ? (stats.totalDays === 0 ? 'اليوم هو بداية حكايتنا ✨' : `مرّت على أول يوم جمعنا`)
        : `باقي ${arDays(stats.daysUntil)} على بداية التاريخ`;
    }

    if (weeksUnitEl) weeksUnitEl.textContent = arWeeksUnit(stats.weeks);
    if (weeksSubEl) {
      weeksSubEl.textContent = stats.hasStarted
        ? (stats.weekRemDays === 0
            ? (stats.weeks === 0 ? 'أول أسبوع يبدأ الآن' : 'أسابيع كاملة تماماً')
            : `و ${arDays(stats.weekRemDays)} متبقية`)
        : 'بانتظار بداية الحكاية';
    }

    if (monthsUnitEl) monthsUnitEl.textContent = arMonthsUnit(stats.totalMonths);
    if (monthsSubEl) {
      monthsSubEl.textContent = stats.hasStarted
        ? (stats.monthRemDays === 0
            ? (stats.totalMonths === 0 ? 'أول شهر يبدأ الآن' : 'أشهر كاملة تماماً')
            : `و ${arDays(stats.monthRemDays)} متبقية`)
        : 'بانتظار بداية الحكاية';
    }

    if (yearsUnitEl) yearsUnitEl.textContent = arYearsUnit(stats.years);
    if (yearsSubEl) {
      yearsSubEl.textContent = stats.hasStarted
        ? `و ${arMonthsRem(stats.yearRemMonths)} و ${arDays(stats.yearRemDays)}`
        : 'بانتظار بداية الحكاية';
    }

    if (clockLineEl) {
      if (stats.hasStarted) {
        clockLineEl.textContent = `ومع اليوم الحالي: ${pad2(stats.hours)} ساعة · ${pad2(stats.minutes)} دقيقة · ${pad2(stats.seconds)} ثانية`;
      } else {
        clockLineEl.textContent = 'العداد ينتظر دخول 10 ديسمبر 2026 بتوقيت العراق';
      }
    }

    if (iraqDateEl) {
      try {
        iraqDateEl.textContent = baghdadDateLongFmt.format(nowDate);
      } catch (_e) {
        iraqDateEl.textContent = `${stats.nowParts.year}/${pad2(stats.nowParts.month)}/${pad2(stats.nowParts.day)}`;
      }
    }

    if (iraqTimeEl) {
      try {
        iraqTimeEl.textContent = baghdadTimeFmt.format(nowDate);
      } catch (_e) {
        iraqTimeEl.textContent = `${pad2(stats.hours)}:${pad2(stats.minutes)}:${pad2(stats.seconds)}`;
      }
    }

    if (stateNoteEl) {
      if (!stats.hasStarted) {
        stateNoteEl.textContent = 'يبدو أن تاريخ جهازك قبل 10 ديسمبر 2026 — سيعمل العداد تلقائياً بمجرد حلول الموعد.';
        stateNoteEl.classList.remove('hidden');
      } else {
        stateNoteEl.classList.add('hidden');
      }
    }

    const dayKey = `${stats.nowParts.year}-${stats.nowParts.month}-${stats.nowParts.day}`;
    if (dayKey !== lastRenderedDayKey) {
      lastRenderedDayKey = dayKey;
      renderTimeline(stats);
    }
  }

  function startTicker() {
    if (tickTimer) return;
    tickTimer = setInterval(() => {
      if (document.hidden) return;
      renderTogether(false);
    }, 1000);
  }

  function stopTicker() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function isTogetherVisible() {
    const view = document.getElementById('view-together');
    return Boolean(view && view.classList.contains('active'));
  }

  function syncTogetherLifecycle(viewName) {
    if (viewName === 'together') {
      const shouldAnim = !hasAnimated;
      hasAnimated = true;
      renderTogether(shouldAnim);
      startTicker();
    } else {
      stopTicker();
    }
  }

  function initTogether() {
    buildTogetherAtmosphere();
    renderTogether(false);

    if (isTogetherVisible()) {
      hasAnimated = true;
      renderTogether(true);
      startTicker();
    }

    window.addEventListener('asinat:viewchange', (e) => {
      const view = e.detail && e.detail.view;
      syncTogetherLifecycle(view);
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isTogetherVisible()) {
        renderTogether(false);
      }
    });

    const fxBtn = document.getElementById('effectsSwitch');
    if (fxBtn) {
      fxBtn.addEventListener('click', () => {
        setTimeout(buildTogetherAtmosphere, 60);
      });
    }

    window.addEventListener('resize', buildTogetherAtmosphere);
  }

  // Expose pure calculation helper for verification tests
  window.AsinatTogether = {
    START,
    START_UTC_MS,
    BAGHDAD_TZ,
    isLeapYear,
    daysInMonth,
    getBaghdadParts,
    computeTogetherStats,
    buildMilestones,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTogether);
  } else {
    initTogether();
  }
})();
