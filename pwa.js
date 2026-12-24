(() => {
  'use strict';

  let deferredPrompt = null;
  let isInstalled = false;

  const ua = (navigator.userAgent || '').toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);

  function checkStandalone() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone === true
    );
  }

  function updateInstallUI() {
    const homeCard = document.getElementById('pwaInstallCard');
    const homeBtn = document.getElementById('pwaInstallBtn');
    const settingsRow = document.getElementById('pwaSettingsRow');
    const settingsBtn = document.getElementById('pwaSettingsInstallBtn');

    // Hide install UI completely once installed in standalone mode
    if (isInstalled) {
      if (homeCard) homeCard.classList.add('hidden');
      if (settingsRow) settingsRow.classList.add('hidden');
      return;
    }

    // Show whenever native prompt is available OR on mobile browsers (Android / iPhone)
    // where guided installation steps are useful.
    const shouldShow = Boolean(deferredPrompt) || isIOS || isAndroid;

    if (homeCard) homeCard.classList.toggle('hidden', !shouldShow);
    if (settingsRow) settingsRow.classList.toggle('hidden', !shouldShow);

    const hintEl = document.getElementById('pwaInstallHint');
    if (hintEl) {
      if (deferredPrompt) {
        hintEl.textContent = 'اضغطي للتثبيت المباشر على الشاشة الرئيسية وفتحه مثل تطبيق مستقل.';
      } else if (isIOS) {
        hintEl.textContent = 'على iPhone: افتحي من Safari واضغطي مشاركة ← إضافة إلى الشاشة الرئيسية.';
      } else if (isAndroid) {
        hintEl.textContent = 'اضغطي لعرض خطوات التثبيت من قائمة Chrome على هاتفج.';
      }
    }

    if (homeBtn) homeBtn.disabled = false;
    if (settingsBtn) settingsBtn.disabled = false;
  }

  function openGuideModal() {
    const backdrop = document.getElementById('pwaGuideBackdrop');
    const modal = document.getElementById('pwaGuideModal');
    const iosBlock = document.getElementById('pwaGuideIOS');
    const androidBlock = document.getElementById('pwaGuideAndroid');
    if (!backdrop || !modal) return;

    if (iosBlock) iosBlock.classList.toggle('hidden', !isIOS && isAndroid);
    if (androidBlock) androidBlock.classList.toggle('hidden', isIOS && !isAndroid);

    backdrop.classList.add('open');
    modal.classList.add('open');
    modal.focus();
  }

  function closeGuideModal() {
    const backdrop = document.getElementById('pwaGuideBackdrop');
    const modal = document.getElementById('pwaGuideModal');
    if (backdrop) backdrop.classList.remove('open');
    if (modal) modal.classList.remove('open');
  }

  async function handleInstallClick() {
    if (isInstalled) return;

    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          isInstalled = true;
          deferredPrompt = null;
          updateInstallUI();
          const toast = document.getElementById('toast');
          if (toast) {
            toast.textContent = 'جاري تثبيت عالم أسينات على هاتفج ❤️';
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 2800);
          }
          return;
        }
      } catch (_e) {
        // Fallback to manual guide if prompt throws
      }
      deferredPrompt = null;
      updateInstallUI();
      openGuideModal();
      return;
    }

    openGuideModal();
  }

  function updateOfflineBanner() {
    const banner = document.getElementById('offlineBanner');
    if (!banner) return;
    banner.classList.toggle('hidden', navigator.onLine !== false);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isLocalhost = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
    if (window.location.protocol !== 'https:' && !isLocalhost) return;

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then((reg) => {
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(() => {
          // Non-fatal in environments that restrict service workers
        });
    });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      // Notify gently instead of disrupting live typing/chat
      const toast = document.getElementById('toast');
      if (toast) {
        toast.textContent = 'تم تحديث التطبيق بأحدث نسخة — أعيدي التحميل عند الحاجة.';
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3600);
      }
    });
  }

  function initPWA() {
    isInstalled = checkStandalone();
    updateInstallUI();
    updateOfflineBanner();
    registerServiceWorker();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      updateInstallUI();
    });

    window.addEventListener('appinstalled', () => {
      isInstalled = true;
      deferredPrompt = null;
      closeGuideModal();
      updateInstallUI();
    });

    if (window.matchMedia) {
      const mql = window.matchMedia('(display-mode: standalone)');
      const onChange = (ev) => {
        if (ev.matches) {
          isInstalled = true;
          updateInstallUI();
        }
      };
      if (mql.addEventListener) mql.addEventListener('change', onChange);
    }

    window.addEventListener('online', updateOfflineBanner);
    window.addEventListener('offline', updateOfflineBanner);

    const homeBtn = document.getElementById('pwaInstallBtn');
    const settingsBtn = document.getElementById('pwaSettingsInstallBtn');
    const closeGuideBtn = document.getElementById('closePwaGuideBtn');
    const guideBackdrop = document.getElementById('pwaGuideBackdrop');

    if (homeBtn) homeBtn.addEventListener('click', handleInstallClick);
    if (settingsBtn) settingsBtn.addEventListener('click', handleInstallClick);
    if (closeGuideBtn) closeGuideBtn.addEventListener('click', closeGuideModal);
    if (guideBackdrop) guideBackdrop.addEventListener('click', closeGuideModal);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeGuideModal();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPWA);
  } else {
    initPWA();
  }
})();
