(() => {
  'use strict';

  const STORAGE = {
    settings: 'asinat_world_settings_v1',
    state: 'asinat_world_state_v1',
    tasks: 'asinat_world_tasks_v1',
    memories: 'asinat_world_memories_v1',
    gifts: 'asinat_world_gifts_v1',
    signature: 'asinat_world_signature_v1',
    favMessages: 'asinat_world_fav_messages_v1',
  };

  const DEFAULT_SETTINGS = {
    displayName: 'أسينات',
    theme: 'dark',
    fontSize: 'normal',
    effectsEnabled: true,
    volume: 45,
    dailyOffset: 0,
  };

  const DEFAULT_STATE = {
    entered: false,
    activeView: 'home',
    lastMood: null,
    openedEnvelopes: [],
    studyMins: 25,
    breakMins: 5,
  };

  // All original messages preserved + thoughtfully expanded in the same warm voice
  const DAILY_LOVE_MESSAGES = [
    'يا {name}، وجودج بحياتي مو تفصيل عابر… وجودج نعمة أحمد ربي عليها كل يوم.',
    'مو لازم اليوم يكون مثالي، يكفيني أعرف إنج بخير وإن ابتسامتج موجودة بهالدنيا.',
    'لو أگدر اختار كل يوم شي واحد يفرحني، راح أختار أسمع صوتج وأتطمن عليج.',
    'أحب طريقتج العفوية بالكلام، والتفاصيل الصغيرة اللي تسوينها بدون ما تحسين شكد هي حلوة.',
    'إنتِ مو بس شخص أحبه… إنتِ راحتي، وهدوء بالي، والمكان اللي أرتاح بيه.',
    'تذكري اليوم إنج تستاهلين كل شي لطيف، وكل فرحة صافية، وكل اهتمام حقيقي.',
    'كل يوم أتعرف عليج أكثر، وألقى سبب جديد يخليني أحبج وأتمسك بيج أكثر.',
    'إذا نسيتي شكد إنتِ غالية عندي، ارجعي اقري هالسطر: إنتِ أغلى من ما تتصورين.',
    'أتمنى يومج يكون يشبه قلبج… نقي، دافي، ومليان راحة وطمأنينة.',
    'حتى بالصمت وياج أكو راحة ما ألقاها بأي مكان ثاني.',
    'شكراً لأن إنتِ مثل ما إنتِ، بدون تصنع وبكل هالطيبة والجمال.',
    'أحب أشوفج تضحكين، وأتمنى أكون سبب لو صغير بهالضحكة كل يوم.',
  ];

  const MESSAGE_CATEGORIES = {
    morning: [
      'صباح الخير يا أحلى {name}، أتمنى يومج يبدي بابتسامة وما ينتهي إلا وإنتِ فرحانة. ❤️',
      'صباح الورد، تذكري إنج غالية، وإن أكو شخص يتمنى لج يوم مليان راحة وفرح. 🌷',
      'يا رب يومج يكون خفيف على قلبج، وحلو مثل روحج. صباحج حب يا {name}. 💗',
      'أول أمنية اليوم؟ أشوفج مبتسمة، وكل أمورج تمشي مثل ما تتمنين. ☀️',
      'صباح الخير للإنسانة اللي وجودها يضيف للحياة لون أحلى. أحبج. 💌',
      'أتمنى تصحين مرتاحة البال، وتلقين بكل ساعة سبب صغير يفرحج. 🫶',
      'صباحج سعادة يا {name}، لا تنسين تدللين نفسج اليوم مثل ما تستاهلين. 🌸',
    ],
    evening: [
      'مساء الخير يا {name}، أتمنى يومج خلص بخير، وإذا كان متعب فخلص وراح… ارتاحي هسه. 🌙',
      'قبل ما تنامين، تذكري إنج كفيتي ووفيتي اليوم، وتستاهلين نومة هادئة وأحلام حلوة.',
      'مسائي يصير ألطف لمّا أتذكرج، حتى لو بس مرور سريع بخاطري.',
      'إذا بقى ببالج شي شاغلج الليلة، خليهه لبكرة وارتاحي هسه. سلامة قلبج عندي أهم.',
      'تصبحين على خير، وعلى راحة بال تشبه طيبة قلبج يا {name}. 🤍',
    ],
    support: [
      'يا {name}، خذي نفس عميق، ومو لازم تحلين كلشي هسه. خطوة صغيرة وحدة تكفي.',
      'إذا تعبتي اليوم، هذا ما يعني إنج ضعيفة… معناه إنج بشر وتحاولين، وأني فخور بيج.',
      'لا تقسين على نفسج أبداً. عاملي روحج بنفس اللطف اللي تعاملين بيه الناس اللي تحبيهم.',
      'مو كل يوم لازم يكون يوم إنجاز كبير، مرات يوم الراحة هو أعظم إنجاز.',
      'ثقتي بيج ما تهزها صعوبة مؤقتة… إنتِ أقوى وأحلى مما تظنين. 🤍',
    ],
    missing: [
      'أشتاق لسوالفج حتى لو ماكو موضوع مهم… بس وجودج بالكلام يفرق وياي هواية.',
      'مرات بنص اليوم أتوقف وأتمنى لو جنت يمج أحجيلج عن شي ضحكني.',
      'الاهتمام مو بس كلمة، الاهتمام إني أسأل عليج وأتطمن وأنتظر ردج بقلب فرحان.',
      'يا {name}، مكانج بقلبي ثابت وما يتغير لا بمسافة ولا بانشغال.',
      'لو الشوق ينرسل بظرف، جان صار عندج مكتبة كاملة من رسايلي إلج. 💌',
    ],
  };

  const LITTLE_RANDOM_NOTES = [
    'مو كل الناس يشبهون بعض… وإنتِ عندج شي يخليج مختلفة ومميزة. ❤️',
    'أتمنى اليوم يضحكلج مثل ما ضحكتج تفرح گلبي. 🌷',
    'إذا نسيتي شكد إنتِ غالية، ارجعي اقري هاي البطاقة: إنتِ غالية هواية. 💗',
    'أحب سوالفج العفوية، والتفاصيل الصغيرة اللي يمكن إنتِ ما تنتبهين إلها. 🫶',
    'أتمنى أكون إلج راحة وأمان، مو مجرد كلام حلو. 🤍',
    'وجودج مو تفصيل عابر… وجودج فرحة أحمد ربي عليها. ✨',
    'حتى لو يومج هادئ وما بيه شي غريب، إنتِ بحد ذاتج أجمل تفصيلة بيه.',
    'لا تنسين تشربين مي وترتاحين شوية اليوم… يهمني راحتج.',
  ];

  const ENVELOPE_NOTES = {
    1: 'لو أگدر أهديج شي، أهديج عين تشوفين بيها نفس جمالج اللي أشوفه كل يوم. ❤️',
    2: 'أحب التفاصيل البسيطة وياج؛ سوالفنا، ضحكتنا، وحتى كلمة صباح الخير منج. 🌸',
    3: 'إذا مرّ عليج يوم مو حلو، تذكري أكو مصطفى يتمنى يشوفج بخير وفرحانة دائماً. 🫶',
  };

  const MOOD_CONTENT = {
    happy: {
      title: 'يا فرحة گلبي!',
      body: 'يا فرحة گلبي، أتمنى ضحكتج تبقى وما تفارق وجهج. استمتعي بيومج الحلو، وتستاهلين كل الفرح. ❤️',
      suggestion: 'فكرة لطيفة: اكتبي هاي اللحظة الحلوة بقسم «تفاصيل ما ننساها» حتى ترجعيلها بيوم ثاني.',
    },
    sad: {
      title: 'مشاعرج مهمة وتستاهل تنسمع',
      body: 'إذا زعلانة، لا تضغطين على نفسج حتى تبينين قوية. خذي وقتج، ومشاعرج مهمة وتستاهل تنسمع. أتمنى أگدر أخفف عنج ولو شويّة. 🤍',
      suggestion: 'اقتراح هادئ: شغّلي الموسيقى الهادئة، خذي نفس عميق، ولا تجبرين نفسج تبتسمين إذا مو حابّة هسه.',
    },
    miss: {
      title: 'حضن صغير لحد ما نلتقي',
      body: 'إذا مشتاقتلي، فتره أكو قلب يتمنى يكون قريب منج ويسمع سوالفج. خلي هالرسالة حضن صغير لحد ما نلتقي. 💌',
      suggestion: 'تذكري: الشوق دليل إن أكو شخص غالي منتظر يسمع صوتج.',
    },
    tired: {
      title: 'ارتاحي… مو لازم تلحگين على كلشي',
      body: 'يبين عليج تعبانة اليوم يا {name}. اسمعي لجسمج وقلبج، وخذي استراحة بدون أي تأنيب ضمير. إنتِ تبذلين مجهود أكبر مما تتصورين، والراحة حقج.',
      suggestion: 'خطوة بسيطة: كوب دافي، دقايق هدوء بعيد عن الشاشة، ونومة زينة الليلة.',
    },
    care: {
      title: 'إنتِ تستاهلين الاهتمام كل يوم',
      body: 'إنتِ تستاهلين الاهتمام مو بس بالمناسبات، تستاهلينه بكل يوم. أتمنى تحسين دائماً بقيمتج وبمكانتج الحلوة. 🫶',
      suggestion: 'افتحي واحد من الأظرف أو اسحبي بطاقة صغيرة إذا تحبين تسمعين كلام لطيف أكثر.',
    },
    encourage: {
      title: 'أني واثق بيج يا {name}',
      body: 'حتى لو الخطوات تحسينها بطيئة أو صعبة هسه، إنتِ تمشين للأمام وهذا المهم. كل تعب يمر، وراح تجي أيام تشوفين بيها نفسج فخورة بهالصبر.',
      suggestion: 'جرّبي تضغطين زر «أحتاج دفعة أمل» بقسم الدراسة أو تسوين مهمة صغيرة وحدة بس.',
    },
  };

  const HOPE_BOOSTS = [
    'يا {name}، قيمتج أبداً ما تقاس بدرجة امتحان أو بعدد صفحات خلصتيها. إنتِ أغلى من كل الأرقام.',
    'مو مطلوب منج الكمال اليوم… مطلوب خطوة وحدة لطيفة وبس، حتى لو كانت تقرين فقرة وحدة.',
    'إذا ما كدرتي تدرسين اليوم، ما صار شي يخوف. الراحة جزء من النجاح، وبكرة بداية جديدة وهادئة.',
    'أتمنى تشوفين نفسج بنظري: إنسانة ذكية، طيبة، تحاول وتجتهد، وأني فخور بيج بكل حال.',
    'الصعب اللي واگف كدامج هسه راح يصير يوم من الأيام ذكرى تضحكين عليها وتگولين: والله عبرتها.',
    'لا تقارنين نفسج بأي أحد. إنتِ إلج وقتج وطريقتج وخطوتج الخاصة.',
    'خذي نفس، رتبي مكتبج شوية، اشربي مي، وابدي بأبسط شي. الخطوات الصغيرة تصنع المعجزات.',
  ];

  const GIFT_ITEMS = [
    {
      id: 'g1',
      label: 'الهدية الأولى',
      title: 'دعاء من القلب',
      body: 'يا رب يرزقج راحة البال يا {name}، ويفتح كدامج كل باب خير، ويحفظ ضحكتج من كل ضيق.',
    },
    {
      id: 'g2',
      label: 'الهدية الثانية',
      title: 'كلمة سرية',
      body: 'من أول ما عرفتج تغيرت نظرتي لتفاصيل صغيرة هواية… حتى الصباح صار أسمه أحلى لأن يبدي بسؤالي عليج.',
    },
    {
      id: 'g3',
      label: 'الهدية الثالثة',
      title: 'وعد اهتمام',
      body: 'كل ما تتعبين من الدنيا أو الدراسة، تذكري إن أكو مكان هادئ إسمه «عالمج» وقلب يدعي لج دائماً.',
    },
    {
      id: 'g4',
      label: 'الهدية الرابعة',
      title: 'أجمل صدفة',
      body: 'أشياء هواية بالدنيا تصير صدفة، بس إنتِ أجمل صدفة تمنيت لو تبقى بكل أيامي الجاية.',
    },
    {
      id: 'g5',
      label: 'الهدية الخامسة',
      title: 'تذكير بقيمتج',
      body: 'لا تخلين أي كلمة عابرة أو يوم صعب يقلل من ثقتج بروحج. إنتِ تستاهلين كل الحب والاحترام.',
    },
  ];

  const STARTER_MEMORIES = [
    {
      id: 'seed-1',
      title: 'أول ما انعملت هاي الصفحة',
      date: '',
      category: 'كلام حلو',
      body: 'حبيت أسوي لج مكان صغير وبسيط بس إلك، كل ما تفتحينه تذكرين إن أكو شخص يفكر بيج ويدعي تشوفين الابتسامة كل يوم.',
      createdAt: 1,
    },
    {
      id: 'seed-2',
      title: 'اتفاق الصباحيات',
      date: '',
      category: 'صباحية',
      body: 'عقد الصباحيات بيناتنا مو مجرد مزحة… هو وعد بالاهتمام والمحبة وبداية يوم حلوة كل صباح.',
      createdAt: 2,
    },
    {
      id: 'seed-3',
      title: 'ضحكتج العفوية',
      date: '',
      category: 'ضحكة',
      body: 'أكثر تفصيلة تبقى بالبال هي الضحكة العفوية اللي تطلع من القلب وتغير جو اليوم كله.',
      createdAt: 3,
    },
  ];

  // ==================== Storage Helpers ====================
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // Gracefully ignore storage quota / privacy mode errors
    }
  }

  let settings = { ...DEFAULT_SETTINGS, ...readJSON(STORAGE.settings, {}) };
  let appState = { ...DEFAULT_STATE, ...readJSON(STORAGE.state, {}) };
  if (!Array.isArray(appState.openedEnvelopes)) appState.openedEnvelopes = [];

  let tasks = readJSON(STORAGE.tasks, null);
  if (!Array.isArray(tasks)) {
    tasks = [
      { id: 't-seed-1', text: 'آخذ نفس عميق وأرتاح شوية اليوم', done: false },
    ];
    writeJSON(STORAGE.tasks, tasks);
  }

  let memories = readJSON(STORAGE.memories, null);
  if (!Array.isArray(memories)) {
    memories = STARTER_MEMORIES.slice();
    writeJSON(STORAGE.memories, memories);
  }

  let giftState = readJSON(STORAGE.gifts, { opened: [], finalOpened: false });
  if (!Array.isArray(giftState.opened)) giftState.opened = [];

  let savedSignature = readJSON(STORAGE.signature, null);

  function saveSettings() { writeJSON(STORAGE.settings, settings); }
  function saveState() { writeJSON(STORAGE.state, appState); }
  function saveTasks() { writeJSON(STORAGE.tasks, tasks); }
  function saveMemories() { writeJSON(STORAGE.memories, memories); }
  function saveGifts() { writeJSON(STORAGE.gifts, giftState); }

  function personalize(text) {
    const safeName = (settings.displayName || 'أسينات').trim() || 'أسينات';
    return String(text).replaceAll('{name}', safeName);
  }

  function getDayOfYear() {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now - start) / 86400000);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // ==================== Toast ====================
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = personalize(msg);
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 3000);
  }

  // ==================== Gentle Ambient Music (Web Audio API, Copyright-Free) ====================
  class AmbientMusicEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.isPlaying = false;
      this.timerId = null;
      this.step = 0;
      // Soft F major pentatonic music-box melody frequencies (Hz)
      this.melody = [
        349.23, 440.0, 523.25, 659.25,
        523.25, 440.0, 392.0, 523.25,
        293.66, 349.23, 440.0, 587.33,
        440.0, 392.0, 349.23, 440.0,
      ];
      this.bass = [174.61, 174.61, 130.81, 130.81, 146.83, 146.83, 196.0, 174.61];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.0001;
        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 1450;
        this.filter.connect(this.master);
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    targetGain() {
      return Math.max(0.01, Math.min(1, settings.volume / 100)) * 0.14;
    }

    setVolume() {
      if (!this.ctx || !this.master || !this.isPlaying) return;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(this.targetGain(), now + 0.18);
    }

    playNote(freq, duration, gainAmount, type = 'sine') {
      if (!this.ctx || !this.filter) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainAmount, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.filter);
      osc.start(now);
      osc.stop(now + duration + 0.08);
    }

    playChime() {
      if (!this.isPlaying) return;
      if (!this.ensureContext()) return;
      this.playNote(523.25, 1.4, 0.25, 'sine');
      setTimeout(() => this.playNote(659.25, 1.6, 0.22, 'sine'), 180);
    }

    start() {
      if (this.isPlaying) return;
      const songEl = document.getElementById('specialSongAudio');
      if (songEl && !songEl.paused) {
        songEl.pause();
      }
      if (!this.ensureContext()) {
        showToast('المتصفح ما يدعم تشغيل النغمات الهادئة.');
        return;
      }
      this.isPlaying = true;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(this.targetGain(), now + 0.5);

      const tick = () => {
        if (!this.isPlaying) return;
        const note = this.melody[this.step % this.melody.length];
        this.playNote(note, 2.4, 0.28, 'sine');
        if (this.step % 2 === 0) {
          const bassNote = this.bass[Math.floor(this.step / 2) % this.bass.length];
          this.playNote(bassNote, 3.8, 0.16, 'triangle');
        }
        this.step += 1;
      };
      tick();
      this.timerId = setInterval(tick, 1350);
      syncMusicUI();
    }

    stop() {
      this.isPlaying = false;
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      }
      syncMusicUI();
    }

    toggle() {
      if (this.isPlaying) {
        this.stop();
        showToast('تم إيقاف الموسيقى الهادئة');
      } else {
        this.start();
        showToast('تم تشغيل نغمات هادئة لكِ 🎵');
      }
    }
  }

  const music = new AmbientMusicEngine();

  function syncMusicUI() {
    const active = music.isPlaying;
    const btns = [
      document.getElementById('headerMusicBtn'),
      document.getElementById('welcomeMusicBtn'),
    ];
    btns.forEach((btn) => {
      if (btn) btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const sw = document.getElementById('musicSwitch');
    if (sw) sw.setAttribute('aria-checked', active ? 'true' : 'false');
  }

  // ==================== Floating Hearts & Celebration Effects ====================
  const effectsLayer = document.getElementById('effectsLayer');
  let floatInterval = null;
  const FLOAT_CHARS = ['♡', '✿', '❀', '♥'];
  const FLOAT_COLORS = ['#e07a9c', '#d16b8c', '#c993a6', '#d8a48e'];

  function spawnFloatingItem() {
    if (!settings.effectsEnabled || document.hidden || prefersReducedMotion() || !effectsLayer) return;
    if (effectsLayer.childElementCount > 14) return;
    const el = document.createElement('span');
    el.className = 'floating-item';
    el.textContent = FLOAT_CHARS[Math.floor(Math.random() * FLOAT_CHARS.length)];
    el.style.left = `${Math.random() * 96 + 2}vw`;
    el.style.fontSize = `${14 + Math.random() * 14}px`;
    el.style.color = FLOAT_COLORS[Math.floor(Math.random() * FLOAT_COLORS.length)];
    el.style.setProperty('--dur', `${8 + Math.random() * 5}s`);
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 70}px`);
    effectsLayer.appendChild(el);
    setTimeout(() => el.remove(), 13500);
  }

  function startEffectsLoop() {
    stopEffectsLoop();
    if (!settings.effectsEnabled || prefersReducedMotion()) return;
    spawnFloatingItem();
    floatInterval = setInterval(spawnFloatingItem, 1600);
  }

  function stopEffectsLoop() {
    if (floatInterval) {
      clearInterval(floatInterval);
      floatInterval = null;
    }
    if (effectsLayer) effectsLayer.textContent = '';
  }

  function triggerBurst(anchorEl) {
    if (!settings.effectsEnabled || prefersReducedMotion()) return;
    const rect = anchorEl ? anchorEl.getBoundingClientRect() : null;
    const originX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const originY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    const symbols = ['♡', '✿', '✨', '♥', '❀'];
    const colors = ['#d95f87', '#c94570', '#d6a564', '#e88aa8'];
    for (let i = 0; i < 12; i += 1) {
      const p = document.createElement('span');
      p.className = 'burst-item';
      p.textContent = symbols[i % symbols.length];
      p.style.left = `${originX}px`;
      p.style.top = `${originY}px`;
      p.style.color = colors[i % colors.length];
      p.style.fontSize = `${14 + Math.random() * 10}px`;
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
      const dist = 52 + Math.random() * 68;
      p.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--ty', `${Math.sin(angle) * dist - 28}px`);
      p.style.setProperty('--rot', `${(Math.random() - 0.5) * 260}deg`);
      p.style.setProperty('--dur', `${0.85 + Math.random() * 0.4}s`);
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 1350);
    }
  }

  // ==================== Theme, Font & Display Name ====================
  function applyTheme() {
    const theme = settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.getElementById('metaThemeColor');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#170f14' : '#fff8f8');

    const isDark = theme === 'dark';
    document.querySelectorAll('.icon-moon').forEach((el) => el.classList.toggle('hidden', isDark));
    document.querySelectorAll('.icon-sun').forEach((el) => el.classList.toggle('hidden', !isDark));
    const darkSw = document.getElementById('darkModeSwitch');
    if (darkSw) darkSw.setAttribute('aria-checked', isDark ? 'true' : 'false');
  }

  function applyFontSize() {
    const size = ['small', 'normal', 'large'].includes(settings.fontSize) ? settings.fontSize : 'normal';
    document.documentElement.setAttribute('data-font', size);
    document.querySelectorAll('[data-font-size]').forEach((btn) => {
      const active = btn.getAttribute('data-font-size') === size;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function applyDisplayName() {
    const name = (settings.displayName || 'أسينات').trim() || 'أسينات';
    document.title = `عالم ${name} ❤️`;
    document.querySelectorAll('[data-display-name]').forEach((el) => {
      el.textContent = name;
    });
    const input = document.getElementById('displayNameInput');
    if (input && document.activeElement !== input) {
      input.value = name;
    }
    renderDailyMessage();
    renderMessageCategory(currentMsgCat);
    if (appState.lastMood && MOOD_CONTENT[appState.lastMood]) {
      selectMood(appState.lastMood, false);
    }
    if (selectedGiftId) {
      showGiftDetail(selectedGiftId, false);
    }
    renderGifts();
  }

  // ==================== Navigation & Welcome Gate ====================
  function setWelcomeVisible(showWelcome) {
    const welcome = document.getElementById('welcomeScreen');
    const shell = document.getElementById('appShell');
    if (showWelcome) {
      welcome.classList.remove('hidden', 'leaving');
      shell.classList.add('hidden');
      appState.entered = false;
      saveState();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      welcome.classList.add('leaving');
      setTimeout(() => {
        welcome.classList.add('hidden');
        welcome.classList.remove('leaving');
        shell.classList.remove('hidden');
        switchView(appState.activeView || 'home', false);
        if (appState.activeView === 'covenant') {
          resizeSignatureCanvas();
        }
      }, 260);
      appState.entered = true;
      saveState();
    }
  }

  function switchView(viewName, scrollTop = true) {
    const valid = ['home', 'garden', 'messages', 'stars', 'music', 'gifts', 'study', 'memories', 'covenant', 'together', 'chat', 'mood', 'finale'];
    const target = valid.includes(viewName) ? viewName : 'home';
    appState.activeView = target;
    saveState();

    document.querySelectorAll('.view-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `view-${target}`);
    });
    document.querySelectorAll('.nav-link, .bottom-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === target);
    });

    if (target === 'covenant') {
      requestAnimationFrame(resizeSignatureCanvas);
    }
    window.dispatchEvent(new CustomEvent('asinat:viewchange', { detail: { view: target } }));
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  // ==================== Home Section Interactions ====================
  function renderHomeDate() {
    const label = document.getElementById('homeDateLabel');
    if (!label) return;
    try {
      const formatted = new Intl.DateTimeFormat('ar-IQ', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date());
      label.textContent = formatted;
    } catch (_err) {
      label.textContent = 'أهلاً بيج اليوم';
    }
  }

  function setupHomeHandlers() {
    const openBtn = document.getElementById('openMainLetterBtn');
    const letterBox = document.getElementById('mainLetterBox');
    openBtn.addEventListener('click', () => {
      const willOpen = letterBox.classList.contains('hidden');
      letterBox.classList.toggle('hidden', !willOpen);
      openBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      openBtn.textContent = willOpen ? 'إخفاء رسالة مصطفى' : 'افتحي رسالة مصطفى';
      if (willOpen) triggerBurst(openBtn);
    });

    const secretBtn = document.getElementById('secretRevealBtn');
    const secretBox = document.getElementById('secretBox');
    secretBtn.addEventListener('click', () => {
      const willOpen = secretBox.classList.contains('hidden');
      secretBox.classList.toggle('hidden', !willOpen);
      secretBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      secretBtn.textContent = willOpen ? 'إخفاء المفاجأة' : 'اكشفي المفاجأة';
      if (willOpen) triggerBurst(secretBtn);
    });
  }

  // ==================== Messages & Envelopes ====================
  let currentMsgCat = 'morning';
  let lastRandomIdx = -1;

  function renderDailyMessage() {
    const idx = (getDayOfYear() + (Number(settings.dailyOffset) || 0)) % DAILY_LOVE_MESSAGES.length;
    const dailyEl = document.getElementById('dailyLoveText');
    const metaEl = document.getElementById('dailyLoveMeta');
    if (dailyEl) dailyEl.textContent = personalize(DAILY_LOVE_MESSAGES[Math.abs(idx)]);
    if (metaEl) {
      const tag = settings.dailyOffset ? `رسالة اليوم · متجددة` : 'رسالة حب اليوم';
      metaEl.textContent = tag;
    }
  }

  let favMessages = readJSON(STORAGE_FAV_SAFE(), []);
  function STORAGE_FAV_SAFE() { return STORAGE.favMessages; }
  if (!Array.isArray(favMessages)) favMessages = [];

  function saveFavMessages() {
    writeJSON(STORAGE.favMessages, favMessages);
  }

  function renderMessageCategory(cat) {
    const allowed = ['morning', 'evening', 'support', 'missing', 'favorites'];
    currentMsgCat = allowed.includes(cat) ? cat : 'morning';
    const list = document.getElementById('messageCategoryList');
    if (!list) return;
    list.textContent = '';

    const labels = {
      morning: 'صباح الخير',
      evening: 'رسالة مساء',
      support: 'دعم وطمأنينة',
      missing: 'اشتياق واهتمام',
    };

    if (currentMsgCat === 'favorites') {
      if (favMessages.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'ما حفظتي أي رسالة بالمفضلة بعد — اضغطي علامة القلب بجانب أي رسالة تحبيها.';
        list.appendChild(empty);
        return;
      }
      favMessages.forEach((entry) => {
        const card = document.createElement('article');
        card.className = 'message-card';

        const head = document.createElement('div');
        head.className = 'message-card-head';

        const meta = document.createElement('div');
        meta.className = 'message-card-meta';
        meta.style.marginBottom = '0';
        meta.textContent = `${labels[entry.cat] || 'رسالة'} · محفوظة بالمفضلة`;

        const favBtn = document.createElement('button');
        favBtn.type = 'button';
        favBtn.className = 'fav-msg-btn';
        favBtn.setAttribute('aria-pressed', 'true');
        favBtn.setAttribute('aria-label', 'إزالة من المفضلة');
        favBtn.textContent = '♥';
        favBtn.addEventListener('click', () => {
          favMessages = favMessages.filter((f) => f.key !== entry.key);
          saveFavMessages();
          renderMessageCategory('favorites');
        });

        head.append(meta, favBtn);
        const body = document.createElement('p');
        body.textContent = personalize(entry.text);
        card.append(head, body);
        list.appendChild(card);
      });
      return;
    }

    MESSAGE_CATEGORIES[currentMsgCat].forEach((msg, idx) => {
      const key = `${currentMsgCat}-${idx}`;
      const isFav = favMessages.some((f) => f.key === key);

      const card = document.createElement('article');
      card.className = 'message-card';

      const head = document.createElement('div');
      head.className = 'message-card-head';

      const meta = document.createElement('div');
      meta.className = 'message-card-meta';
      meta.style.marginBottom = '0';
      meta.textContent = `${labels[currentMsgCat]} · ${idx + 1}`;

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = 'fav-msg-btn';
      favBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      favBtn.setAttribute('aria-label', isFav ? 'إزالة من المفضلة' : 'حفظ بالمفضلة');
      favBtn.textContent = isFav ? '♥' : '♡';
      favBtn.addEventListener('click', () => {
        const exists = favMessages.some((f) => f.key === key);
        if (exists) {
          favMessages = favMessages.filter((f) => f.key !== key);
          showToast('تمت الإزالة من المفضلة');
        } else {
          favMessages.unshift({ key, cat: currentMsgCat, text: msg });
          showToast('تم حفظ الرسالة بالمفضلة ❤️');
        }
        saveFavMessages();
        renderMessageCategory(currentMsgCat);
      });

      head.append(meta, favBtn);
      const body = document.createElement('p');
      body.textContent = personalize(msg);
      card.append(head, body);
      list.appendChild(card);
    });
  }

  function syncEnvelopesUI() {
    document.querySelectorAll('.envelope-btn').forEach((btn) => {
      const id = btn.getAttribute('data-env-id');
      const opened = appState.openedEnvelopes.includes(id);
      btn.classList.toggle('opened', opened);
    });
    const prog = document.getElementById('envelopesProgressText');
    if (prog) {
      const count = ['1', '2', '3'].filter((id) => appState.openedEnvelopes.includes(id)).length;
      prog.textContent = `تم فتح ${count} من 3 ظروف`;
    }
  }

  function setupMessagesHandlers() {
    renderDailyMessage();
    renderMessageCategory('morning');
    syncEnvelopesUI();

    document.getElementById('randomMessageBtn').addEventListener('click', (e) => {
      const pool = LITTLE_RANDOM_NOTES;
      let next = Math.floor(Math.random() * pool.length);
      if (pool.length > 1) {
        while (next === lastRandomIdx) next = Math.floor(Math.random() * pool.length);
      }
      lastRandomIdx = next;
      const box = document.getElementById('randomMessageBox');
      box.textContent = personalize(pool[next]);
      box.classList.remove('hidden');
      triggerBurst(e.currentTarget);
    });

    document.getElementById('showMorningTodayBtn').addEventListener('click', () => {
      const morning = MESSAGE_CATEGORIES.morning;
      const idx = (getDayOfYear() + (Number(settings.dailyOffset) || 0)) % morning.length;
      const box = document.getElementById('randomMessageBox');
      box.textContent = personalize(morning[Math.abs(idx)]);
      box.classList.remove('hidden');
    });

    const copyBtn = document.getElementById('copyDailyMsgBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const text = document.getElementById('dailyLoveText').textContent || '';
        if (!text) return;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text)
            .then(() => showToast('تم نسخ رسالة اليوم ❤️'))
            .catch(() => showToast('حددي النص وانسخيه يدوياً'));
        } else {
          showToast('حددي النص وانسخيه يدوياً');
        }
      });
    }

    document.querySelectorAll('#messageTabs .tab-btn').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('#messageTabs .tab-btn').forEach((t) => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        renderMessageCategory(tab.getAttribute('data-msg-cat'));
      });
    });

    document.querySelectorAll('.envelope-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-env-id');
        if (!appState.openedEnvelopes.includes(id)) {
          appState.openedEnvelopes.push(id);
          saveState();
          triggerBurst(btn);
        }
        syncEnvelopesUI();
        document.querySelectorAll('.envelope-btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
        btn.setAttribute('aria-expanded', 'true');

        const output = document.getElementById('envelopeOutput');
        output.textContent = personalize(ENVELOPE_NOTES[id] || '');
        output.classList.remove('hidden');
      });
    });
  }

  // ==================== Mood Check-in ====================
  function selectMood(moodKey, burst = true) {
    const content = MOOD_CONTENT[moodKey];
    if (!content) return;
    appState.lastMood = moodKey;
    saveState();

    document.querySelectorAll('.mood-btn').forEach((btn) => {
      btn.classList.toggle('selected', btn.getAttribute('data-mood') === moodKey);
    });

    const box = document.getElementById('moodResponse');
    box.setAttribute('data-mood', moodKey);
    document.getElementById('moodResponseTitle').textContent = personalize(content.title);
    document.getElementById('moodResponseBody').textContent = personalize(content.body);
    document.getElementById('moodSuggestion').textContent = personalize(content.suggestion);
    box.classList.remove('hidden');

    if (burst) {
      const btn = document.querySelector(`.mood-btn[data-mood="${moodKey}"]`);
      triggerBurst(btn);
    }
  }

  function setupMoodHandlers() {
    document.querySelectorAll('.mood-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectMood(btn.getAttribute('data-mood'), true);
      });
    });

    if (appState.lastMood && MOOD_CONTENT[appState.lastMood]) {
      selectMood(appState.lastMood, false);
    }

    const comfortBtn = document.getElementById('comfortRevealBtn');
    const comfortBox = document.getElementById('comfortLetterBox');
    comfortBtn.addEventListener('click', () => {
      const willOpen = comfortBox.classList.contains('hidden');
      comfortBox.classList.toggle('hidden', !willOpen);
      comfortBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      comfortBtn.textContent = willOpen ? 'إخفاء الرسالة' : 'أحتاج كلمة تطمّني';
    });
  }

  // ==================== Study & Encouragement ====================
  let lastHopeIdx = -1;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 86;
  let timerMode = 'study'; // 'study' | 'break'
  let timerRunning = false;
  let timerInterval = null;
  let timerRemaining = (Number(appState.studyMins) || 25) * 60;
  let timerTotal = timerRemaining;

  function formatMMSS(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const m = String(Math.floor(safe / 60)).padStart(2, '0');
    const s = String(safe % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function renderTimer() {
    const disp = document.getElementById('timerDisplay');
    const label = document.getElementById('timerModeLabel');
    const ring = document.getElementById('timerProgressRing');
    const toggleBtn = document.getElementById('timerToggleBtn');
    const switchBtn = document.getElementById('timerSwitchModeBtn');
    if (disp) disp.textContent = formatMMSS(timerRemaining);
    if (label) label.textContent = timerMode === 'study' ? 'وقت الدراسة' : 'وقت الاستراحة';
    if (toggleBtn) toggleBtn.textContent = timerRunning ? 'إيقاف مؤقت' : 'ابدئي';
    if (switchBtn) switchBtn.textContent = timerMode === 'study' ? 'وقت استراحة' : 'العودة للدراسة';
    if (ring) {
      const ratio = timerTotal > 0 ? Math.max(0, Math.min(1, timerRemaining / timerTotal)) : 0;
      ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));
    }
  }

  function stopTimer() {
    timerRunning = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    renderTimer();
  }

  function resetTimerForMode(mode = timerMode) {
    stopTimer();
    timerMode = mode;
    const mins = mode === 'study'
      ? Math.max(1, Math.min(120, Number(appState.studyMins) || 25))
      : Math.max(1, Math.min(60, Number(appState.breakMins) || 5));
    timerTotal = mins * 60;
    timerRemaining = timerTotal;
    renderTimer();
  }

  function toggleTimer() {
    if (timerRunning) {
      stopTimer();
      document.getElementById('timerGentleStatus').textContent = 'أخذتي وقفة قصيرة — كملي وقت ما ترتاحين.';
      return;
    }
    timerRunning = true;
    document.getElementById('timerGentleStatus').textContent =
      timerMode === 'study' ? 'بهدوء وتركيز بسيط… أني مؤمن بيج.' : 'استريحي، اشربي مي، ولا تفكرين بالدراسة هسه.';
    renderTimer();

    timerInterval = setInterval(() => {
      timerRemaining -= 1;
      if (timerRemaining <= 0) {
        stopTimer();
        timerRemaining = 0;
        renderTimer();
        music.playChime();
        triggerBurst(document.getElementById('timerDisplay'));
        if (timerMode === 'study') {
          showToast('عاشوا يا {name}! كملتي جلسة حلوة — خذي استراحة تستاهلينها 🤍');
          document.getElementById('timerGentleStatus').textContent = 'أنجزتي جلسة دراسة لطيفة. ارتاحي شوية هسه!';
        } else {
          showToast('انتهت الاستراحة اللطيفة — ابدي بس إذا تحسين نفسج مرتاحة.');
          document.getElementById('timerGentleStatus').textContent = 'جاهزة لجلسة ثانية بهدوء؟ أو تكدرين ترتاحين أكثر.';
        }
        return;
      }
      renderTimer();
    }, 1000);
  }

  function renderTasks() {
    const list = document.getElementById('taskList');
    const empty = document.getElementById('taskEmptyState');
    const summary = document.getElementById('taskSummaryText');
    if (!list) return;
    list.textContent = '';

    const doneCount = tasks.filter((t) => t.done).length;
    if (tasks.length === 0) {
      empty.classList.remove('hidden');
      summary.textContent = '';
      return;
    }
    empty.classList.add('hidden');
    summary.textContent = doneCount > 0
      ? `أنجزتي ${doneCount} ${doneCount === 1 ? 'خطوة حلوة' : 'خطوات حلوة'} اليوم — فخور بيج.`
      : 'حتى خطوة واحدة صغيرة اليوم تستاهل تقدير.';

    tasks.forEach((task) => {
      const li = document.createElement('li');
      li.className = `task-item${task.done ? ' done' : ''}`;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'task-check';
      cb.checked = Boolean(task.done);
      cb.setAttribute('aria-label', `تحديد المهمة: ${task.text}`);
      cb.addEventListener('change', () => {
        task.done = cb.checked;
        saveTasks();
        renderTasks();
        if (task.done) {
          triggerBurst(li);
          showToast('فخور بيج يا {name}! حتى الخطوة الصغيرة تفرق هواية ❤️');
        }
      });

      const span = document.createElement('span');
      span.className = 'task-text';
      span.textContent = task.text;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-danger-ghost';
      del.textContent = 'حذف';
      del.setAttribute('aria-label', `حذف المهمة: ${task.text}`);
      del.addEventListener('click', () => {
        tasks = tasks.filter((t) => t.id !== task.id);
        saveTasks();
        renderTasks();
      });

      li.append(cb, span, del);
      list.appendChild(li);
    });
  }

  function setupStudyHandlers() {
    const studyInput = document.getElementById('studyMinsInput');
    const breakInput = document.getElementById('breakMinsInput');
    studyInput.value = String(appState.studyMins || 25);
    breakInput.value = String(appState.breakMins || 5);
    resetTimerForMode('study');

    document.getElementById('hopeBoostBtn').addEventListener('click', (e) => {
      let next = Math.floor(Math.random() * HOPE_BOOSTS.length);
      if (HOPE_BOOSTS.length > 1) {
        while (next === lastHopeIdx) next = Math.floor(Math.random() * HOPE_BOOSTS.length);
      }
      lastHopeIdx = next;
      const box = document.getElementById('hopeNoteBox');
      box.textContent = personalize(HOPE_BOOSTS[next]);
      box.classList.remove('hidden');
      triggerBurst(e.currentTarget);
    });

    document.getElementById('timerToggleBtn').addEventListener('click', toggleTimer);
    document.getElementById('timerResetBtn').addEventListener('click', () => {
      resetTimerForMode(timerMode);
      document.getElementById('timerGentleStatus').textContent = 'خذي وقتج براحتج، وماكو أي استعجال.';
    });
    document.getElementById('timerSwitchModeBtn').addEventListener('click', () => {
      resetTimerForMode(timerMode === 'study' ? 'break' : 'study');
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [s, b] = btn.getAttribute('data-preset').split(',').map(Number);
        appState.studyMins = s;
        appState.breakMins = b;
        saveState();
        studyInput.value = String(s);
        breakInput.value = String(b);
        resetTimerForMode('study');
        showToast(`تم ضبط المؤقت: ${s} دقيقة دراسة و ${b} استراحة`);
      });
    });

    studyInput.addEventListener('change', () => {
      const val = Math.max(1, Math.min(120, Math.round(Number(studyInput.value) || 25)));
      studyInput.value = String(val);
      appState.studyMins = val;
      saveState();
      if (timerMode === 'study' && !timerRunning) resetTimerForMode('study');
    });

    breakInput.addEventListener('change', () => {
      const val = Math.max(1, Math.min(60, Math.round(Number(breakInput.value) || 5)));
      breakInput.value = String(val);
      appState.breakMins = val;
      saveState();
      if (timerMode === 'break' && !timerRunning) resetTimerForMode('break');
    });

    renderTasks();
    document.getElementById('taskForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('taskInput');
      const text = input.value.trim();
      if (!text) return;
      tasks.unshift({ id: `t-${Date.now()}`, text, done: false });
      input.value = '';
      saveTasks();
      renderTasks();
    });
  }

  // ==================== Surprise Gift Box ====================
  let selectedGiftId = null;

  function showGiftDetail(giftId, burst = false) {
    const gift = GIFT_ITEMS.find((g) => g.id === giftId);
    if (!gift) return;
    selectedGiftId = giftId;
    document.getElementById('giftDetailTitle').textContent = personalize(gift.title);
    document.getElementById('giftDetailBody').textContent = personalize(gift.body);
    document.getElementById('giftDetailBox').classList.remove('hidden');
    if (burst) {
      const tile = document.querySelector(`.gift-tile[data-gift-id="${giftId}"]`);
      triggerBurst(tile);
    }
  }

  function renderGifts() {
    const grid = document.getElementById('giftsGrid');
    const progText = document.getElementById('giftsProgressText');
    const progFill = document.getElementById('giftsProgressFill');
    const finalCard = document.getElementById('finalGiftCard');
    const finalBtn = document.getElementById('finalGiftBtn');
    const finalIcon = document.getElementById('finalGiftIcon');
    const finalHint = document.getElementById('finalGiftHint');
    const finalReveal = document.getElementById('finalGiftReveal');
    if (!grid) return;

    grid.textContent = '';
    const openedCount = GIFT_ITEMS.filter((g) => giftState.opened.includes(g.id)).length;
    progText.textContent = `تم فتح ${openedCount} من ${GIFT_ITEMS.length} هدايا`;
    progFill.style.width = `${(openedCount / GIFT_ITEMS.length) * 100}%`;

    GIFT_ITEMS.forEach((gift) => {
      const isOpened = giftState.opened.includes(gift.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gift-tile${isOpened ? ' opened' : ''}`;
      btn.setAttribute('data-gift-id', gift.id);

      const icon = document.createElement('span');
      icon.className = 'gift-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = isOpened ? '💝' : '🎁';

      const label = document.createElement('span');
      label.className = 'gift-label';
      label.textContent = gift.label;

      const state = document.createElement('span');
      state.className = 'gift-state';
      state.textContent = isOpened ? gift.title : 'مغلقة — اضغطي للفتح';

      btn.append(icon, label, state);
      btn.addEventListener('click', () => {
        const firstOpen = !giftState.opened.includes(gift.id);
        if (firstOpen) {
          btn.classList.add('opening');
          giftState.opened.push(gift.id);
          saveGifts();
          setTimeout(() => {
            renderGifts();
            showGiftDetail(gift.id, true);
          }, 260);
        } else {
          showGiftDetail(gift.id, false);
        }
      });

      grid.appendChild(btn);
    });

    const allOpened = openedCount === GIFT_ITEMS.length;
    finalCard.classList.toggle('unlocked', allOpened);
    finalBtn.disabled = !allOpened;

    if (!allOpened) {
      finalIcon.textContent = '🔒';
      finalHint.textContent = `تفتح بعد ما تكملين فتح الهدايا الباقية (${GIFT_ITEMS.length - openedCount}).`;
      finalReveal.classList.add('hidden');
    } else if (!giftState.finalOpened) {
      finalIcon.textContent = '🎁';
      finalHint.textContent = 'انفتحت المفاجأة الأخيرة! اضغطي على الهدية.';
      finalReveal.classList.add('hidden');
    } else {
      finalIcon.textContent = '💖';
      finalHint.textContent = personalize('وصلتي للمفاجأة الأخيرة — أحبج يا {name}.');
      finalReveal.classList.remove('hidden');
    }
  }

  function setupGiftsHandlers() {
    renderGifts();
    document.getElementById('finalGiftBtn').addEventListener('click', (e) => {
      if (giftState.opened.length < GIFT_ITEMS.length) return;
      giftState.finalOpened = true;
      saveGifts();
      renderGifts();
      triggerBurst(e.currentTarget);
      showToast('فتحتي هديتي الأخيرة يا {name} ❤️');
    });

    document.getElementById('resetGiftsBtn').addEventListener('click', () => {
      giftState = { opened: [], finalOpened: false };
      selectedGiftId = null;
      saveGifts();
      document.getElementById('giftDetailBox').classList.add('hidden');
      renderGifts();
      showToast('تمت إعادة تغليف الهدايا من جديد');
    });
  }

  // ==================== Text-Only Memories ====================
  let pendingDeleteMemoryId = null;

  function renderMemories() {
    const grid = document.getElementById('memoriesGrid');
    const empty = document.getElementById('memoriesEmptyState');
    const query = (document.getElementById('memorySearchInput').value || '').trim().toLowerCase();
    const filterCat = document.getElementById('memoryFilterSelect').value;
    if (!grid) return;

    grid.textContent = '';
    const filtered = memories
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .filter((m) => {
        if (filterCat !== 'all' && m.category !== filterCat) return false;
        if (!query) return true;
        return `${m.title || ''} ${m.body || ''} ${m.category || ''} ${m.date || ''}`.toLowerCase().includes(query);
      });

    if (filtered.length === 0) {
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    filtered.forEach((mem) => {
      const card = document.createElement('article');
      card.className = 'memory-card';

      const meta = document.createElement('div');
      meta.className = 'memory-meta';
      meta.textContent = mem.date ? `${mem.category || 'ذكرى'} · ${mem.date}` : `${mem.category || 'ذكرى'}`;
      card.appendChild(meta);

      if (mem.title) {
        const title = document.createElement('h3');
        title.className = 'memory-title';
        title.textContent = mem.title;
        card.appendChild(title);
      }

      const body = document.createElement('p');
      body.className = 'memory-body';
      body.textContent = mem.body;
      card.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'memory-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-sm';
      editBtn.textContent = 'تعديل';
      editBtn.addEventListener('click', () => {
        document.getElementById('memoryEditId').value = mem.id;
        document.getElementById('memoryTitleInput').value = mem.title || '';
        document.getElementById('memoryDateInput').value = mem.date || '';
        document.getElementById('memoryCategoryInput').value = mem.category || 'كلام حلو';
        document.getElementById('memoryBodyInput').value = mem.body || '';
        document.getElementById('memoryFormHeading').textContent = 'تعديل الذكرى';
        document.getElementById('memorySubmitBtn').textContent = 'حفظ التعديل';
        document.getElementById('memoryCancelEditBtn').classList.remove('hidden');
        document.getElementById('memoryBodyInput').focus();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger-ghost';
      delBtn.textContent = pendingDeleteMemoryId === mem.id ? 'تأكيد الحذف؟' : 'حذف';
      delBtn.addEventListener('click', () => {
        if (pendingDeleteMemoryId !== mem.id) {
          pendingDeleteMemoryId = mem.id;
          renderMemories();
          setTimeout(() => {
            if (pendingDeleteMemoryId === mem.id) {
              pendingDeleteMemoryId = null;
              renderMemories();
            }
          }, 4000);
          return;
        }
        memories = memories.filter((item) => item.id !== mem.id);
        pendingDeleteMemoryId = null;
        saveMemories();
        renderMemories();
        showToast('تم حذف الذكرى');
      });

      actions.append(editBtn, delBtn);
      card.appendChild(actions);
      grid.appendChild(card);
    });
  }

  function resetMemoryForm() {
    document.getElementById('memoryEditId').value = '';
    document.getElementById('memoryForm').reset();
    document.getElementById('memoryFormHeading').textContent = 'أضيفي ذكرى مكتوبة';
    document.getElementById('memorySubmitBtn').textContent = 'حفظ الذكرى';
    document.getElementById('memoryCancelEditBtn').classList.add('hidden');
  }

  function setupMemoriesHandlers() {
    renderMemories();
    document.getElementById('memoryForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = document.getElementById('memoryEditId').value;
      const title = document.getElementById('memoryTitleInput').value.trim();
      const date = document.getElementById('memoryDateInput').value;
      const category = document.getElementById('memoryCategoryInput').value;
      const body = document.getElementById('memoryBodyInput').value.trim();
      if (!body) return;

      if (editId) {
        const target = memories.find((m) => m.id === editId);
        if (target) {
          target.title = title;
          target.date = date;
          target.category = category;
          target.body = body;
        }
        showToast('تم تحديث الذكرى ❤️');
      } else {
        memories.push({
          id: `mem-${Date.now()}`,
          title,
          date,
          category,
          body,
          createdAt: Date.now(),
        });
        showToast('انحفظت الذكرى بدفتركم ❤️');
      }
      saveMemories();
      resetMemoryForm();
      renderMemories();
    });

    document.getElementById('memoryCancelEditBtn').addEventListener('click', resetMemoryForm);
    document.getElementById('memorySearchInput').addEventListener('input', renderMemories);
    document.getElementById('memoryFilterSelect').addEventListener('change', renderMemories);
  }

  // ==================== Covenant Optional Signature Pad ====================
  let sigDrawing = false;
  let sigHasInk = false;
  let sigCtx = null;

  function resizeSignatureCanvas() {
    const canvas = document.getElementById('signatureCanvas');
    if (!canvas || canvas.offsetParent === null) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(220, canvas.clientWidth || 320);
    const height = 112;
    if (canvas.width === Math.round(width * dpr) && canvas.height === Math.round(height * dpr)) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    sigCtx = canvas.getContext('2d');
    sigCtx.scale(dpr, dpr);
    sigCtx.lineWidth = 2.2;
    sigCtx.lineCap = 'round';
    sigCtx.lineJoin = 'round';
    sigCtx.strokeStyle = settings.theme === 'dark' ? '#f4d3de' : '#8b2042';
    sigHasInk = false;
  }

  function clearSignatureCanvas() {
    const canvas = document.getElementById('signatureCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    sigHasInk = false;
  }

  function renderSavedSignature() {
    const display = document.getElementById('signatureDisplayArea');
    const editor = document.getElementById('signatureEditorArea');
    const typedEl = document.getElementById('savedTypedSig');
    const imgEl = document.getElementById('savedDrawnSig');
    const dateEl = document.getElementById('savedSigDate');

    if (!savedSignature) {
      display.classList.add('hidden');
      editor.classList.remove('hidden');
      requestAnimationFrame(resizeSignatureCanvas);
      return;
    }

    display.classList.remove('hidden');
    editor.classList.add('hidden');

    if (savedSignature.typedName) {
      typedEl.textContent = savedSignature.typedName;
      typedEl.classList.remove('hidden');
    } else {
      typedEl.classList.add('hidden');
    }

    if (savedSignature.dataUrl && savedSignature.dataUrl.startsWith('data:image/png;base64,')) {
      imgEl.src = savedSignature.dataUrl;
      imgEl.classList.remove('hidden');
    } else {
      imgEl.removeAttribute('src');
      imgEl.classList.add('hidden');
    }

    dateEl.textContent = savedSignature.signedAt ? `تم التوقيع باختيارها في ${savedSignature.signedAt}` : 'تم التوقيع باختيارها';
  }

  function setupCovenantHandlers() {
    const canvas = document.getElementById('signatureCanvas');
    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      resizeSignatureCanvas();
      if (!sigCtx) return;
      sigCtx.strokeStyle = settings.theme === 'dark' ? '#f4d3de' : '#8b2042';
      sigDrawing = true;
      canvas.setPointerCapture(e.pointerId);
      const pos = getPos(e);
      sigCtx.beginPath();
      sigCtx.moveTo(pos.x, pos.y);
      e.preventDefault();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!sigDrawing || !sigCtx) return;
      const pos = getPos(e);
      sigCtx.lineTo(pos.x, pos.y);
      sigCtx.stroke();
      sigHasInk = true;
      e.preventDefault();
    });

    const endDraw = () => {
      sigDrawing = false;
    };
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);

    document.getElementById('clearCanvasBtn').addEventListener('click', clearSignatureCanvas);

    document.getElementById('saveSignatureBtn').addEventListener('click', () => {
      const typedName = document.getElementById('optionalSigName').value.trim();
      if (!typedName && !sigHasInk) {
        showToast('اكتبي اسمج أو ارسمي توقيع بسيط إذا تحبين التوقيع.');
        return;
      }
      let signedAt = '';
      try {
        signedAt = new Intl.DateTimeFormat('ar-IQ', { dateStyle: 'medium' }).format(new Date());
      } catch (_err) {
        signedAt = new Date().toLocaleDateString();
      }
      savedSignature = {
        typedName,
        dataUrl: sigHasInk ? canvas.toDataURL('image/png') : '',
        signedAt,
      };
      writeJSON(STORAGE.signature, savedSignature);
      renderSavedSignature();
      triggerBurst(document.getElementById('signatureDisplayArea'));
      showToast('تم حفظ توقيعج باختيارج ❤️');
    });

    document.getElementById('removeSignatureBtn').addEventListener('click', () => {
      savedSignature = null;
      writeJSON(STORAGE.signature, null);
      document.getElementById('optionalSigName').value = '';
      clearSignatureCanvas();
      renderSavedSignature();
      showToast('تم مسح التوقيع');
    });

    renderSavedSignature();
  }

  // ==================== Settings Drawer ====================
  let lastFocusedBeforeDrawer = null;

  function openSettings() {
    lastFocusedBeforeDrawer = document.activeElement;
    document.getElementById('settingsBackdrop').classList.add('open');
    const drawer = document.getElementById('settingsDrawer');
    drawer.classList.add('open');
    drawer.focus();
  }

  function closeSettings() {
    document.getElementById('settingsBackdrop').classList.remove('open');
    document.getElementById('settingsDrawer').classList.remove('open');
    if (lastFocusedBeforeDrawer && typeof lastFocusedBeforeDrawer.focus === 'function') {
      lastFocusedBeforeDrawer.focus();
    }
  }

  function toggleTheme() {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    saveSettings();
    applyTheme();
  }

  function setupSettingsHandlers() {
    document.getElementById('openSettingsBtn').addEventListener('click', openSettings);
    document.getElementById('closeSettingsBtn').addEventListener('click', closeSettings);
    document.getElementById('settingsBackdrop').addEventListener('click', closeSettings);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('settingsDrawer').classList.contains('open')) {
        closeSettings();
      }
    });

    document.getElementById('saveDisplayNameBtn').addEventListener('click', () => {
      const val = document.getElementById('displayNameInput').value.trim();
      settings.displayName = val || 'أسينات';
      saveSettings();
      applyDisplayName();
      showToast('تم تحديث اسم العرض إلى {name}');
    });

    document.getElementById('darkModeSwitch').addEventListener('click', toggleTheme);
    document.getElementById('headerThemeBtn').addEventListener('click', toggleTheme);
    document.getElementById('welcomeThemeBtn').addEventListener('click', toggleTheme);

    document.getElementById('musicSwitch').addEventListener('click', () => music.toggle());
    document.getElementById('headerMusicBtn').addEventListener('click', () => music.toggle());
    document.getElementById('welcomeMusicBtn').addEventListener('click', () => music.toggle());

    const vol = document.getElementById('volumeRange');
    vol.value = String(settings.volume ?? 45);
    vol.addEventListener('input', () => {
      settings.volume = Number(vol.value);
      saveSettings();
      music.setVolume();
    });

    const fxSwitch = document.getElementById('effectsSwitch');
    fxSwitch.setAttribute('aria-checked', settings.effectsEnabled ? 'true' : 'false');
    fxSwitch.addEventListener('click', () => {
      settings.effectsEnabled = !settings.effectsEnabled;
      saveSettings();
      fxSwitch.setAttribute('aria-checked', settings.effectsEnabled ? 'true' : 'false');
      if (settings.effectsEnabled) {
        startEffectsLoop();
        showToast('تم تشغيل المؤثرات اللطيفة');
      } else {
        stopEffectsLoop();
        showToast('تم إيقاف المؤثرات');
      }
    });

    document.querySelectorAll('[data-font-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.fontSize = btn.getAttribute('data-font-size');
        saveSettings();
        applyFontSize();
      });
    });

    document.getElementById('resetDailyMessagesBtn').addEventListener('click', () => {
      settings.dailyOffset = ((Number(settings.dailyOffset) || 0) + 1) % DAILY_LOVE_MESSAGES.length;
      saveSettings();
      renderDailyMessage();
      showToast('تم تجديد الرسائل اليومية برسالة مختلفة 💌');
    });

    document.getElementById('goCovenantFromSettings').addEventListener('click', () => {
      closeSettings();
      switchView('covenant');
    });
  }

  // ==================== Boot ====================
  function init() {
    applyTheme();
    applyFontSize();
    renderHomeDate();
    applyDisplayName();

    document.getElementById('enterWorldBtn').addEventListener('click', (e) => {
      triggerBurst(e.currentTarget);
      setWelcomeVisible(false);
    });

    document.getElementById('brandHomeBtn').addEventListener('click', () => {
      setWelcomeVisible(true);
    });

    document.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        switchView(el.getAttribute('data-nav'));
      });
    });

    setupHomeHandlers();
    setupSongGiftHandlers();
    setupMessagesHandlers();
    setupMoodHandlers();
    setupStudyHandlers();
    setupGiftsHandlers();
    setupMemoriesHandlers();
    setupCovenantHandlers();
    setupSettingsHandlers();

    let requestedView = null;
    try {
      const params = new URLSearchParams(window.location.search);
      const qView = params.get('view');
      if (qView === 'chat') requestedView = 'chat';
    } catch (_e) {}

    if (requestedView === 'chat') {
      document.getElementById('welcomeScreen').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      appState.entered = true;
      saveState();
      switchView('chat', false);
    } else if (appState.entered) {
      document.getElementById('welcomeScreen').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      switchView(appState.activeView || 'home', false);
    }

    startEffectsLoop();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (floatInterval) clearInterval(floatInterval);
      } else if (settings.effectsEnabled) {
        startEffectsLoop();
      }
    });

    window.addEventListener('resize', () => {
      if (appState.activeView === 'covenant') {
        resizeSignatureCanvas();
      }
    });
  }

  // ==================== Special Musical Gift Player ====================
  function formatAudioTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const total = Math.floor(seconds);
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  const MUSIC_PLAYLIST = [
    {
      id: 'asinat-song',
      title: 'أغنية خاصة لـ أسينات',
      subtitle: 'الأغنية المهداة الأساسية • asinat-song.m4a',
      src: './public/audio/asinat-song.m4a',
      cover: null,
      theme: 'cover-theme-1',
      durationLabel: '03:38',
      durationSec: 217.69,
      isDedicated: true,
    },
    {
      id: 'track-YOSuVdRpaNE',
      title: 'YOSuVdRpaNE',
      subtitle: 'اسم مبدئي • YOSuVdRpaNE.m4a',
      src: './public/audio/YOSuVdRpaNE_18eda49e.m4a',
      cover: null,
      theme: 'cover-theme-2',
      durationLabel: '03:23',
      durationSec: 202.86,
      isDedicated: false,
    },
    {
      id: 'track-_UOL3QO45mc',
      title: '_UOL3QO45mc',
      subtitle: 'اسم مبدئي • _UOL3QO45mc.m4a',
      src: './public/audio/_UOL3QO45mc_7422e5a1.m4a',
      cover: null,
      theme: 'cover-theme-3',
      durationLabel: '04:27',
      durationSec: 266.71,
      isDedicated: false,
    },
    {
      id: 'track-cW0ID-w1d3s',
      title: 'cW0ID-w1d3s',
      subtitle: 'اسم مبدئي • cW0ID-w1d3s.m4a',
      src: './public/audio/cW0ID-w1d3s_a8cb62db.m4a',
      cover: null,
      theme: 'cover-theme-4',
      durationLabel: '02:57',
      durationSec: 177.47,
      isDedicated: false,
    },
    {
      id: 'track-CHDKn_yGKlU',
      title: 'CHDKn_yGKlU (1)',
      subtitle: 'اسم مبدئي • CHDKn_yGKlU (1).m4a',
      src: './public/audio/CHDKn_yGKlU__1__1fc8d76b.m4a',
      cover: null,
      theme: 'cover-theme-5',
      durationLabel: '03:33',
      durationSec: 212.65,
      isDedicated: false,
    },
    {
      id: 'track-b2vxSfbuA8o',
      title: 'b2vxSfbuA8o',
      subtitle: 'اسم مبدئي • b2vxSfbuA8o.m4a',
      src: './public/audio/b2vxSfbuA8o_cfe9eb7d.m4a',
      cover: null,
      theme: 'cover-theme-6',
      durationLabel: '04:22',
      durationSec: 261.62,
      isDedicated: false,
    },
  ];

  function createMusicNoteSvg(size) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M9 18V5l12-2v13');
    const c1 = document.createElementNS(ns, 'circle');
    c1.setAttribute('cx', '6');
    c1.setAttribute('cy', '18');
    c1.setAttribute('r', '3');
    const c2 = document.createElementNS(ns, 'circle');
    c2.setAttribute('cx', '18');
    c2.setAttribute('cy', '16');
    c2.setAttribute('r', '3');

    svg.appendChild(path);
    svg.appendChild(c1);
    svg.appendChild(c2);
    return svg;
  }

  function renderTrackCoverContent(container, track, iconSize) {
    while (container.firstChild) container.removeChild(container.firstChild);
    const showFallback = () => {
      while (container.firstChild) container.removeChild(container.firstChild);
      const disc = document.createElement('span');
      disc.className = 'playlist-cover-disc';
      disc.appendChild(createMusicNoteSvg(iconSize));
      container.appendChild(disc);
    };
    if (track.cover) {
      const img = document.createElement('img');
      img.className = 'playlist-cover-img';
      img.src = track.cover;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', showFallback, { once: true });
      container.appendChild(img);
    } else {
      showFallback();
    }
  }

  function getTrackDisplayTitle(track) {
    if (track.isDedicated) {
      const nameEl = document.querySelector('[data-display-name]');
      const name = (nameEl && nameEl.textContent && nameEl.textContent.trim()) || 'أسينات';
      return `أغنية خاصة لـ ${name}`;
    }
    return track.title;
  }

  function setupSongGiftHandlers() {
    const cardBtn = document.getElementById('songGiftCardBtn');
    const reveal = document.getElementById('songGiftReveal');
    const cardSub = document.getElementById('songGiftCardSub');
    const audio = document.getElementById('specialSongAudio');
    const playPauseBtn = document.getElementById('songPlayPauseBtn');
    const prevBtn = document.getElementById('songPrevBtn');
    const nextBtn = document.getElementById('songNextBtn');
    const replayBtn = document.getElementById('songReplayBtn');
    const seekBar = document.getElementById('songSeekBar');
    const curTimeEl = document.getElementById('songCurrentTime');
    const durationEl = document.getElementById('songDuration');
    const statusEl = document.getElementById('songStatusText');
    const volBar = document.getElementById('songVolumeBar');
    const volLabel = document.getElementById('songVolumeLabel');
    const muteBtn = document.getElementById('songMuteBtn');
    const jumpBtn = document.getElementById('jumpToSongBtn');
    const titleEl = document.getElementById('songTrackTitle');
    const subEl = document.getElementById('songTrackSub');
    const counterEl = document.getElementById('songTrackCounter');
    const activeCoverEl = document.getElementById('songActiveCover');
    const playlistListEl = document.getElementById('musicPlaylistList');
    const playlistCountEl = document.getElementById('playlistCountLabel');
    if (!audio || !cardBtn || !reveal || !playPauseBtn) return;

    let isSeeking = false;
    let lastNonZeroVolume = 0.8;
    let currentTrackIndex = 0;

    audio.volume = 0.8;

    const eqEl = document.getElementById('songEqualizer');
    const loopBtn = document.getElementById('songLoopBtn');
    const miniBar = document.getElementById('miniPlayerBar');
    const miniToggleBtn = document.getElementById('miniPlayerToggleBtn');
    const miniJumpBtn = document.getElementById('miniPlayerJumpBtn');
    const miniTitleEl = document.getElementById('miniPlayerTitleText');

    function getCurrentTrack() {
      return MUSIC_PLAYLIST[currentTrackIndex] || MUSIC_PLAYLIST[0];
    }

    function syncMiniBar() {
      if (!miniBar) return;
      const playing = !audio.paused && !audio.ended;
      const inMusicRoom = appState.activeView === 'music';
      miniBar.classList.toggle('hidden', !playing || inMusicRoom);
      if (miniTitleEl) {
        miniTitleEl.textContent = `🎵 ${getTrackDisplayTitle(getCurrentTrack())}`;
      }
    }

    function syncPlaylistActiveUI() {
      if (!playlistListEl) return;
      const playing = !audio.paused && !audio.ended;
      const buttons = playlistListEl.querySelectorAll('.playlist-item-btn');
      buttons.forEach((btn, idx) => {
        const isActive = idx === currentTrackIndex;
        btn.classList.toggle('is-active', isActive);
        btn.classList.toggle('is-playing', isActive && playing);
        btn.setAttribute('aria-current', isActive ? 'true' : 'false');
        const badge = btn.querySelector('.playlist-state-badge');
        if (badge) {
          if (isActive && playing) {
            badge.textContent = 'تُعزف الآن';
            badge.classList.remove('hidden');
          } else if (isActive) {
            badge.textContent = 'مختارة';
            badge.classList.remove('hidden');
          } else {
            badge.textContent = '';
            badge.classList.add('hidden');
          }
        }
      });
    }

    function syncTrackMetaUI() {
      const track = getCurrentTrack();
      if (titleEl) titleEl.textContent = getTrackDisplayTitle(track);
      if (subEl) subEl.textContent = track.subtitle;
      if (counterEl) counterEl.textContent = `${currentTrackIndex + 1} / ${MUSIC_PLAYLIST.length}`;
      if (activeCoverEl) {
        activeCoverEl.className = `playlist-cover audio-active-cover ${track.theme}`;
        renderTrackCoverContent(activeCoverEl, track, 24);
      }
      if (durationEl && (!Number.isFinite(audio.duration) || audio.duration <= 0)) {
        durationEl.textContent = track.durationLabel || '00:00';
      }
      syncPlaylistActiveUI();
      syncMiniBar();
    }

    function syncPlayUI() {
      const playing = !audio.paused && !audio.ended;
      playPauseBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      playPauseBtn.setAttribute('aria-label', playing ? 'إيقاف الأغنية مؤقتاً' : 'تشغيل الأغنية');
      playPauseBtn.querySelector('.song-icon-play').classList.toggle('hidden', playing);
      playPauseBtn.querySelector('.song-icon-pause').classList.toggle('hidden', !playing);
      cardBtn.classList.toggle('playing', playing);
      if (eqEl) eqEl.classList.toggle('active', playing && settings.effectsEnabled !== false);
      syncPlaylistActiveUI();
      syncMiniBar();
    }

    function attemptPlay(successMessage) {
      if (music.isPlaying) music.stop();
      if (audio.ended) audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            statusEl.textContent = successMessage || 'تُعزف الآن بكل حب ❤️';
            syncPlayUI();
          })
          .catch(() => {
            statusEl.textContent = 'اضغطي مرة ثانية للتشغيل أو تأكدي من دعم المتصفح للملف الصوتي.';
            syncPlayUI();
          });
      }
    }

    function loadTrack(index, shouldPlay, openCard) {
      const safeLen = MUSIC_PLAYLIST.length;
      currentTrackIndex = ((index % safeLen) + safeLen) % safeLen;
      const track = getCurrentTrack();

      if (openCard) openGiftCard(false);

      // Always assign audio.src directly (avoid stale <source type="audio/mp4"> blocking WebM/Opus tracks)
      const currentAttr = audio.getAttribute('src') || '';
      if (currentAttr !== track.src) {
        audio.pause();
        audio.setAttribute('src', track.src);
        audio.load();
      } else {
        audio.currentTime = 0;
      }

      seekBar.value = '0';
      seekBar.max = String(track.durationSec || 100);
      curTimeEl.textContent = '00:00';
      durationEl.textContent = track.durationLabel || '00:00';
      statusEl.textContent = shouldPlay ? 'جارِ التحميل والتشغيل...' : 'جاهزة للتشغيل وقت ما تحبين';
      syncTrackMetaUI();
      syncPlayUI();

      if (shouldPlay) {
        attemptPlay(`تُعزف الآن: ${getTrackDisplayTitle(track)} ❤️`);
      }
    }

    function renderPlaylist() {
      if (!playlistListEl) return;
      while (playlistListEl.firstChild) playlistListEl.removeChild(playlistListEl.firstChild);
      if (playlistCountEl) {
        const count = MUSIC_PLAYLIST.length;
        playlistCountEl.textContent = count === 1 ? 'أغنية واحدة' : `${count} أغاني`;
      }

      MUSIC_PLAYLIST.forEach((track, idx) => {
        const li = document.createElement('li');
        li.className = 'playlist-item';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'playlist-item-btn';
        btn.setAttribute('aria-label', `تشغيل ${getTrackDisplayTitle(track)}`);

        const cover = document.createElement('span');
        cover.className = `playlist-cover ${track.theme}`;
        cover.setAttribute('aria-hidden', 'true');
        renderTrackCoverContent(cover, track, 20);

        const meta = document.createElement('span');
        meta.className = 'playlist-meta';

        const name = document.createElement('span');
        name.className = 'playlist-title';
        name.textContent = getTrackDisplayTitle(track);

        const sub = document.createElement('span');
        sub.className = 'playlist-sub';
        sub.textContent = track.subtitle;

        meta.appendChild(name);
        meta.appendChild(sub);

        const side = document.createElement('span');
        side.className = 'playlist-side';

        const dur = document.createElement('span');
        dur.className = 'playlist-duration';
        dur.textContent = track.durationLabel;

        const badge = document.createElement('span');
        badge.className = 'playlist-state-badge hidden';

        const idxEl = document.createElement('span');
        idxEl.className = 'playlist-index';
        idxEl.textContent = `#${idx + 1}`;

        side.appendChild(dur);
        side.appendChild(badge);
        side.appendChild(idxEl);

        btn.appendChild(cover);
        btn.appendChild(meta);
        btn.appendChild(side);

        btn.addEventListener('click', () => {
          openGiftCard(false);
          if (idx === currentTrackIndex) {
            if (audio.paused || audio.ended) {
              attemptPlay(`تُعزف الآن: ${getTrackDisplayTitle(track)} ❤️`);
            } else {
              audio.pause();
              statusEl.textContent = 'متوقفة مؤقتاً';
              syncPlayUI();
            }
          } else {
            loadTrack(idx, true, true);
          }
        });

        li.appendChild(btn);
        playlistListEl.appendChild(li);
      });

      syncPlaylistActiveUI();
    }

    if (loopBtn) {
      loopBtn.addEventListener('click', () => {
        audio.loop = !audio.loop;
        loopBtn.setAttribute('aria-pressed', audio.loop ? 'true' : 'false');
        loopBtn.classList.toggle('btn-soft', audio.loop);
        loopBtn.classList.toggle('btn-ghost', !audio.loop);
        showToast(audio.loop ? 'تم تفعيل تكرار الأغنية الحالية' : 'تم إيقاف التكرار');
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        const wasPlaying = !audio.paused && !audio.ended;
        loadTrack(currentTrackIndex - 1, wasPlaying, false);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const wasPlaying = !audio.paused && !audio.ended;
        loadTrack(currentTrackIndex + 1, wasPlaying, false);
      });
    }

    if (miniToggleBtn) {
      miniToggleBtn.addEventListener('click', () => {
        if (!audio.paused) audio.pause();
      });
    }

    if (miniJumpBtn) {
      miniJumpBtn.addEventListener('click', () => {
        switchView('music', true);
        openGiftCard(false);
      });
    }

    window.addEventListener('asinat:viewchange', syncMiniBar);

    function syncVolumeUI() {
      const pct = audio.muted ? 0 : Math.round(audio.volume * 100);
      volBar.value = String(pct);
      volLabel.textContent = `${pct}%`;
      const isMuted = audio.muted || pct === 0;
      muteBtn.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
      muteBtn.querySelector('.song-icon-vol').classList.toggle('hidden', isMuted);
      muteBtn.querySelector('.song-icon-muted').classList.toggle('hidden', !isMuted);
    }

    function openGiftCard(shouldBurst = true) {
      reveal.classList.remove('hidden');
      cardBtn.setAttribute('aria-expanded', 'true');
      cardSub.textContent = 'رسالتي والمشغل مفتوحين لج بالأسفل ❤️';
      if (shouldBurst) triggerBurst(cardBtn);
    }

    cardBtn.addEventListener('click', () => {
      const isOpen = !reveal.classList.contains('hidden');
      if (isOpen) {
        reveal.classList.add('hidden');
        cardBtn.setAttribute('aria-expanded', 'false');
        cardSub.textContent = 'اضغطي على البطاقة حتى تطلع رسالتي والمشغل ❤️';
      } else {
        openGiftCard(true);
      }
    });

    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        switchView('music', true);
        openGiftCard(false);
      });
    }

    playPauseBtn.addEventListener('click', () => {
      if (audio.paused || audio.ended) {
        attemptPlay(`تُعزف الآن: ${getTrackDisplayTitle(getCurrentTrack())} ❤️`);
      } else {
        audio.pause();
        statusEl.textContent = 'متوقفة مؤقتاً';
        syncPlayUI();
      }
    });

    replayBtn.addEventListener('click', () => {
      audio.currentTime = 0;
      seekBar.value = '0';
      curTimeEl.textContent = '00:00';
      attemptPlay('تمت إعادة التشغيل من البداية ❤️');
    });

    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        durationEl.textContent = formatAudioTime(audio.duration);
        seekBar.max = String(audio.duration);
      }
    });

    audio.addEventListener('durationchange', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        durationEl.textContent = formatAudioTime(audio.duration);
        seekBar.max = String(audio.duration);
      }
    });

    audio.addEventListener('timeupdate', () => {
      if (isSeeking) return;
      curTimeEl.textContent = formatAudioTime(audio.currentTime);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        seekBar.max = String(audio.duration);
        seekBar.value = String(audio.currentTime);
      }
    });

    audio.addEventListener('play', () => {
      if (music.isPlaying) music.stop();
      statusEl.textContent = `تُعزف الآن: ${getTrackDisplayTitle(getCurrentTrack())} ❤️`;
      syncPlayUI();
    });

    audio.addEventListener('pause', () => {
      if (!audio.ended) statusEl.textContent = 'متوقفة مؤقتاً';
      syncPlayUI();
    });

    audio.addEventListener('ended', () => {
      if (audio.loop) return;
      if (currentTrackIndex < MUSIC_PLAYLIST.length - 1) {
        loadTrack(currentTrackIndex + 1, true, false);
      } else {
        statusEl.textContent = 'انتهت قائمة أغانينا — تكدرين تعيدين التشغيل بأي وقت ❤️';
        syncPlayUI();
      }
    });

    audio.addEventListener('error', () => {
      const track = getCurrentTrack();
      statusEl.textContent = `تعذر تحميل ملف «${getTrackDisplayTitle(track)}» أو قد لا يدعم المتصفح صيغته.`;
      syncPlayUI();
    });

    const startSeek = () => { isSeeking = true; };
    const endSeek = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Math.min(audio.duration, Math.max(0, Number(seekBar.value) || 0));
      }
      isSeeking = false;
    };

    seekBar.addEventListener('pointerdown', startSeek);
    seekBar.addEventListener('touchstart', startSeek, { passive: true });
    seekBar.addEventListener('input', () => {
      isSeeking = true;
      curTimeEl.textContent = formatAudioTime(Number(seekBar.value) || 0);
    });
    seekBar.addEventListener('change', endSeek);
    seekBar.addEventListener('pointerup', endSeek);

    volBar.addEventListener('input', () => {
      const val = Math.max(0, Math.min(100, Number(volBar.value) || 0)) / 100;
      audio.volume = val;
      audio.muted = val === 0;
      if (val > 0) lastNonZeroVolume = val;
      syncVolumeUI();
    });

    muteBtn.addEventListener('click', () => {
      if (audio.muted || audio.volume === 0) {
        audio.muted = false;
        audio.volume = lastNonZeroVolume || 0.8;
      } else {
        lastNonZeroVolume = audio.volume || 0.8;
        audio.muted = true;
      }
      syncVolumeUI();
    });

    renderPlaylist();
    syncTrackMetaUI();
    syncPlayUI();
    syncVolumeUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
