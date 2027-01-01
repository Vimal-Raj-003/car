/* ==========================================================================
   SMILEDRIVE® — Orange & Black Hero Header + Travelling Black Product Engine
   (Lenis Smooth Scroll + GSAP + ScrollTrigger)
   ========================================================================== */

(function () {
  'use strict';

  // 1. Continuous Silky-Smooth Lenis Scrolling (Slow, Luxurious Product Glide)
  let lenis = null;
  if (typeof window.Lenis !== 'undefined') {
    lenis = new window.Lenis({
      duration: 1.65,
      wheelMultiplier: 0.78,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      syncTouch: false
    });

    lenis.on('scroll', function () {
      updateRig();
      if (typeof window.ScrollTrigger !== 'undefined') {
        window.ScrollTrigger.update();
      }
    });

    if (typeof window.gsap !== 'undefined') {
      if (typeof window.ScrollTrigger !== 'undefined') {
        window.gsap.registerPlugin(window.ScrollTrigger);
      }
      window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      (function rafLoop(time) {
        lenis.raf(time);
        requestAnimationFrame(rafLoop);
      })(0);
    }
  }

  // Smooth anchor scrolling + mobile drawer close
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenuPanel = document.getElementById('mobileMenuPanel');

  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      const targetId = link.getAttribute('href');
      if (!targetId || targetId === '#') return;
      const targetEl = document.querySelector(targetId);
      if (!targetEl) return;
      e.preventDefault();
      if (mobileMenuPanel && mobileMenuPanel.classList.contains('is-open')) {
        mobileMenuPanel.classList.remove('is-open');
        mobileMenuPanel.setAttribute('aria-hidden', 'true');
        if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
      }

      if (link.classList.contains('nav-link')) {
        document.querySelectorAll('.top-nav-links .nav-link').forEach(function (n) {
          n.classList.toggle('is-active', n === link);
        });
      }

      // Special clean UX for Fitment Check (inside Hero): highlight bar + focus Vehicle input
      if (targetId === '#compatibility') {
        const compatBar = document.getElementById('vehicleCompatForm');
        const vehicleInput = document.getElementById('compatVehicleType');
        if (lenis) {
          lenis.resize();
          lenis.scrollTo(0, { duration: 0.45 });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        if (compatBar) {
          compatBar.classList.remove('is-highlight-pulse');
          void compatBar.offsetWidth;
          compatBar.classList.add('is-highlight-pulse');
        }
        if (vehicleInput) {
          setTimeout(function () { vehicleInput.focus(); }, 350);
        }
        return;
      }

      const targetTop = Math.max(0, targetEl.getBoundingClientRect().top + (window.scrollY || 0) - 60);
      if (lenis) {
        lenis.resize();
        lenis.scrollTo(targetTop, {
          duration: 0.7,
          immediate: false,
          easing: function (t) { return 1 - Math.pow(1 - t, 3); }
        });
      } else {
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    });
  });

  // Handle incoming hash navigation (e.g. from about.html -> index.html#models)
  if (window.location.hash) {
    window.addEventListener('load', function () {
      const hashEl = document.querySelector(window.location.hash);
      if (!hashEl) return;
      const top = Math.max(0, hashEl.getBoundingClientRect().top + (window.scrollY || 0) - 60);
      if (lenis) {
        lenis.resize();
        lenis.scrollTo(top, { immediate: true });
      } else {
        window.scrollTo(0, top);
      }
    });
  }

  if (mobileMenuBtn && mobileMenuPanel) {
    mobileMenuBtn.addEventListener('click', function () {
      const isOpen = mobileMenuPanel.classList.toggle('is-open');
      mobileMenuPanel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      mobileMenuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }

  // 1b. Dark / Light Mode Toggle (Header Moon / Sun Icon)
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  try {
    const savedTheme = localStorage.getItem('smiledrive_theme');
    if (savedTheme === 'dark') {
      document.body.setAttribute('data-theme', 'dark');
    }
  } catch (e) {}

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', function () {
      const isDark = document.body.getAttribute('data-theme') === 'dark';
      const next = isDark ? 'light' : 'dark';
      if (next === 'dark') {
        document.body.setAttribute('data-theme', 'dark');
      } else {
        document.body.removeAttribute('data-theme');
      }
      try {
        localStorage.setItem('smiledrive_theme', next);
      } catch (e) {}
    });
  }

  // 2. Interactive Log In / Sign Up Modal (Open/Close only; auth flow handled by Rust+PG module below)
  const authModal = document.getElementById('authModal');
  const authCloseBtn = document.getElementById('authCloseBtn');

  function openAuthModal(mode) {
    if (!authModal) return;
    if (typeof window.__setSmileDriveAuthMode === 'function') {
      window.__setSmileDriveAuthMode(mode === 'signup' ? 'register' : 'login');
    }
    authModal.classList.add('is-open');
    authModal.setAttribute('aria-hidden', 'false');
  }

  function closeAuthModal() {
    if (!authModal) return;
    authModal.classList.remove('is-open');
    authModal.setAttribute('aria-hidden', 'true');
  }

  document.querySelectorAll('[data-open-auth]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      if (typeof window.__handleSmileDriveAccountClick === 'function') {
        const handled = window.__handleSmileDriveAccountClick(btn, e);
        if (handled) return;
      }
      openAuthModal(btn.getAttribute('data-open-auth'));
    });
  });

  if (authCloseBtn) authCloseBtn.addEventListener('click', closeAuthModal);
  if (authModal) {
    authModal.addEventListener('click', function (e) {
      if (e.target === authModal) closeAuthModal();
    });
  }

  // 2b. Full Product Specifications Modal ("Learn More ->" on Video Glass Card) + Looping Video Watchdog
  const specsModal = document.getElementById('productSpecsModal');
  const specsCloseBtn = document.getElementById('specsCloseBtn');
  const specsDoneBtn = document.getElementById('specsDoneBtn');

  function openSpecsModal() {
    if (!specsModal) return;
    specsModal.classList.add('is-open');
    specsModal.setAttribute('aria-hidden', 'false');
    if (lenis) lenis.stop();
  }

  function closeSpecsModal() {
    if (!specsModal) return;
    specsModal.classList.remove('is-open');
    specsModal.setAttribute('aria-hidden', 'true');
    if (lenis) lenis.start();
  }

  document.querySelectorAll('[data-open-specs]').forEach(function (btn) {
    btn.addEventListener('click', openSpecsModal);
  });
  if (specsCloseBtn) specsCloseBtn.addEventListener('click', closeSpecsModal);
  if (specsDoneBtn) specsDoneBtn.addEventListener('click', closeSpecsModal);
  if (specsModal) {
    specsModal.addEventListener('click', function (e) {
      if (e.target === specsModal) closeSpecsModal();
    });
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeSpecsModal();
      closeAuthModal();
    }
  });

  // Ensure all card & background loop videos play continuously in an unbroken loop
  document.querySelectorAll('.stage-bg-video, .card-loop-video').forEach(function (bgVid) {
    bgVid.muted = true;
    const ensureLoop = function () {
      if (bgVid.paused) {
        const p = bgVid.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    };
    bgVid.addEventListener('canplay', ensureLoop);
    bgVid.addEventListener('pause', ensureLoop);
    ensureLoop();
  });

  // 3. Product 02 Automatic Beige <-> Black Color Cross-Fade Slideshow (No Manual Color Buttons)
  const p2ImgBeige = document.getElementById('p2ImgBeige');
  const p2ImgBlack = document.getElementById('p2ImgBlack');
  const p2BuyNowBtn = document.getElementById('p2BuyNowBtn');
  const P2_URLS = {
    beige: 'https://www.amazon.in/dp/B0HRFJF633',
    black: 'https://www.amazon.in/dp/B0HRFVZ9C8'
  };
  if (p2ImgBeige && p2ImgBlack) {
    let p2ShowingBeige = true;
    setInterval(function () {
      p2ShowingBeige = !p2ShowingBeige;
      p2ImgBeige.classList.toggle('is-active', p2ShowingBeige);
      p2ImgBlack.classList.toggle('is-active', !p2ShowingBeige);
      if (p2BuyNowBtn) {
        p2BuyNowBtn.setAttribute('href', p2ShowingBeige ? P2_URLS.beige : P2_URLS.black);
      }
    }, 2200);
  }

  // 3b. HERO 3D ASSEMBLY INTRO VIDEO ENGINE (clip_0.mp4 -> Transparent Keyed Canvas on Page Open!)
  const heroIntroVideo = document.getElementById('heroIntroVideo');
  const heroIntroCanvas = document.getElementById('heroIntroCanvas');
  const heroFrameBackdrop = document.getElementById('heroFrameBackdrop');
  const heroIntroCtx = heroIntroCanvas ? heroIntroCanvas.getContext('2d') : null;
  let heroKeyWorkCanvas = null;
  let heroKeyWorkCtx = null;

  function syncHeroFrameBackdrop(ct, forceFinal) {
    if (!heroFrameBackdrop) return;
    // Keep 100% pure orange background while 3D parts fit together;
    // reveal the crisp white rounded-rectangle background only when the final assembled product shows!
    if (forceFinal || ct >= 2.05) {
      heroFrameBackdrop.classList.add('is-settled');
    } else {
      heroFrameBackdrop.classList.remove('is-settled');
    }
  }

  function renderHeroVideoFrame() {
    if (!heroIntroVideo || !heroIntroCanvas || !heroIntroCtx) return;
    if (heroIntroVideo.readyState < 2 || !heroIntroVideo.videoWidth) return;

    const W = heroIntroCanvas.width;
    const H = heroIntroCanvas.height;
    if (!heroKeyWorkCanvas) {
      heroKeyWorkCanvas = document.createElement('canvas');
      heroKeyWorkCanvas.width = W;
      heroKeyWorkCanvas.height = H;
      heroKeyWorkCtx = heroKeyWorkCanvas.getContext('2d', { willReadFrequently: true });
    }

    // Dynamic assembly framing:
    // While exploded parts float wide (0..0.85s), frame 1048x1048 at (416,12) so zero floating part clips;
    // As parts snap inward into the complete product (0.85..2.05s), tighten smoothly to 856x856 at (513,120)
    // so the settled complete product displays ~38% LARGER and perfectly centered!
    const ct = heroIntroVideo.currentTime || 0;
    syncHeroFrameBackdrop(ct, false);
    let pTight = (ct - 0.85) / 1.20;
    pTight = pTight < 0 ? 0 : (pTight > 1 ? 1 : pTight);
    pTight = pTight * pTight * (3 - 2 * pTight);

    const cropX = 416 + (513 - 416) * pTight;
    const cropY = 12 + (120 - 12) * pTight;
    const cropS = 1048 + (856 - 1048) * pTight;

    const vw = heroIntroVideo.videoWidth;
    const vh = heroIntroVideo.videoHeight;
    const sx = Math.round(vw * (cropX / 1920));
    const sy = Math.round(vh * (cropY / 1080));
    const sw = Math.round(vw * (cropS / 1920));
    const sh = Math.round(vh * (cropS / 1080));

    heroKeyWorkCtx.drawImage(heroIntroVideo, sx, sy, sw, sh, 0, 0, W, H);
    const im = heroKeyWorkCtx.getImageData(0, 0, W, H);
    const d = im.data;

    // Map tabletop center circle cleanup box dynamically into current crop coordinates
    const cMinX = Math.round(((786 - cropX) / cropS) * W);
    const cMaxX = Math.round(((981 - cropX) / cropS) * W);
    const cMinY = Math.round(((627 - cropY) / cropS) * H);
    const cMaxY = Math.round(((817 - cropY) / cropS) * H);
    const cRefX = Math.max(2, Math.round(((771 - cropX) / cropS) * W));

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const rb = r - b;
        const rg = r - g;

        if (r > 120 && rb > 70 && rg > 34) {
          d[i + 3] = 0;
        } else {
          let a = 1;
          if (r > 96 && rg > 20 && rb > 42) {
            a = 1 - Math.min(1, (rb - 42) / 32);
          }
          if (a <= 0.04) {
            d[i + 3] = 0;
          } else {
            // Full neutral Matte-Black despill so zero orange fringe appears on #FFFFFF white box!
            if (rb > 6 || rg > 4) {
              const lum = Math.min(r, Math.round(b * 0.58 + g * 0.34 + r * 0.08));
              d[i] = lum;
              d[i + 1] = lum;
              d[i + 2] = Math.min(255, lum + 2);
            }
            if (ct > 1.0 && x >= cMinX && x <= cMaxX && y >= cMinY && y <= cMaxY && d[i] > 45 && Math.abs(d[i] - d[i + 2]) < 12) {
              const ref = (y * W + cRefX) * 4;
              d[i] = d[ref];
              d[i + 1] = d[ref + 1];
              d[i + 2] = d[ref + 2];
            }
            d[i + 3] = Math.round(a * 255);
          }
        }
      }
    }
    heroIntroCtx.putImageData(im, 0, 0);
  }

  function startHeroAssemblyVideo() {
    if (!heroIntroVideo || !heroIntroCanvas) return;
    let rafId = null;
    const STOP_AT = 2.18; // Holds native 1080p sharp assembled frame cleanly — zero swap jump!

    function tick() {
      renderHeroVideoFrame();
      if (heroIntroVideo.currentTime >= STOP_AT || heroIntroVideo.ended) {
        heroIntroVideo.pause();
        renderHeroVideoFrame();
        syncHeroFrameBackdrop(STOP_AT, true);
        rafId = null;
        return;
      }
      if (!heroIntroVideo.paused) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function playFromStart() {
      if (rafId) cancelAnimationFrame(rafId);
      try { heroIntroVideo.currentTime = 0; } catch (e) {}
      const p = heroIntroVideo.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          rafId = requestAnimationFrame(tick);
        }).catch(function () {
          try { heroIntroVideo.currentTime = STOP_AT; } catch (e) {}
          renderHeroVideoFrame();
          syncHeroFrameBackdrop(STOP_AT, true);
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    if (heroIntroVideo.readyState >= 2) {
      renderHeroVideoFrame();
      playFromStart();
    } else {
      heroIntroVideo.addEventListener('loadeddata', function onLoaded() {
        heroIntroVideo.removeEventListener('loadeddata', onLoaded);
        renderHeroVideoFrame();
        playFromStart();
      });
    }
  }

  let heroAssemblyStarted = false;
  function triggerHeroAssemblyOnce() {
    if (heroAssemblyStarted) return;
    heroAssemblyStarted = true;
    startHeroAssemblyVideo();
  }

  let welcomeAlreadyShown = false;
  try {
    welcomeAlreadyShown = sessionStorage.getItem('smiledrive_welcome_shown') === '1';
  } catch (e) {}

  // Wait until the Welcome Offer Popup closes before launching 3D product assembly (first visit only)!
  if (!document.getElementById('welcomeOfferModal') || welcomeAlreadyShown) {
    triggerHeroAssemblyOnce();
  } else if (heroIntroVideo) {
    heroIntroVideo.pause();
    try { heroIntroVideo.currentTime = 0; } catch (e) {}
    if (heroIntroVideo.readyState >= 2) {
      renderHeroVideoFrame();
    } else {
      heroIntroVideo.addEventListener('loadeddata', function onPreviewFrame() {
        heroIntroVideo.removeEventListener('loadeddata', onPreviewFrame);
        if (!heroAssemblyStarted) {
          heroIntroVideo.pause();
          try { heroIntroVideo.currentTime = 0; } catch (e) {}
          renderHeroVideoFrame();
        }
      });
    }
  }

  // 4. TRAVELLING BLACK PRODUCT ENGINE
  const rig = document.getElementById('travellingRig');
  const rigFlightBadge = document.getElementById('rigFlightBadge');
  const rigBadgeText = document.getElementById('rigBadgeText');
  const famSection = document.getElementById('family');
  const famSticky = document.getElementById('familySticky');
  const famUseLayer = document.getElementById('famUseLayer');
  const navItems = document.querySelectorAll('.nav-item[data-nav]');

  const STOPS_DEF = [
    { dockId: 'dockHero', sectionId: 'overview', key: 'overview', fitScale: 1.00 },
    { dockId: 'dockFamily', sectionId: 'family', key: 'family', fitScale: 0.90 },
    { dockId: 'dockBusiness', sectionId: 'business', key: 'business', fitScale: 0.90 },
    { dockId: 'dockElders', sectionId: 'elders', key: 'elders', fitScale: 0.90 }
  ];

  let stops = [];

  function measureStops() {
    const sy = window.scrollY || 0;
    const sx = window.scrollX || 0;
    const vh = window.innerHeight || 800;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const dwellHalf = vh * 0.11;

    stops = STOPS_DEF.map(function (def, idx) {
      const dockEl = document.getElementById(def.dockId);
      const secEl = document.getElementById(def.sectionId);
      if (!dockEl || !secEl) return null;

      const dRect = dockEl.getBoundingClientRect();
      const sRect = secEl.getBoundingClientRect();
      const docX = dRect.left + sx + dRect.width * 0.5;
      const docY = dRect.top + sy + dRect.height * 0.5;
      let anchor;
      let leave;

      if (idx === 0) {
        anchor = 0;
        leave = 18;
      } else if (idx === STOPS_DEF.length - 1) {
        anchor = Math.min(maxScroll, Math.max(0, docY - vh * 0.56));
        leave = maxScroll;
      } else {
        const centerScroll = Math.min(maxScroll, Math.max(0, (sRect.top + sy + sRect.height * 0.5) - vh * 0.5));
        anchor = Math.max(24, centerScroll - dwellHalf);
        leave = Math.min(maxScroll, centerScroll + dwellHalf);
      }

      return {
        def: def,
        docX: docX,
        docY: docY,
        size: Math.min(dRect.width, dRect.height) * def.fitScale,
        anchor: anchor,
        leave: leave
      };
    }).filter(Boolean);

    for (let i = 1; i < stops.length; i++) {
      if (stops[i].anchor <= stops[i - 1].leave + 48) {
        stops[i].anchor = stops[i - 1].leave + 48;
        if (stops[i].leave < stops[i].anchor) {
          stops[i].leave = stops[i].anchor;
        }
      }
    }
  }

  function smooth(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }

  function locate(sy) {
    for (let i = 0; i < stops.length; i++) {
      if (sy < stops[i].anchor) {
        if (i === 0) return { a: 0, b: 0, u: 0 };
        const prev = stops[i - 1];
        const u = (sy - prev.leave) / Math.max(1, stops[i].anchor - prev.leave);
        return { a: i - 1, b: i, u: u };
      }
      if (sy <= stops[i].leave) return { a: i, b: i, u: 0 };
    }
    const last = stops.length - 1;
    return { a: last, b: last, u: 0 };
  }

  function syncNav(activeKey) {
    navItems.forEach(function (item) {
      item.classList.toggle('is-active', item.getAttribute('data-nav') === activeKey);
    });
  }

  let rigJourneyCompleted = false;
  let maxRigDownScroll = 0;

  function updateRig() {
    const sy = window.scrollY || 0;
    if (!rig || window.innerWidth <= 980 || stops.length < 2) {
      document.body.classList.remove('rig-ready');
      document.body.classList.remove('hero-scrolled');
      return;
    }

    const lastStop = stops[stops.length - 1];

    // Stamp each orange dock card permanently with the product image as soon as the 3D product reaches it
    for (let i = 1; i < stops.length; i++) {
      if (sy >= stops[i].anchor) {
        const slotEl = document.getElementById(stops[i].def.dockId);
        if (slotEl) slotEl.classList.add('is-docked');
      }
    }

    // One-way downward animation only: once it reaches Elders, stamp all cards & stop travelling animation permanently!
    if (sy >= lastStop.anchor) {
      rigJourneyCompleted = true;
      for (let i = 1; i < stops.length; i++) {
        const slotEl = document.getElementById(stops[i].def.dockId);
        if (slotEl) slotEl.classList.add('is-docked');
      }
    } else if (sy > maxRigDownScroll) {
      maxRigDownScroll = sy;
    } else if (maxRigDownScroll > 120 && sy < maxRigDownScroll - 24) {
      rigJourneyCompleted = true;
    }

    if (rigJourneyCompleted) {
      document.body.classList.remove('rig-ready');
      document.body.classList.remove('hero-scrolled');
      const loc = locate(sy);
      syncNav((loc.u > 0.5 ? stops[loc.b] : stops[loc.a]).def.key);
      return;
    }

    document.body.classList.add('rig-ready');
    if (sy <= 3) {
      document.body.classList.remove('hero-scrolled');
    } else {
      document.body.classList.add('hero-scrolled');
    }

    let x;
    let viewY;
    let size;
    let tilt = 0;

    const loc = locate(sy);
    const stA = stops[loc.a];
    const stB = stops[loc.b];
    const e = smooth(loc.u);
    const arc = (loc.a === loc.b) ? 0 : Math.sin(Math.PI * loc.u);

    x = stA.docX + (stB.docX - stA.docX) * e;
    const interpDocY = stA.docY + (stB.docY - stA.docY) * e;
    viewY = interpDocY - sy;
    size = (stA.size + (stB.size - stA.size) * e) * (1 + 0.06 * arc);
    if (loc.a !== loc.b) {
      const dirSign = stB.docX >= stA.docX ? 1 : -1;
      tilt = dirSign * 3.2 * arc;
    }
    syncNav((loc.u > 0.5 ? stB : stA).def.key);

    rig.style.width = size.toFixed(1) + 'px';
    rig.style.height = size.toFixed(1) + 'px';
    rig.style.transform =
      'translate3d(' +
      (x - size * 0.5).toFixed(1) + 'px, ' +
      (viewY - size * 0.5).toFixed(1) + 'px, 0) rotate(' +
      tilt.toFixed(2) + 'deg)';
  }

  // 5. GSAP Hero Entrance + Continuous Micro-Animations + Lower Section Scroll Reveals
  function initAnimations() {
    if (typeof window.gsap === 'undefined') return;
    const gsap = window.gsap;

    const tl = gsap.timeline({
      defaults: { ease: 'power3.out' },
      onComplete: function () {
        measureStops();
        updateRig();
      }
    });

    tl.from('.hero-topbar', { y: -20, opacity: 0, duration: 0.6 })
      .from('.anim-left', { y: 24, opacity: 0, duration: 0.68, stagger: 0.09 }, '-=0.35');
    if (document.querySelector('.anim-card')) {
      tl.from('.anim-card', { y: 26, opacity: 0, duration: 0.65, stagger: 0.11 }, '-=0.45');
    }
  }

  // 6. Sticky Header (Login, Wishlist, Cart, Nav) + Curved Orange Quick Purchase Bar
  const siteHeaderEl = document.getElementById('siteHeader');
  const stickyPurchaseBar = document.getElementById('stickyPurchaseBar');
  const siteFooterEl = document.getElementById('footer');
  function updateStickyCta() {
    const sy = window.scrollY || 0;
    if (siteHeaderEl) {
      const stuck = sy > 56;
      siteHeaderEl.classList.toggle('is-stuck', stuck);
      document.body.classList.toggle('has-stuck-header', stuck);
    }

    if (!stickyPurchaseBar) return;
    const show = sy > 260;
    stickyPurchaseBar.classList.toggle('is-visible', show);
    stickyPurchaseBar.setAttribute('aria-hidden', show ? 'false' : 'true');

    if (siteFooterEl && show) {
      const fRect = siteFooterEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const overlap = vh - fRect.top;
      stickyPurchaseBar.style.bottom = overlap > 0 ? (overlap + 12) + 'px' : '12px';
    } else {
      stickyPurchaseBar.style.bottom = '12px';
    }
  }

  window.addEventListener('scroll', function () {
    updateRig();
    updateStickyCta();
  }, { passive: true });
  window.addEventListener('resize', function () {
    measureStops();
    updateRig();
    updateStickyCta();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateStickyCta, { passive: true });
  }
  window.addEventListener('load', function () {
    measureStops();
    updateRig();
    updateStickyCta();
    initAnimations();
  });

  measureStops();
  updateRig();
  updateStickyCta();

  // =========================================================================
  // 7. UPDATE 01: HEADER UTILITY ICONS (SEARCH, WISHLIST, CART) +
  //               CASCADING VEHICLE COMPATIBILITY SELECTOR
  // =========================================================================
  const PRODUCTS_CATALOG = {
    'seat-tray': {
      id: 'seat-tray',
      name: 'SMILEDRIVE® Seat Tray (Foldable Backseat Table)',
      price: 2849,
      colors: ['Matte Black', 'Carbon Grey'],
      url: 'https://www.amazon.in/dp/B0CRPJM4RG'
    },
    'pu-organizer': {
      id: 'pu-organizer',
      name: 'SMILEDRIVE® PU Leather Backseat Organizer + Tray',
      price: 1999,
      colors: ['Classic Black', 'Luxury Beige'],
      url: 'https://www.amazon.in/dp/B0HRFJF633'
    }
  };

  const VEHICLE_MATRIX = {
    'Hatchback': {
      'Maruti Suzuki': ['Swift', 'Baleno', 'WagonR', 'Alto K10', 'Ignis', 'Celerio'],
      'Hyundai': ['i20', 'Grand i10 Nios'],
      'Tata': ['Altroz', 'Tiago', 'Tiago EV'],
      'Toyota': ['Glanza'],
      'Renault': ['Kwid'],
      'Citroen': ['C3', 'eC3']
    },
    'Sedan': {
      'Maruti Suzuki': ['Dzire', 'Ciaz'],
      'Honda': ['City', 'Amaze'],
      'Hyundai': ['Verna', 'Aura'],
      'Tata': ['Tigor', 'Tigor EV'],
      'Volkswagen': ['Virtus'],
      'Skoda': ['Slavia']
    },
    'Compact SUV': {
      'Hyundai': ['Creta', 'Venue', 'Exter'],
      'Tata': ['Nexon', 'Nexon EV', 'Punch', 'Punch EV', 'Curvv'],
      'Maruti Suzuki': ['Brezza', 'Fronx', 'Grand Vitara'],
      'Kia': ['Seltos', 'Sonet', 'Syros'],
      'Mahindra': ['XUV 3XO', 'XUV400'],
      'Toyota': ['Urban Cruiser Hyryder', 'Taisor'],
      'Honda': ['Elevate'],
      'Skoda': ['Kushaq', 'Kylaq'],
      'Volkswagen': ['Taigun'],
      'Renault': ['Kiger'],
      'Nissan': ['Magnite']
    },
    'Mid-Size SUV': {
      'Hyundai': ['Creta', 'Alcazar'],
      'Kia': ['Seltos'],
      'Maruti Suzuki': ['Grand Vitara'],
      'Toyota': ['Urban Cruiser Hyryder'],
      'Tata': ['Harrier', 'Curvv'],
      'Mahindra': ['XUV700', 'Scorpio-N'],
      'Honda': ['Elevate'],
      'Skoda': ['Kushaq'],
      'Volkswagen': ['Taigun'],
      'MG': ['Hector', 'Astor']
    },
    'Full-Size SUV': {
      'Toyota': ['Fortuner', 'Land Cruiser'],
      'Mahindra': ['XUV700', 'Scorpio-N', 'Thar Roxx'],
      'Tata': ['Safari'],
      'MG': ['Gloster'],
      'Jeep': ['Meridian', 'Wrangler'],
      'Skoda': ['Kodiaq'],
      'Volkswagen': ['Tiguan']
    },
    'MUV / MPV': {
      'Toyota': ['Innova Hycross', 'Innova Crysta', 'Rumion', 'Vellfire'],
      'Maruti Suzuki': ['Ertiga', 'XL6', 'Invicto'],
      'Kia': ['Carens', 'Carnival'],
      'Renault': ['Triber'],
      'Mahindra': ['Marazzo', 'Bolero Neo+']
    },
    'Crossover': {
      'Maruti Suzuki': ['Fronx', 'S-Presso'],
      'Toyota': ['Urban Cruiser Taisor'],
      'Hyundai': ['i20 Active', 'Exter'],
      'Citroen': ['C3 Aircross']
    },
    'Coupe SUV': {
      'Tata': ['Curvv', 'Curvv EV'],
      'Citroen': ['Basalt'],
      'Mahindra': ['BE 6', 'XEV 9e']
    },
    'Electric (EV)': {
      'Tata': ['Nexon EV', 'Punch EV', 'Tiago EV', 'Tigor EV', 'Curvv EV'],
      'MG': ['ZS EV', 'Windsor EV', 'Comet EV'],
      'Mahindra': ['XUV400', 'BE 6', 'XEV 9e'],
      'Hyundai': ['Creta Electric', 'IONIQ 5'],
      'BYD': ['Atto 3', 'Seal', 'eMAX 7'],
      'Kia': ['EV6']
    },
    'Hybrid': {
      'Toyota': ['Innova Hycross', 'Urban Cruiser Hyryder', 'Camry'],
      'Maruti Suzuki': ['Grand Vitara', 'Invicto'],
      'Honda': ['City e:HEV']
    },
    'Luxury Car': {
      'Mercedes-Benz': ['C-Class', 'E-Class', 'GLA', 'GLC', 'GLE'],
      'BMW': ['3 Series', '5 Series', 'X1', 'X3', 'X5'],
      'Audi': ['A4', 'A6', 'Q3', 'Q5', 'Q7'],
      'Volvo': ['XC40', 'XC60', 'XC90'],
      'Lexus': ['ES', 'NX', 'RX']
    },
    'Pickup / 4x4': {
      'Toyota': ['Hilux'],
      'Isuzu': ['D-Max V-Cross'],
      'Mahindra': ['Thar Roxx', 'Scorpio-N 4XPLOR'],
      'Force': ['Gurkha 5-Door']
    },
    'Commercial / Taxi': {
      'Maruti Suzuki': ['Dzire Tour', 'Ertiga Tour', 'WagonR Tour'],
      'Toyota': ['Innova Crysta', 'Etios'],
      'Hyundai': ['Aura CNG'],
      'Tata': ['XPRES-T EV']
    }
  };

  const MFG_YEARS = ['2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018', '2017 & Earlier'];

  // State for Cart & Wishlist
  let cartItems = [
    {
      key: 'seat-tray|Matte Black',
      name: 'SMILEDRIVE® Seat Tray (Foldable Backseat Table)',
      variant: 'Matte Black',
      price: 2849,
      qty: 1
    }
  ];
  let wishlistItems = [];

  const cartCountBadge = document.getElementById('cartCountBadge');
  const wishlistCountBadge = document.getElementById('wishlistCountBadge');
  const cartItemsBody = document.getElementById('cartItemsBody');
  const cartSubtotalAmount = document.getElementById('cartSubtotalAmount');
  const wishlistItemsBody = document.getElementById('wishlistItemsBody');

  function formatINR(num) {
    return '₹' + Number(num || 0).toLocaleString('en-IN');
  }

  function renderCart() {
    const totalQty = cartItems.reduce(function (sum, item) { return sum + item.qty; }, 0);
    const subtotal = cartItems.reduce(function (sum, item) { return sum + item.price * item.qty; }, 0);
    if (cartCountBadge) {
      cartCountBadge.textContent = String(totalQty);
      cartCountBadge.classList.toggle('is-empty', totalQty === 0);
    }
    if (cartSubtotalAmount) {
      cartSubtotalAmount.textContent = formatINR(subtotal);
    }
    if (!cartItemsBody) return;
    if (cartItems.length === 0) {
      cartItemsBody.innerHTML = '<p class="drawer-item-meta">Your cart is empty. Select a product from the Vehicle Compatibility Selector or Products section.</p>';
      return;
    }
    cartItemsBody.innerHTML = cartItems.map(function (item, idx) {
      return (
        '<div class="drawer-item-row">' +
          '<div>' +
            '<div class="drawer-item-title">' + item.name + '</div>' +
            '<div class="drawer-item-meta">' + item.variant + ' &bull; ' + formatINR(item.price) + '</div>' +
          '</div>' +
          '<div class="drawer-qty-controls">' +
            '<button type="button" class="drawer-qty-btn" data-cart-dec="' + idx + '">-</button>' +
            '<span>' + item.qty + '</span>' +
            '<button type="button" class="drawer-qty-btn" data-cart-inc="' + idx + '">+</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderWishlist() {
    if (wishlistCountBadge) {
      wishlistCountBadge.textContent = String(wishlistItems.length);
      wishlistCountBadge.classList.toggle('is-empty', wishlistItems.length === 0);
    }
    if (!wishlistItemsBody) return;
    if (wishlistItems.length === 0) {
      wishlistItemsBody.innerHTML = '<p class="drawer-item-meta">No saved items yet. Click the heart icon on any compatible product to save it here.</p>';
      return;
    }
    wishlistItemsBody.innerHTML = wishlistItems.map(function (item, idx) {
      return (
        '<div class="drawer-item-row">' +
          '<div>' +
            '<div class="drawer-item-title">' + item.name + '</div>' +
            '<div class="drawer-item-meta">' + item.variant + ' &bull; ' + formatINR(item.price) + '</div>' +
          '</div>' +
          '<button type="button" class="drawer-qty-btn" data-wish-add="' + idx + '" title="Move to Cart">+</button>' +
        '</div>'
      );
    }).join('');
  }

  function addToCart(productId, color, vehicleLabel) {
    const prod = PRODUCTS_CATALOG[productId] || PRODUCTS_CATALOG['seat-tray'];
    const variantText = vehicleLabel ? (color + ' • ' + vehicleLabel) : color;
    const key = productId + '|' + variantText;
    const existing = cartItems.find(function (i) { return i.key === key; });
    if (existing) {
      existing.qty += 1;
    } else {
      cartItems.push({ key: key, name: prod.name, variant: variantText, price: prod.price, qty: 1 });
    }
    renderCart();
  }

  if (cartItemsBody) {
    cartItemsBody.addEventListener('click', function (e) {
      const dec = e.target.getAttribute('data-cart-dec');
      const inc = e.target.getAttribute('data-cart-inc');
      if (dec !== null) {
        const i = Number(dec);
        if (cartItems[i].qty > 1) cartItems[i].qty -= 1;
        else cartItems.splice(i, 1);
        renderCart();
      } else if (inc !== null) {
        cartItems[Number(inc)].qty += 1;
        renderCart();
      }
    });
  }

  if (wishlistItemsBody) {
    wishlistItemsBody.addEventListener('click', function (e) {
      const addIdx = e.target.getAttribute('data-wish-add');
      if (addIdx !== null) {
        const item = wishlistItems[Number(addIdx)];
        if (item) {
          addToCart(item.productId, item.variant, '');
          openUtility('cartDrawer');
        }
      }
    });
  }

  function setBodyScrollLock(locked) {
    document.documentElement.classList.toggle('is-scroll-locked', locked);
    document.body.classList.toggle('is-scroll-locked', locked);
    if (lenis) {
      if (locked) lenis.stop();
      else lenis.start();
    }
  }

  function openUtility(id) {
    ['searchModal', 'wishlistDrawer', 'cartDrawer', 'offersDrawer', 'buyChannelModal', 'policyModal'].forEach(function (other) {
      const el = document.getElementById(other);
      if (el) {
        const active = other === id;
        el.classList.toggle('is-open', active);
        el.setAttribute('aria-hidden', active ? 'false' : 'true');
      }
    });
    setBodyScrollLock(Boolean(id));
  }

  function closeAllUtilities() {
    openUtility('');
  }

  const openSearchBtn = document.getElementById('openSearchBtn');
  const openWishlistBtn = document.getElementById('openWishlistBtn');
  const openCartBtn = document.getElementById('openCartBtn');
  const siteSearchInput = document.getElementById('siteSearchInput');
  const siteSearchResults = document.getElementById('siteSearchResults');

  if (openSearchBtn) {
    openSearchBtn.addEventListener('click', function () {
      openUtility('searchModal');
      renderSearch('');
      if (siteSearchInput) setTimeout(function () { siteSearchInput.focus(); }, 60);
    });
  }
  if (openWishlistBtn) openWishlistBtn.addEventListener('click', function () { openUtility('wishlistDrawer'); });
  if (openCartBtn) openCartBtn.addEventListener('click', function () { openUtility('cartDrawer'); });

  document.querySelectorAll('[data-close-utility]').forEach(function (btn) {
    btn.addEventListener('click', closeAllUtilities);
  });
  ['searchModal', 'wishlistDrawer', 'cartDrawer', 'offersDrawer', 'buyChannelModal', 'policyModal'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', function (e) {
        if (e.target === el) closeAllUtilities();
      });
    }
  });

  // Footer Policy Modal Handler
  const POLICY_COPY = {
    privacy: {
      title: 'Privacy Policy',
      body: 'SMILEDRIVE® respects your privacy. Customer contact details, shipping addresses, and order information are used strictly for order fulfillment, warranty registration, and support. We never sell or share your personal data with unauthorized third parties.'
    },
    terms: {
      title: 'Terms & Conditions',
      body: 'All SMILEDRIVE® car backseat trays and organizers are designed for vehicles equipped with standard 2-rod adjustable metal headrests. Maximum rated load capacity is 20 KG under normal stationary and road-trip conditions.'
    },
    shipping: {
      title: 'Shipping & Delivery Policy',
      body: 'We offer Free Pan-India Shipping on all direct website orders. Orders are dispatched within 24–48 business hours and typically delivered within 3–6 working days across India with live tracking.'
    },
    warranty: {
      title: 'Returns & Customer Support',
      body: 'Need help with installation, fitment, or an order? Use our live Support Chat right here on the website for quick assistance and hassle-free returns on unused items in original packaging.'
    }
  };
  const policyModalTitle = document.getElementById('policyModalTitle');
  const policyModalBody = document.getElementById('policyModalBody');
  document.querySelectorAll('[data-open-policy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const key = btn.getAttribute('data-open-policy');
      const data = POLICY_COPY[key] || POLICY_COPY.privacy;
      if (policyModalTitle) policyModalTitle.textContent = data.title;
      if (policyModalBody) policyModalBody.textContent = data.body;
      openUtility('policyModal');
    });
  });

  // =========================================================================
  // 9. UPDATE 03: MULTI-CHANNEL "BUY NOW" MODAL (DIRECT 10% OFF / AMAZON / FLIPKART)
  // =========================================================================
  let activeBuyProductId = 'seat-tray';
  const buyChannelProductName = document.getElementById('buyChannelProductName');
  const buyDirectPrice = document.getElementById('buyDirectPrice');
  const buyMrpPrice = document.getElementById('buyMrpPrice');
  const buyChannelAmazonLink = document.getElementById('buyChannelAmazonLink');
  const buyChannelFlipkartLink = document.getElementById('buyChannelFlipkartLink');
  const buyChannelDirectBtn = document.getElementById('buyChannelDirectBtn');

  function openBuyChannelModal(source) {
    const prodId = source === 'sticky'
      ? STICKY_VARIANTS[stickyVariantIdx].productId
      : (PRODUCTS_CATALOG[source] ? source : 'seat-tray');
    activeBuyProductId = prodId;
    const prod = PRODUCTS_CATALOG[prodId];
    const directDiscounted = Math.round(prod.price * 0.9);
    if (buyChannelProductName) buyChannelProductName.textContent = prod.name;
    if (buyDirectPrice) buyDirectPrice.textContent = formatINR(directDiscounted);
    if (buyMrpPrice) buyMrpPrice.textContent = formatINR(prod.price);
    if (buyChannelAmazonLink) buyChannelAmazonLink.setAttribute('href', prod.url);
    if (buyChannelFlipkartLink) {
      buyChannelFlipkartLink.setAttribute(
        'href',
        prodId === 'pu-organizer'
          ? 'https://www.flipkart.com/search?q=SMILEDRIVE+PU+Leather+Car+Backseat+Organizer'
          : 'https://www.flipkart.com/search?q=SMILEDRIVE+Car+Backseat+Tray'
      );
    }
    openUtility('buyChannelModal');
  }

  document.querySelectorAll('[data-open-buy-modal]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      openBuyChannelModal(btn.getAttribute('data-open-buy-modal'));
    });
  });

  if (buyChannelDirectBtn) {
    buyChannelDirectBtn.addEventListener('click', function () {
      const prod = PRODUCTS_CATALOG[activeBuyProductId] || PRODUCTS_CATALOG['seat-tray'];
      const directDiscounted = Math.round(prod.price * 0.9);
      const key = prod.id + '|Direct-10%-Off';
      const existing = cartItems.find(function (i) { return i.key === key; });
      if (existing) existing.qty += 1;
      else cartItems.push({ key: key, name: prod.name, variant: 'Direct Order (DIRECT10 -10%)', price: directDiscounted, qty: 1 });
      renderCart();
      openUtility('cartDrawer');
    });
  }

  // =========================================================================
  // 10. UPDATE 04: LIVE LOOPING FEA STRESS-STRAIN DEFORMATION SIMULATION
  // =========================================================================
  const feaCanvas = document.getElementById('feaSimCanvas');
  const feaLoadReadout = document.getElementById('feaLoadReadout');
  const feaDeflectReadout = document.getElementById('feaDeflectReadout');

  if (feaCanvas && feaCanvas.getContext) {
    const ctx = feaCanvas.getContext('2d');
    let feaT = 0;

    function drawFeaFrame() {
      feaT += 0.028;
      const cycle = (Math.sin(feaT) + 1) / 2; // 0..1 smooth cyclic 20 KG load
      const loadKg = 4 + cycle * 16; // 4.0 to 20.0 KG
      const deflectMm = 0.14 + cycle * 0.70; // 0.14 to 0.84 mm

      if (feaLoadReadout) feaLoadReadout.textContent = loadKg.toFixed(1) + ' KG';
      if (feaDeflectReadout) feaDeflectReadout.textContent = deflectMm.toFixed(2) + ' mm';

      const w = feaCanvas.width;
      const h = feaCanvas.height;
      ctx.fillStyle = '#0A0E17';
      ctx.fillRect(0, 0, w, h);

      // Subtle engineering grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 32) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 32) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      // Isometric FEA Tray Mesh with live von Mises stress colors
      const cols = 14;
      const rows = 8;
      const originX = 110;
      const originY = 175;
      const stepX = 24;
      const stepY = 13;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = c / (cols - 1);
          const ny = r / (rows - 1);
          // Stress concentrated at center & clamp joints
          const distCenter = Math.hypot(nx - 0.5, ny - 0.5);
          const stress = Math.max(0, 1 - distCenter * 1.45) * cycle;
          const sag = Math.sin(nx * Math.PI) * ny * cycle * 10;

          const x = originX + c * stepX + r * 11;
          const y = originY + r * stepY - c * 4 + sag;

          // Blue -> Cyan -> Green -> Yellow -> Red FEA heatmap
          const hue = Math.round(215 - stress * 205);
          ctx.fillStyle = 'hsla(' + hue + ', 90%, 52%, 0.78)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
          ctx.lineWidth = 0.8;

          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + stepX, y - 4);
          ctx.lineTo(x + stepX + 11, y - 4 + stepY);
          ctx.lineTo(x + 11, y + stepY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Downward 20 KG Force Arrows
      const arrowY = 66 + cycle * 24;
      [255, 320, 385].forEach(function (ax) {
        ctx.strokeStyle = '#FB923C';
        ctx.fillStyle = '#FB923C';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ax, arrowY);
        ctx.lineTo(ax, arrowY + 42);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax - 6, arrowY + 34);
        ctx.lineTo(ax + 6, arrowY + 34);
        ctx.lineTo(ax, arrowY + 44);
        ctx.closePath();
        ctx.fill();
      });

      // Legend Bar (von Mises MPa)
      const grad = ctx.createLinearGradient(0, 80, 0, 260);
      grad.addColorStop(0, '#EF4444');
      grad.addColorStop(0.35, '#FACC15');
      grad.addColorStop(0.7, '#22C55E');
      grad.addColorStop(1, '#2563EB');
      ctx.fillStyle = grad;
      ctx.fillRect(w - 38, 80, 12, 180);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.font = '700 10px Plus Jakarta Sans, sans-serif';
      ctx.fillText('MPa', w - 42, 72);
      ctx.fillText('24.0', w - 64, 90);
      ctx.fillText('12.0', w - 64, 174);
      ctx.fillText('0.0', w - 58, 260);

      requestAnimationFrame(drawFeaFrame);
    }
    requestAnimationFrame(drawFeaFrame);
  }

  // =========================================================================
  // 8. UPDATE 02: STICKY TOP OFFERS DRAWER + STICKY BOTTOM PURCHASE BAR
  // =========================================================================
  const openOffersBtn = document.getElementById('openOffersBtn');
  if (openOffersBtn) {
    openOffersBtn.addEventListener('click', function () {
      openUtility('offersDrawer');
    });
  }

  const offerAddThreeBtn = document.getElementById('offerAddThreeBtn');
  if (offerAddThreeBtn) {
    offerAddThreeBtn.addEventListener('click', function () {
      for (let k = 0; k < 2; k++) {
        addToCart('seat-tray', 'Matte Black (Buy 2 - 20% OFF)', '');
      }
      openUtility('cartDrawer');
    });
  }

  const STICKY_VARIANTS = [
    { productId: 'seat-tray', title: 'SMILEDRIVE® Foldable Backseat Tray', label: 'Seat Tray · Matte Black', color: 'Matte Black', price: 2849, img: 'assets/p1-bare-black-cutout.png?v=69', url: 'https://www.amazon.in/dp/B0CRPJM4RG' },
    { productId: 'pu-organizer', title: 'SMILEDRIVE® PU Leather Organizer', label: 'PU Organizer · Luxury Beige', color: 'Luxury Beige', price: 1999, img: 'assets/p2-leather-beige-cutout.png?v=13', url: 'https://www.amazon.in/dp/B0HRFJF633' },
    { productId: 'pu-organizer', title: 'SMILEDRIVE® PU Leather Organizer', label: 'PU Organizer · Classic Black', color: 'Classic Black', price: 1999, img: 'assets/p2-leather-black-cutout.png?v=13', url: 'https://www.amazon.in/dp/B0HRFVZ9C8' }
  ];
  let stickyVariantIdx = 0;
  let stickyQty = 1;

  const stickyProdImg = document.getElementById('stickyProdImg');
  const stickyProdTitle = document.getElementById('stickyProdTitle');
  const stickyVariantCycleBtn = document.getElementById('stickyVariantCycleBtn');
  const stickyVariantName = document.getElementById('stickyVariantName');
  const stickyVariantPrice = document.getElementById('stickyVariantPrice');
  const stickyQtyDec = document.getElementById('stickyQtyDec');
  const stickyQtyInc = document.getElementById('stickyQtyInc');
  const stickyQtyVal = document.getElementById('stickyQtyVal');
  const stickyAddCartBtn = document.getElementById('stickyAddCartBtn');

  function renderStickyBar() {
    const v = STICKY_VARIANTS[stickyVariantIdx];
    if (stickyProdImg) stickyProdImg.setAttribute('src', v.img);
    if (stickyProdTitle) stickyProdTitle.textContent = v.title;
    if (stickyVariantName) stickyVariantName.textContent = v.label;
    if (stickyVariantPrice) stickyVariantPrice.textContent = formatINR(v.price * stickyQty);
    if (stickyQtyVal) stickyQtyVal.textContent = String(stickyQty);
  }

  if (stickyVariantCycleBtn) {
    stickyVariantCycleBtn.addEventListener('click', function () {
      stickyVariantIdx = (stickyVariantIdx + 1) % STICKY_VARIANTS.length;
      renderStickyBar();
    });
  }
  if (stickyQtyDec) {
    stickyQtyDec.addEventListener('click', function () {
      if (stickyQty > 1) {
        stickyQty -= 1;
        renderStickyBar();
      }
    });
  }
  if (stickyQtyInc) {
    stickyQtyInc.addEventListener('click', function () {
      if (stickyQty < 10) {
        stickyQty += 1;
        renderStickyBar();
      }
    });
  }
  if (stickyAddCartBtn) {
    stickyAddCartBtn.addEventListener('click', function () {
      const v = STICKY_VARIANTS[stickyVariantIdx];
      for (let k = 0; k < stickyQty; k++) {
        addToCart(v.productId, v.color, '');
      }
      openUtility('cartDrawer');
    });
  }
  renderStickyBar();

  const SEARCH_INDEX = [
    { title: 'SMILEDRIVE® Seat Tray (Foldable Backseat Table)', meta: '20 KG Load • Matte Black • ₹2,849', href: '#models' },
    { title: 'SMILEDRIVE® PU Leather Backseat Organizer + Tray', meta: '9 Pockets • Beige & Black • ₹1,999', href: '#models' },
    { title: 'Vehicle Compatibility Selector', meta: 'Check fitment by Car Make, Model & Year', href: '#compatibility' },
    { title: 'About SMILEDRIVE®', meta: 'Indian Road Trip Engineering & 20 KG Testing', href: '#about' },
    { title: 'Frequently Asked Questions', meta: 'Headrest rods, weight limit & flat fold', href: '#faq' }
  ];

  function renderSearch(query) {
    if (!siteSearchResults) return;
    const q = (query || '').trim().toLowerCase();
    const matches = SEARCH_INDEX.filter(function (item) {
      return !q || item.title.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q);
    });
    if (matches.length === 0) {
      siteSearchResults.innerHTML = '<p class="drawer-item-meta">No matching products or sections found.</p>';
      return;
    }
    siteSearchResults.innerHTML = matches.map(function (item) {
      return (
        '<a href="' + item.href + '" class="search-result-item" data-search-jump>' +
          '<div>' +
            '<div class="drawer-item-title">' + item.title + '</div>' +
            '<div class="drawer-item-meta">' + item.meta + '</div>' +
          '</div>' +
          '<span>&rarr;</span>' +
        '</a>'
      );
    }).join('');
    siteSearchResults.querySelectorAll('[data-search-jump]').forEach(function (a) {
      a.addEventListener('click', closeAllUtilities);
    });
  }

  if (siteSearchInput) {
    siteSearchInput.addEventListener('input', function () { renderSearch(siteSearchInput.value); });
  }

  // Inline Hero Search Bar -> Syncs Directly With Search Modal + Live Typewriter Placeholder
  const heroInlineSearchForm = document.getElementById('heroInlineSearchForm');
  const heroInlineSearchInput = document.getElementById('heroInlineSearchInput');
  if (heroInlineSearchForm && heroInlineSearchInput) {
    heroInlineSearchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const q = heroInlineSearchInput.value.trim();
      openUtility('searchModal');
      if (siteSearchInput) {
        siteSearchInput.value = q;
        setTimeout(function () { siteSearchInput.focus(); }, 60);
      }
      renderSearch(q);
    });

    const TYPING_PHRASES = [
      'Search "Seat Tray for Hyundai Creta"...',
      'Search "20 KG Load Tested Laptop Stand"...',
      'Search "PU Leather Backseat Organizer"...',
      'Search "Kids Travel Food Tray"...',
      'Search "Tata Nexon / Brezza Fitment"...'
    ];
    let pIdx = 0;
    let cIdx = 0;
    let deleting = false;

    function tickTypewriter() {
      if (document.activeElement === heroInlineSearchInput || heroInlineSearchInput.value.length > 0) {
        setTimeout(tickTypewriter, 500);
        return;
      }
      const phrase = TYPING_PHRASES[pIdx];
      if (!deleting) {
        cIdx++;
        heroInlineSearchInput.setAttribute('placeholder', phrase.slice(0, cIdx) + '|');
        if (cIdx >= phrase.length) {
          deleting = true;
          setTimeout(tickTypewriter, 1500);
        } else {
          setTimeout(tickTypewriter, 62);
        }
      } else {
        cIdx--;
        heroInlineSearchInput.setAttribute('placeholder', phrase.slice(0, cIdx) + (cIdx > 0 ? '|' : ''));
        if (cIdx <= 0) {
          deleting = false;
          pIdx = (pIdx + 1) % TYPING_PHRASES.length;
          setTimeout(tickTypewriter, 320);
        } else {
          setTimeout(tickTypewriter, 34);
        }
      }
    }
    setTimeout(tickTypewriter, 600);
  }

  // Custom Clean Scrollable Combobox Popovers (Dropdown AND Free Typing, Zero Screen Overflow!)
  const compatProduct = document.getElementById('compatProduct');
  const compatColor = document.getElementById('compatColor');
  const compatVehicleType = document.getElementById('compatVehicleType');
  const compatOem = document.getElementById('compatOem');
  const compatModel = document.getElementById('compatModel');
  const compatYear = document.getElementById('compatYear');
  const popoverVehicle = document.getElementById('popoverVehicle');
  const popoverOem = document.getElementById('popoverOem');
  const popoverModel = document.getElementById('popoverModel');
  const popoverYear = document.getElementById('popoverYear');
  const vehicleCompatForm = document.getElementById('vehicleCompatForm');
  const compatResultCard = document.getElementById('compatResultCard');
  const compatResultHeadline = document.getElementById('compatResultHeadline');
  const compatResultMeta = document.getElementById('compatResultMeta');
  const compatResultPrice = document.getElementById('compatResultPrice');
  const compatAddCartBtn = document.getElementById('compatAddCartBtn');
  const compatWishlistBtn = document.getElementById('compatWishlistBtn');

  const ALL_VEHICLE_TYPES = [
    'Hatchback', 'Sedan', 'Compact SUV', 'Mid-Size SUV', 'Full-Size SUV',
    'MUV / MPV', 'Crossover', 'Coupe SUV', 'Electric (EV)', 'Hybrid',
    'Luxury Car', 'Pickup / 4x4', 'Commercial / Taxi', 'Universal (Any 2-Rod Headrest Car)'
  ];

  function populateSelect(el, items, placeholder) {
    if (!el) return;
    el.innerHTML = (placeholder ? '<option value="">' + placeholder + '</option>' : '') +
      items.map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('');
    el.disabled = items.length === 0;
  }

  function getAllOems(vType) {
    if (vType && VEHICLE_MATRIX[vType]) return Object.keys(VEHICLE_MATRIX[vType]);
    const all = [];
    Object.keys(VEHICLE_MATRIX).forEach(function (t) {
      Object.keys(VEHICLE_MATRIX[t]).forEach(function (m) { all.push(m); });
    });
    return Array.from(new Set(all));
  }

  function getAllModels(vType, oem) {
    const models = [];
    const types = (vType && VEHICLE_MATRIX[vType]) ? [vType] : Object.keys(VEHICLE_MATRIX);
    types.forEach(function (t) {
      const oems = (oem && VEHICLE_MATRIX[t][oem]) ? [oem] : Object.keys(VEHICLE_MATRIX[t]);
      oems.forEach(function (m) {
        (VEHICLE_MATRIX[t][m] || []).forEach(function (md) { models.push(md); });
      });
    });
    return Array.from(new Set(models));
  }

  function syncColors() {
    if (!compatProduct || !compatColor) return;
    const prod = PRODUCTS_CATALOG[compatProduct.value] || PRODUCTS_CATALOG['seat-tray'];
    populateSelect(compatColor, prod.colors, '');
  }

  if (compatProduct) {
    syncColors();
    compatProduct.addEventListener('change', syncColors);
  }

  const allPopovers = [popoverVehicle, popoverOem, popoverModel, popoverYear].filter(Boolean);
  function closeAllPopovers(except) {
    allPopovers.forEach(function (p) {
      if (p !== except) p.hidden = true;
    });
  }

  function bindCombo(inputEl, popoverEl, getItemsFn, onPickedFn) {
    if (!inputEl || !popoverEl) return;
    function renderOpts(filterText) {
      const q = (filterText || '').trim().toLowerCase();
      const items = getItemsFn().filter(function (item) {
        return !q || item.toLowerCase().includes(q);
      });
      if (items.length === 0) {
        popoverEl.hidden = true;
        return;
      }
      popoverEl.innerHTML = items.map(function (item) {
        return '<button type="button" class="compat-popover-opt" data-val="' + item.replace(/"/g, '&quot;') + '">' + item + '</button>';
      }).join('');
      popoverEl.hidden = false;
    }

    inputEl.addEventListener('focus', function () {
      closeAllPopovers(popoverEl);
      renderOpts('');
    });
    inputEl.addEventListener('click', function () {
      closeAllPopovers(popoverEl);
      renderOpts(inputEl.value);
    });
    inputEl.addEventListener('input', function () {
      closeAllPopovers(popoverEl);
      renderOpts(inputEl.value);
    });

    popoverEl.addEventListener('wheel', function (e) {
      e.stopPropagation();
    }, { passive: true });
    popoverEl.addEventListener('touchmove', function (e) {
      e.stopPropagation();
    }, { passive: true });

    popoverEl.addEventListener('mousedown', function (e) {
      const btn = e.target.closest('.compat-popover-opt');
      if (!btn) return;
      e.preventDefault();
      inputEl.value = btn.getAttribute('data-val') || '';
      popoverEl.hidden = true;
      if (onPickedFn) onPickedFn(inputEl.value);
    });
  }

  bindCombo(compatVehicleType, popoverVehicle, function () { return ALL_VEHICLE_TYPES; });
  bindCombo(compatOem, popoverOem, function () {
    return getAllOems(compatVehicleType ? compatVehicleType.value.trim() : '');
  });
  bindCombo(compatModel, popoverModel, function () {
    return getAllModels(
      compatVehicleType ? compatVehicleType.value.trim() : '',
      compatOem ? compatOem.value.trim() : ''
    );
  });
  bindCombo(compatYear, popoverYear, function () { return MFG_YEARS; }, function () {
    showFitmentResult();
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.compat-combo-field')) closeAllPopovers(null);
  });

  function showFitmentResult() {
    if (!compatResultCard || !compatProduct || !compatColor) return;
    const prod = PRODUCTS_CATALOG[compatProduct.value] || PRODUCTS_CATALOG['seat-tray'];
    const color = compatColor.value || prod.colors[0];
    const vType = compatVehicleType ? compatVehicleType.value : '';
    const oem = compatOem ? compatOem.value : '';
    const model = compatModel ? compatModel.value : '';
    const year = compatYear ? compatYear.value : '';

    const vehicleText = [year, oem, model].filter(Boolean).join(' ') || 'Your Car';
    if (compatResultHeadline) {
      compatResultHeadline.textContent = prod.name + ' (' + color + ') fits ' + vehicleText + (vType ? ' (' + vType + ')' : '');
    }
    if (compatResultMeta) {
      compatResultMeta.textContent = 'Verified universal 2-rod metal headrest lock • 30-second tool-free fit • Up to 20 KG capacity.';
    }
    if (compatResultPrice) {
      compatResultPrice.textContent = formatINR(prod.price);
    }
    compatResultCard.hidden = false;
  }

  if (compatYear) {
    compatYear.addEventListener('change', function () {
      if (compatYear.value) showFitmentResult();
    });
  }

  if (vehicleCompatForm) {
    vehicleCompatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      showFitmentResult();
    });
  }

  if (compatAddCartBtn) {
    compatAddCartBtn.addEventListener('click', function () {
      const prodId = compatProduct ? compatProduct.value : 'seat-tray';
      const color = compatColor ? compatColor.value : 'Matte Black';
      const label = [compatYear && compatYear.value, compatOem && compatOem.value, compatModel && compatModel.value].filter(Boolean).join(' ');
      addToCart(prodId, color, label);
      openUtility('cartDrawer');
    });
  }

  if (compatWishlistBtn) {
    compatWishlistBtn.addEventListener('click', function () {
      const prodId = compatProduct ? compatProduct.value : 'seat-tray';
      const prod = PRODUCTS_CATALOG[prodId] || PRODUCTS_CATALOG['seat-tray'];
      const color = compatColor ? compatColor.value : prod.colors[0];
      const exists = wishlistItems.some(function (w) { return w.productId === prodId && w.variant === color; });
      if (!exists) {
        wishlistItems.push({ productId: prodId, name: prod.name, variant: color, price: prod.price });
        compatWishlistBtn.classList.add('is-saved');
      }
      renderWishlist();
      openUtility('wishlistDrawer');
    });
  }

  renderCart();
  renderWishlist();

  // =========================================================================
  // 11. WELCOME CELEBRATION OFFER POPUP + CONFETTI BURST (AUTO-CLOSES IN 5.5s)
  // =========================================================================
  const welcomeModal = document.getElementById('welcomeOfferModal');
  const welcomeCloseBtn = document.getElementById('welcomeOfferCloseBtn');
  const welcomeClaimBtn = document.getElementById('welcomeClaimBtn');
  const welcomeProgress = document.getElementById('welcomeProgressFill');
  const confettiCanvas = document.getElementById('confettiCanvas');

  let welcomeTimer = null;
  let confettiRunning = false;

  function closeWelcomeModal() {
    if (!welcomeModal) return;
    welcomeModal.classList.remove('is-open');
    welcomeModal.setAttribute('aria-hidden', 'true');
    setBodyScrollLock(false);
    confettiRunning = false;
    if (welcomeTimer) {
      clearTimeout(welcomeTimer);
      welcomeTimer = null;
    }
    triggerHeroAssemblyOnce();
  }

  function startConfettiBurst() {
    if (!confettiCanvas || !confettiCanvas.getContext) return;
    const ctx = confettiCanvas.getContext('2d');
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
    const colors = ['#F9761F', '#FDE047', '#A855F7', '#10B981', '#38BDF8', '#FFFFFF'];
    const particles = [];
    for (let i = 0; i < 85; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8;
      particles.push({
        x: confettiCanvas.width / 2,
        y: confettiCanvas.height * 0.42,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * 360,
        vrot: (Math.random() - 0.5) * 12,
        alpha: 1
      });
    }
    confettiRunning = true;
    function tick() {
      if (!confettiRunning) {
        ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
        return;
      }
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      let alive = 0;
      particles.forEach(function (p) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.rot += p.vrot;
        p.alpha -= 0.009;
        if (p.alpha > 0) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rot * Math.PI) / 180);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          ctx.restore();
        }
      });
      if (alive > 0) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  if (welcomeModal && !welcomeAlreadyShown) {
    try {
      sessionStorage.setItem('smiledrive_welcome_shown', '1');
    } catch (e) {}
    setTimeout(function () {
      welcomeModal.classList.add('is-open');
      welcomeModal.setAttribute('aria-hidden', 'false');
      setBodyScrollLock(true);
      startConfettiBurst();
      if (welcomeProgress) {
        welcomeProgress.style.transition = 'transform 5.5s linear';
        requestAnimationFrame(function () {
          welcomeProgress.style.transform = 'scaleX(0)';
        });
      }
      welcomeTimer = setTimeout(closeWelcomeModal, 5500);
    }, 350);

    if (welcomeCloseBtn) welcomeCloseBtn.addEventListener('click', closeWelcomeModal);
    welcomeModal.addEventListener('click', function (e) {
      if (e.target === welcomeModal) closeWelcomeModal();
    });
    if (welcomeClaimBtn) {
      welcomeClaimBtn.addEventListener('click', function () {
        if (navigator.clipboard) navigator.clipboard.writeText('DIRECT10').catch(function () {});
        closeWelcomeModal();
        openUtility('offersDrawer');
      });
    }
  }
  // =========================================================================
  // SMILEDRIVE® 3D MULTI-COLOR MASCOT CHATBOT ASSISTANT
  // =========================================================================
  (function initSmiledriveBot() {
    const launcher = document.getElementById('sdBotLauncher');
    const panel = document.getElementById('sdBotPanel');
    const closeBtn = document.getElementById('sdBotClose');
    const nudge = document.getElementById('sdBotNudge');
    const messagesEl = document.getElementById('sdBotMessages');
    const chipsEl = document.getElementById('sdBotChips');
    const form = document.getElementById('sdBotForm');
    const input = document.getElementById('sdBotInput');
    const moodEl = document.getElementById('sdBotMood');
    const vortexCanvas = document.getElementById('sdBotVortexCanvas');
    const headCanvas = document.getElementById('sdBotHeadCanvas');
    if (!launcher || !panel || !messagesEl) return;

    // 60 FPS Realistic Iridescent Liquid-Glass Smiling Bubble Character (Pure Transparent, Multi-Color Shift, Blinking & Happy Smile!)
    let bubbleExcite = 0.0;
    let bubbleTargetExcite = 0.0;
    let lookX = 0;
    let lookY = 0;

    window.addEventListener('mousemove', function (e) {
      const rect = launcher.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width * 0.5);
      const dy = e.clientY - (rect.top + rect.height * 0.5);
      const dist = Math.hypot(dx, dy) || 1;
      const pull = Math.min(1, dist / 260);
      lookX = (dx / dist) * pull * 3.2;
      lookY = (dy / dist) * pull * 2.4;
    }, { passive: true });

    function startLiquidBubbleBot(canvas) {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      const s = W / 180;

      // Multi-color iridescent palettes (NO orange — Cyan/Violet/Pink -> Mint/Sky/Lavender -> Magenta/Blue/Aqua -> Periwinkle/Rose/Teal)
      const PALETTES = [
        [192, 268, 318], // Cyan + Purple + Pink (exact reference look!)
        [165, 212, 285], // Aurora Mint + Electric Sky + Violet
        [312, 248, 195], // Hot Pink + Royal Indigo + Aqua
        [205, 288, 162]  // Ice Blue + Orchid + Emerald
      ];

      let t = 0;
      function draw() {
        bubbleExcite += (bubbleTargetExcite - bubbleExcite) * 0.1;
        t += 0.022 + bubbleExcite * 0.014;

        // Smooth continuous multi-color cycle
        const seg = (t * 0.22) % PALETTES.length;
        const p0 = PALETTES[Math.floor(seg)];
        const p1 = PALETTES[(Math.floor(seg) + 1) % PALETTES.length];
        const f = seg - Math.floor(seg);
        const h1 = p0[0] + (p1[0] - p0[0]) * f; // Rim/Cyan highlight hue
        const h2 = p0[1] + (p1[1] - p0[1]) * f; // Core/Lavender body hue
        const h3 = p0[2] + (p1[2] - p0[2]) * f; // Inner/Pink refraction hue

        ctx.clearRect(0, 0, W, H);
        ctx.save();
        ctx.scale(s, s);

        const cx = 90;
        const cy = 84 + Math.sin(t * 1.4) * 2.5;
        const rx = 68 + Math.sin(t * 1.8) * 1.8 + bubbleExcite * 2.5;
        const ry = 66 + Math.cos(t * 1.8) * 1.8 - bubbleExcite * 1.8;

        // 1. Cute translucent bubble droplet tail at bottom-left (just like reference!)
        ctx.save();
        const tailX = cx - 22 + Math.sin(t * 1.6) * 1.5;
        const tailY = cy + 60 + Math.cos(t * 1.6) * 1.2;
        const tailGrad = ctx.createRadialGradient(tailX - 5, tailY - 5, 2, tailX, tailY, 24);
        tailGrad.addColorStop(0, 'hsla(' + h1.toFixed(0) + ', 100%, 82%, 0.92)');
        tailGrad.addColorStop(0.55, 'hsla(' + h2.toFixed(0) + ', 92%, 68%, 0.72)');
        tailGrad.addColorStop(1, 'hsla(' + h3.toFixed(0) + ', 95%, 62%, 0.25)');
        ctx.beginPath();
        ctx.ellipse(tailX, tailY, 22, 17, -0.25, 0, Math.PI * 2);
        ctx.fillStyle = tailGrad;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = 'hsla(' + h1.toFixed(0) + ', 100%, 88%, 0.9)';
        ctx.stroke();
        // Glossy crescent highlight on droplet
        ctx.beginPath();
        ctx.arc(tailX - 5, tailY + 3, 11, 0.4, 2.4);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();

        // 2. Main 3D Liquid-Glass Iridescent Bubble Sphere
        const bodyGrad = ctx.createRadialGradient(cx - 22, cy - 26, 8, cx, cy, rx * 1.05);
        bodyGrad.addColorStop(0, 'hsla(' + h1.toFixed(0) + ', 100%, 92%, 0.96)');
        bodyGrad.addColorStop(0.28, 'hsla(' + h2.toFixed(0) + ', 88%, 74%, 0.94)');
        bodyGrad.addColorStop(0.66, 'hsla(' + h3.toFixed(0) + ', 92%, 64%, 0.92)');
        bodyGrad.addColorStop(0.92, 'hsla(' + h1.toFixed(0) + ', 100%, 66%, 0.95)');
        bodyGrad.addColorStop(1, 'hsla(' + h2.toFixed(0) + ', 95%, 56%, 0.85)');

        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // 3. Swirling Internal Iridescent Glass Caustics (Additive Glow!)
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalCompositeOperation = 'lighter';

        const swirl1X = cx + Math.cos(t * 0.9) * 34;
        const swirl1Y = cy + Math.sin(t * 1.1) * 26;
        const sg1 = ctx.createRadialGradient(swirl1X, swirl1Y, 4, swirl1X, swirl1Y, 56);
        sg1.addColorStop(0, 'hsla(' + h1.toFixed(0) + ', 100%, 75%, 0.55)');
        sg1.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg1;
        ctx.fillRect(0, 0, 180, 190);

        const swirl2X = cx + Math.cos(t * 0.7 + 2.6) * 38;
        const swirl2Y = cy + Math.sin(t * 0.85 + 2.1) * 30;
        const sg2 = ctx.createRadialGradient(swirl2X, swirl2Y, 4, swirl2X, swirl2Y, 54);
        sg2.addColorStop(0, 'hsla(' + h3.toFixed(0) + ', 100%, 72%, 0.55)');
        sg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg2;
        ctx.fillRect(0, 0, 180, 190);

        // Glass Fresnel Rim Glow (Top-left Cyan + Right Pink/Aqua reflection)
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx - 4, ry - 4, 0, -2.5, -0.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(cx, cy, rx - 5, ry - 5, 0, 0.25, 1.35);
        ctx.strokeStyle = 'hsla(' + h1.toFixed(0) + ', 100%, 84%, 0.88)';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(cx, cy, rx - 7, ry - 7, 0, 2.2, 3.6);
        ctx.strokeStyle = 'hsla(' + h1.toFixed(0) + ', 100%, 78%, 0.72)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();

        // Crisp translucent outer bubble rim
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 4. Expressive Living Face (Natural Blinking Eyes + Glossy Catchlights + Cheek Glow + Happy Smile!)
        const blinkCycle = t % 4.6;
        const eyeScaleY = blinkCycle > 4.44 ? Math.max(0.08, Math.abs(Math.cos(((blinkCycle - 4.44) / 0.16) * Math.PI))) : 1;
        const fx = cx + lookX;
        const fy = cy + lookY;

        // Glowing soft white/pink cheeks
        for (let side = -1; side <= 1; side += 2) {
          const chX = fx + side * 41;
          const chY = fy + 13;
          const cg = ctx.createRadialGradient(chX, chY, 1, chX, chY, 12);
          cg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
          cg.addColorStop(0.5, 'hsla(' + h3.toFixed(0) + ', 100%, 85%, 0.45)');
          cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(chX, chY, 12, 7, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cute glossy oval dark eyes with dual specular highlights
        for (let side = -1; side <= 1; side += 2) {
          const ex = fx + side * 23;
          const ey = fy - 6;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.scale(1, eyeScaleY);
          ctx.beginPath();
          ctx.ellipse(0, 0, 8.8, 12.2, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#0B0D18';
          ctx.fill();
          if (eyeScaleY > 0.35) {
            ctx.beginPath();
            ctx.arc(-2.6, -4.2, 3.1, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(2.4, 3.6, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.fill();
          }
          ctx.restore();
        }

        // Happy open laughing smile with glowing pink tongue!
        const mouthW = 21 + bubbleExcite * 4;
        const mouthH = 19 + bubbleExcite * 5;
        const my = fy + 11;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(fx - mouthW, my);
        ctx.quadraticCurveTo(fx, my + 4, fx + mouthW, my);
        ctx.bezierCurveTo(fx + mouthW - 2, my + mouthH * 1.25, fx - mouthW + 2, my + mouthH * 1.25, fx - mouthW, my);
        ctx.closePath();
        ctx.fillStyle = '#150B24';
        ctx.fill();
        ctx.clip();
        // Cute glowing pink tongue inside smile
        const tg = ctx.createRadialGradient(fx, my + mouthH * 0.9, 2, fx, my + mouthH * 0.85, 16);
        tg.addColorStop(0, '#FFB3E6');
        tg.addColorStop(0.65, '#F472B6');
        tg.addColorStop(1, '#BE185D');
        ctx.beginPath();
        ctx.ellipse(fx, my + mouthH * 0.88, 13, 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = tg;
        ctx.fill();
        ctx.restore();

        ctx.restore();
        requestAnimationFrame(draw);
      }
      requestAnimationFrame(draw);
    }

    startLiquidBubbleBot(vortexCanvas);
    startLiquidBubbleBot(headCanvas);

    launcher.addEventListener('mouseenter', function () { bubbleTargetExcite = 1.0; });
    launcher.addEventListener('mouseleave', function () { bubbleTargetExcite = 0.0; });

    let isOpen = false;
    let greeted = false;

    function setMood(text, boost) {
      if (moodEl) moodEl.textContent = text;
      if (boost) {
        bubbleTargetExcite = 1.3;
        setTimeout(function () { bubbleTargetExcite = 0.0; }, 950);
      }
    }

    function appendMessage(role, html, actions) {
      const div = document.createElement('div');
      div.className = 'sd-msg ' + (role === 'user' ? 'is-user' : 'is-bot');
      div.innerHTML = html;

      if (actions && actions.length) {
        const actWrap = document.createElement('div');
        actWrap.className = 'sd-msg-actions';
        actions.forEach(function (act) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sd-msg-action-btn';
          b.textContent = act.label;
          b.addEventListener('click', act.onClick);
          actWrap.appendChild(b);
        });
        div.appendChild(actWrap);
      }

      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function openBot() {
      isOpen = true;
      panel.classList.add('is-open');
      panel.setAttribute('aria-hidden', 'false');
      launcher.setAttribute('aria-expanded', 'true');
      if (nudge) nudge.classList.add('is-hidden');
      setMood('Happy to help', true);
      if (!greeted) {
        greeted = true;
        appendMessage(
          'bot',
          'Hi! I\'m your <strong>SMILEDRIVE&reg; Buddy</strong>. Ask me about car fitment, 20 KG load testing, today\'s <strong>10% OFF / Buy 2 at 20% OFF</strong> offers, or our Seat Tray &amp; PU Organizer!'
        );
      }
      setTimeout(function () { if (input) input.focus(); }, 220);
    }

    function closeBot() {
      isOpen = false;
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
      launcher.setAttribute('aria-expanded', 'false');
    }

    launcher.addEventListener('click', function () {
      if (isOpen) closeBot();
      else openBot();
    });
    if (nudge) nudge.addEventListener('click', openBot);
    if (closeBtn) closeBtn.addEventListener('click', closeBot);

    // Stop background scroll bleed while scrolling inside chat messages
    messagesEl.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });
    messagesEl.addEventListener('touchmove', function (e) { e.stopPropagation(); }, { passive: true });

    const KNOWN_CARS = [
      'swift','creta','nexon','innova','fortuner','thar','scorpio','xuv','xuv700','xuv300',
      'baleno','brezza','ertiga','dzire','wagonr','alto','fronx','grand vitara','seltos',
      'sonet','carens','venue','verna','i20','i10','punch','harrier','safari','altroz','tiago',
      'city','amaze','elevate','kushaq','slavia','taigun','virtus','hector','astor','compass',
      'bmw','mercedes','audi','toyota','maruti','hyundai','tata','mahindra','kia','honda','skoda','vw','suv','sedan','hatchback'
    ];

    function buildReply(rawText) {
      const q = (rawText || '').toLowerCase().trim();
      const matchedCar = KNOWN_CARS.find(function (c) { return q.indexOf(c) !== -1; });

      if (/^(hi|hello|hey|vanakkam|hii|yo)\b/.test(q)) {
        return {
          mood: 'Warm & Friendly',
          html: 'Hello! Welcome to <strong>SMILEDRIVE&reg;</strong>. How can I help with your car backseat upgrade today?',
          actions: [
            { label: 'View Offers', onClick: function () { closeBot(); openUtility('offersDrawer'); } },
            { label: 'Shop Now', onClick: function () { closeBot(); openBuyChannelModal('seat-tray'); } }
          ]
        };
      }

      if (q.includes('offer') || q.includes('discount') || q.includes('coupon') || q.includes('10%') || q.includes('20%') || q.includes('deal')) {
        return {
          mood: 'Excited about Deals',
          html: 'Today\'s verified <strong>SMILEDRIVE&reg; Offers</strong>:<br>&bull; <strong>Get 10% OFF on Direct Orders</strong> (auto-applied on Official Website Direct)<br>&bull; <strong>Buy 2 at 20% OFF</strong> (auto-applied when you add 2+ items)',
          actions: [
            { label: 'Open Offers Drawer', onClick: function () { closeBot(); openUtility('offersDrawer'); } },
            { label: 'Buy Direct (10% OFF)', onClick: function () { closeBot(); openBuyChannelModal('seat-tray'); } }
          ]
        };
      }

      if (matchedCar || q.includes('fit') || q.includes('car') || q.includes('compat') || q.includes('headrest') || q.includes('suit')) {
        const carLabel = matchedCar ? ('<strong>' + matchedCar.toUpperCase() + '</strong> &amp; ') : '';
        return {
          mood: 'Checking Fitment',
          html: 'Yes! ' + carLabel + '<strong>98%+ Indian cars</strong> (Hatchbacks, Sedans, SUVs &amp; MPVs) with standard <strong>2 metal headrest rods</strong> are compatible. Installs tool-free in <strong>30 seconds</strong> and folds completely flat when unused.',
          actions: [
            { label: 'Open Fitment Check', onClick: function () { closeBot(); const el = document.getElementById('compatibility'); if (el) el.scrollIntoView({ behavior: 'smooth' }); } }
          ]
        };
      }

      if (q.includes('weight') || q.includes('kg') || q.includes('load') || q.includes('fea') || q.includes('strong') || q.includes('quality') || q.includes('wobble')) {
        return {
          mood: 'Engineering Mode',
          html: 'Every SMILEDRIVE&reg; Foldable Backseat Tray is physically endurance-tested with <strong>dual 10 KG calibration weights (20 KG total)</strong> and structurally verified via <strong>3D FEA stress-strain simulation</strong> — zero sagging on highway bumps!',
          actions: [
            { label: 'Watch 20 KG Load Test', onClick: function () { closeBot(); const el = document.getElementById('engineering'); if (el) el.scrollIntoView({ behavior: 'smooth' }); } }
          ]
        };
      }

      if (q.includes('install') || q.includes('setup') || q.includes('fix') || q.includes('fold') || q.includes('how')) {
        return {
          mood: 'Step-by-Step Guide',
          html: 'Super easy <strong>30-second tool-free setup</strong>: clamp onto the 2 metal headrest rods, lock the rear support knobs, and adjust the 0–60 mm height slider &amp; 360&deg; rotatable mobile stand. Simply fold &amp; lock flat when not in use!'
        };
      }

      if (q.includes('compare') || q.includes('price') || q.includes('cost') || q.includes('organizer') || q.includes('tray') || q.includes('leather') || q.includes('product') || q.includes('buy') || q.includes('amazon') || q.includes('flipkart')) {
        return {
          mood: 'Product Specialist',
          html: 'We offer two bestselling backseat upgrades:<br>&bull; <strong>Foldable Backseat Tray (Matte Black):</strong> &#8377;2,849 (<strong>&#8377;2,564</strong> Direct with 10% OFF) — 20 KG ABS laptop &amp; dining desk + 360&deg; phone holder.<br>&bull; <strong>PU Leather Backseat Organizer (Beige / Black):</strong> &#8377;1,999 — wipe-clean PU leather with foldable tray + multi-storage pockets.<br>Available on <strong>Official Website Direct, Amazon India &amp; Flipkart</strong>.',
          actions: [
            { label: 'Choose Where to Buy', onClick: function () { closeBot(); openBuyChannelModal('seat-tray'); } },
            { label: 'See Products', onClick: function () { closeBot(); const el = document.getElementById('productCards'); if (el) el.scrollIntoView({ behavior: 'smooth' }); } }
          ]
        };
      }

      if (q.includes('ship') || q.includes('deliver') || q.includes('support') || q.includes('contact') || q.includes('email') || q.includes('return') || q.includes('help')) {
        return {
          mood: 'Customer Care',
          html: '<strong>Shipping:</strong> Free Pan-India Delivery.<br><strong>Support:</strong> Instant help right here in SMILEDRIVE Support Chat &amp; Order Help Desk.'
        };
      }

      return {
        mood: 'Curious & Ready',
        html: 'Great question! I can help you with <strong>Car Fitment</strong> (just type your car name like Creta, Swift, Nexon), <strong>10% &amp; 20% Offers</strong>, <strong>20 KG Load Testing</strong>, <strong>Pricing</strong>, or <strong>Direct / Amazon / Flipkart Buy Options</strong>.',
        actions: [
          { label: '10% & 20% Offers', onClick: function () { closeBot(); openUtility('offersDrawer'); } },
          { label: 'Buy Options', onClick: function () { closeBot(); openBuyChannelModal('seat-tray'); } }
        ]
      };
    }

    function handleQuery(text) {
      const clean = (text || '').trim();
      if (!clean) return;
      appendMessage('user', clean.replace(/</g, '&lt;'));
      setMood('Thinking...', false);
      const typing = appendMessage('bot', '<em>Thinking...</em>');
      setTimeout(function () {
        typing.remove();
        const rep = buildReply(clean);
        setMood(rep.mood, true);
        appendMessage('bot', rep.html, rep.actions);
      }, 420);
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!input) return;
        const val = input.value;
        input.value = '';
        handleQuery(val);
      });
    }

    if (chipsEl) {
      chipsEl.addEventListener('click', function (e) {
        const btn = e.target.closest('.sd-bot-chip');
        if (!btn) return;
        handleQuery(btn.getAttribute('data-bot-q') || btn.textContent);
      });
    }

    // Sync chatbot queries live to Rust + PostgreSQL API
    const origHandle = handleQuery;
    handleQuery = function (text) {
      origHandle(text);
      const clean = (text || '').trim();
      if (clean) {
        const topic = /fit|car/i.test(clean) ? 'Fitment' : (/offer|10%|20%/i.test(clean) ? 'Offers' : 'General');
        fetch('/api/chats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: topic, q: clean, a: 'Answered by SMILEDRIVE AI' })
        }).catch(function () {});
      }
    };
  })();

  // =========================================================================
  // REAL RUST + POSTGRESQL BACKEND INTEGRATION (AUTH, VISITS & LIVE PRODUCTS)
  // =========================================================================
  (function initRustBackendBridge() {
    const TOKEN_KEY = 'smiledrive_user_token';
    const USER_KEY = 'smiledrive_user_profile';

    // 1. Record live visit in PostgreSQL (once per session)
    if (!sessionStorage.getItem('sd_pg_visit')) {
      sessionStorage.setItem('sd_pg_visit', '1');
      fetch('/api/visit', { method: 'POST' }).catch(function () {});
    }

    // 2. Real Customer Log In (Name + WhatsApp) / Sign Up (Gmail + Password) against Rust + PostgreSQL
    const authFormEl = document.getElementById('authForm');
    const authModeTabs = document.getElementById('authModeTabs');
    const authNameInput = document.getElementById('authNameInput');
    const authWhatsappWrap = document.getElementById('authWhatsappWrap');
    const authWhatsappInput = document.getElementById('authWhatsappInput');
    const authOtpWrap = document.getElementById('authOtpWrap');
    const authOtpInput = document.getElementById('authOtpInput');
    const authOtpHint = document.getElementById('authOtpHint');
    const authEditPhoneBtn = document.getElementById('authEditPhoneBtn');
    const authResendOtpBtn = document.getElementById('authResendOtpBtn');
    const authEmailWrap = document.getElementById('authEmailWrap');
    const authEmailInput = document.getElementById('authEmailInput');
    const authPassWrap = document.getElementById('authPassWrap');
    const authPassEl = document.getElementById('authPasswordInput');
    const authSubmitBtn = document.getElementById('authSubmitBtn');
    const authFeedback = document.getElementById('authFeedbackMsg');
    const authTitle = document.getElementById('authModalTitle');
    const authSub = document.getElementById('authModalSub');
    const authLoggedInBox = document.getElementById('authLoggedInBox');
    const authAvatarInitials = document.getElementById('authAvatarInitials');
    const authOpenCartBtn = document.getElementById('authOpenCartBtn');
    const authUserName = document.getElementById('authUserName');
    const authUserEmail = document.getElementById('authUserEmail');
    const authLogoutBtn = document.getElementById('authLogoutBtn');
    let authMode = 'login';
    let otpStep = false;
    let otpCooldownTimer = null;

    function resetOtpStep() {
      otpStep = false;
      if (otpCooldownTimer) { clearInterval(otpCooldownTimer); otpCooldownTimer = null; }
      setElVisible(authOtpWrap, false);
      if (authOtpInput) authOtpInput.value = '';
      if (authNameInput) authNameInput.readOnly = false;
      if (authWhatsappInput) authWhatsappInput.readOnly = false;
    }

    function startOtpCooldown() {
      if (!authResendOtpBtn) return;
      if (otpCooldownTimer) clearInterval(otpCooldownTimer);
      let secs = 30;
      authResendOtpBtn.disabled = true;
      authResendOtpBtn.textContent = 'Resend in ' + secs + 's';
      otpCooldownTimer = setInterval(function () {
        secs -= 1;
        if (secs <= 0) {
          clearInterval(otpCooldownTimer);
          otpCooldownTimer = null;
          authResendOtpBtn.disabled = false;
          authResendOtpBtn.textContent = 'Resend OTP';
        } else {
          authResendOtpBtn.textContent = 'Resend in ' + secs + 's';
        }
      }, 1000);
    }

    function setElVisible(el, visible) {
      if (!el) return;
      el.hidden = !visible;
      el.style.display = visible ? '' : 'none';
    }

    function setAuthMode(mode) {
      authMode = mode;
      resetOtpStep();
      const isReg = mode === 'register';
      setElVisible(authWhatsappWrap, !isReg);
      setElVisible(authEmailWrap, isReg);
      setElVisible(authPassWrap, isReg);
      if (authSubmitBtn) authSubmitBtn.textContent = isReg ? 'Create Account & Sign In →' : 'Send WhatsApp OTP →';
      if (authTitle) authTitle.textContent = isReg ? 'Create Account' : 'WhatsApp OTP Log In';
      if (authSub) authSub.textContent = isReg
        ? 'Sign up with your Gmail & create a SMILEDRIVE® password.'
        : 'Enter your name & WhatsApp number to receive a 6-digit OTP.';
      setElVisible(authFeedback, false);
      if (authModeTabs) {
        authModeTabs.querySelectorAll('.auth-tab-btn').forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-auth-mode') === mode);
        });
      }
    }

    if (authEditPhoneBtn) {
      authEditPhoneBtn.addEventListener('click', function () {
        resetOtpStep();
        if (authSubmitBtn) authSubmitBtn.textContent = 'Send WhatsApp OTP →';
        setElVisible(authFeedback, false);
        if (authWhatsappInput) authWhatsappInput.focus();
      });
    }

    if (authResendOtpBtn) {
      authResendOtpBtn.addEventListener('click', function () {
        if (authResendOtpBtn.disabled) return;
        const name = authNameInput ? authNameInput.value.trim() : '';
        const wa = authWhatsappInput ? authWhatsappInput.value.trim() : '';
        authResendOtpBtn.disabled = true;
        authResendOtpBtn.textContent = 'Sending...';
        fetch('/api/auth/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: name, whatsapp: wa })
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (res) {
            if (!res.ok) {
              showAuthFeedback(res.data.error || 'Could not resend OTP.', true);
              authResendOtpBtn.disabled = false;
              authResendOtpBtn.textContent = 'Resend OTP';
              return;
            }
            showAuthFeedback('New 6-digit OTP sent to your WhatsApp!', false);
            startOtpCooldown();
          })
          .catch(function () {
            showAuthFeedback('Could not reach server. Please try again.', true);
            authResendOtpBtn.disabled = false;
            authResendOtpBtn.textContent = 'Resend OTP';
          });
      });
    }

    function showStoreToast(message) {
      let toast = document.getElementById('sdGlobalToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'sdGlobalToast';
        toast.className = 'sd-global-toast';
        document.body.appendChild(toast);
      }
      toast.innerHTML = '<span class="sd-toast-check">&#10003;</span><span>' + message + '</span>';
      toast.classList.add('is-visible');
      clearTimeout(toast._t);
      toast._t = setTimeout(function () {
        toast.classList.remove('is-visible');
      }, 3200);
    }

    function updateHeaderAccountBadge(user) {
      document.querySelectorAll('[data-open-auth]').forEach(function (btn) {
        btn.classList.toggle('is-logged-in', Boolean(user));
        if (user && user.name) {
          btn.setAttribute('title', 'Signed in as ' + user.name);
        } else {
          btn.setAttribute('title', 'Log In / Sign Up');
        }
      });
    }

    function getLoggedInUser() {
      try {
        const u = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
        if (u && localStorage.getItem(TOKEN_KEY)) return u;
      } catch (e) {}
      return null;
    }

    function closeAccountDropdown() {
      const dd = document.getElementById('sdAccountDropdown');
      if (dd) dd.classList.remove('is-open');
    }

    function ensureAccountDropdown() {
      let dd = document.getElementById('sdAccountDropdown');
      if (dd) return dd;
      dd = document.createElement('div');
      dd.id = 'sdAccountDropdown';
      dd.className = 'sd-account-dropdown';
      dd.innerHTML =
        '<div class="sd-acc-head">' +
          '<div class="sd-acc-avatar" id="sdAccAvatar">SD</div>' +
          '<div class="sd-acc-info">' +
            '<strong id="sdAccName">Member</strong>' +
            '<span id="sdAccSub"></span>' +
          '</div>' +
        '</div>' +
        '<div class="sd-acc-menu">' +
          '<button type="button" class="sd-acc-item" data-acc-act="cart">My Cart</button>' +
          '<button type="button" class="sd-acc-item" data-acc-act="wishlist">My Wishlist</button>' +
          '<button type="button" class="sd-acc-item" data-acc-act="offers">10% &amp; 20% Offers</button>' +
          '<a href="admin.html" class="sd-acc-item">Super Admin</a>' +
          '<button type="button" class="sd-acc-item is-logout" data-acc-act="logout">Sign Out</button>' +
        '</div>';
      document.body.appendChild(dd);

      dd.addEventListener('click', function (e) {
        const item = e.target.closest('[data-acc-act]');
        if (!item) return;
        const act = item.getAttribute('data-acc-act');
        closeAccountDropdown();
        if (act === 'cart') {
          const btn = document.querySelector('[data-open-cart]');
          if (btn) btn.click();
        } else if (act === 'wishlist') {
          const btn = document.querySelector('[data-open-wishlist]');
          if (btn) btn.click();
        } else if (act === 'offers') {
          const btn = document.querySelector('[data-open-offers]');
          if (btn) btn.click();
        } else if (act === 'logout') {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          renderLoggedInState();
          showStoreToast('Signed out successfully.');
        }
      });

      document.addEventListener('click', function (e) {
        if (!dd.classList.contains('is-open')) return;
        if (e.target.closest('#sdAccountDropdown') || e.target.closest('[data-open-auth]')) return;
        closeAccountDropdown();
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeAccountDropdown();
      });

      return dd;
    }

    window.__handleSmileDriveAccountClick = function (anchorBtn) {
      const user = getLoggedInUser();
      if (!user) return false; // Not logged in -> open Login/SignUp split popup
      const dd = ensureAccountDropdown();
      const wasOpen = dd.classList.contains('is-open');
      if (wasOpen) {
        closeAccountDropdown();
        return true;
      }
      const displayName = (user.name || 'Member').trim();
      const initials = displayName.split(/\s+/).slice(0, 2).map(function (p) { return p[0] ? p[0].toUpperCase() : ''; }).join('') || 'SD';
      const avEl = document.getElementById('sdAccAvatar');
      const nmEl = document.getElementById('sdAccName');
      const sbEl = document.getElementById('sdAccSub');
      if (avEl) avEl.textContent = initials;
      if (nmEl) nmEl.textContent = displayName;
      if (sbEl) sbEl.textContent = user.whatsapp || user.email || 'SMILEDRIVE® Member';

      const rect = anchorBtn.getBoundingClientRect();
      dd.style.top = Math.round(rect.bottom + 10) + 'px';
      dd.style.right = Math.max(12, Math.round(window.innerWidth - rect.right)) + 'px';
      dd.classList.add('is-open');
      return true;
    };

    function renderLoggedInState() {
      const user = getLoggedInUser();
      const loggedIn = Boolean(user);
      // Never show the old giant "Account Active" box inside login popup
      setElVisible(authLoggedInBox, false);
      setElVisible(authFormEl, true);
      setElVisible(authModeTabs, true);
      updateHeaderAccountBadge(loggedIn ? user : null);
      if (!loggedIn) {
        setAuthMode(authMode);
      }
    }

    window.__setSmileDriveAuthMode = function (mode) {
      authMode = mode === 'register' ? 'register' : 'login';
      renderLoggedInState();
    };

    if (authOpenCartBtn) {
      authOpenCartBtn.addEventListener('click', function () {
        const m = document.getElementById('authModal');
        if (m) {
          m.classList.remove('is-open');
          m.setAttribute('aria-hidden', 'true');
        }
        const cartTrigger = document.querySelector('[data-open-cart]');
        if (cartTrigger) cartTrigger.click();
      });
    }

    if (authModeTabs) {
      authModeTabs.addEventListener('click', function (e) {
        const btn = e.target.closest('.auth-tab-btn');
        if (btn) setAuthMode(btn.getAttribute('data-auth-mode'));
      });
    }

    if (authLogoutBtn) {
      authLogoutBtn.addEventListener('click', function () {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        renderLoggedInState();
      });
    }

    function showAuthFeedback(msg, isError) {
      if (!authFeedback) return;
      authFeedback.hidden = false;
      authFeedback.style.color = isError ? '#DC2626' : '#059669';
      authFeedback.style.background = isError ? 'rgba(220,38,38,0.08)' : 'rgba(5,150,105,0.1)';
      authFeedback.textContent = msg;
    }

    if (authFormEl) {
      authFormEl.addEventListener('submit', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const name = authNameInput ? authNameInput.value.trim() : '';
        if (authFeedback) authFeedback.hidden = true;

        let endpoint = '/api/auth/send-otp';
        let payload = {};
        if (authMode === 'login') {
          const wa = authWhatsappInput ? authWhatsappInput.value.trim() : '';
          if (name.length < 2) { showAuthFeedback('Please enter your full name.', true); return; }
          if (wa.replace(/\D/g, '').length < 10) { showAuthFeedback('Please enter a valid 10-digit WhatsApp number.', true); return; }

          if (!otpStep) {
            // STEP 1: Send 6-digit OTP to customer's WhatsApp via Baileys
            if (authSubmitBtn) {
              authSubmitBtn.disabled = true;
              authSubmitBtn.textContent = 'Sending WhatsApp OTP...';
            }
            fetch('/api/auth/send-otp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: name, whatsapp: wa })
            })
              .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
              .then(function (res) {
                if (authSubmitBtn) authSubmitBtn.disabled = false;
                if (!res.ok) {
                  if (authSubmitBtn) authSubmitBtn.textContent = 'Send WhatsApp OTP →';
                  showAuthFeedback(res.data.error || 'Could not send WhatsApp OTP.', true);
                  return;
                }
                otpStep = true;
                if (authNameInput) authNameInput.readOnly = true;
                if (authWhatsappInput) authWhatsappInput.readOnly = true;
                setElVisible(authOtpWrap, true);
                if (authOtpHint) authOtpHint.textContent = 'OTP sent to ' + (res.data.whatsapp || '+91 ' + wa);
                if (authSubmitBtn) authSubmitBtn.textContent = 'Verify OTP & Log In →';
                showAuthFeedback(res.data.message || '6-digit OTP sent to your WhatsApp!', false);
                startOtpCooldown();
                if (authOtpInput) setTimeout(function () { authOtpInput.focus(); }, 60);
              })
              .catch(function () {
                if (authSubmitBtn) {
                  authSubmitBtn.disabled = false;
                  authSubmitBtn.textContent = 'Send WhatsApp OTP →';
                }
                showAuthFeedback('Could not reach WhatsApp OTP server. Please try again.', true);
              });
            return;
          }

          // STEP 2: Verify 6-digit OTP
          const otp = authOtpInput ? authOtpInput.value.replace(/\D/g, '') : '';
          if (otp.length !== 6) {
            showAuthFeedback('Please enter the 6-digit OTP from your WhatsApp.', true);
            if (authOtpInput) authOtpInput.focus();
            return;
          }
          endpoint = '/api/auth/verify-otp';
          payload = { name: name, whatsapp: wa, otp: otp };
        } else {
          const email = authEmailInput ? authEmailInput.value.trim() : '';
          const password = authPassEl ? authPassEl.value.trim() : '';
          if (!email || !email.includes('@')) { showAuthFeedback('Please enter a valid Gmail address.', true); return; }
          if (password.length < 4) { showAuthFeedback('Password must be at least 4 characters.', true); return; }
          endpoint = '/api/auth/register';
          payload = { name: name || undefined, email: email, password: password };
        }

        if (authSubmitBtn) {
          authSubmitBtn.disabled = true;
          authSubmitBtn.textContent = authMode === 'register' ? 'Creating Account...' : 'Verifying OTP...';
        }

        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (res) {
            if (authSubmitBtn) {
              authSubmitBtn.disabled = false;
              authSubmitBtn.textContent = authMode === 'register'
                ? 'Create Account & Sign In →'
                : (otpStep ? 'Verify OTP & Log In →' : 'Send WhatsApp OTP →');
            }
            if (!res.ok) {
              showAuthFeedback(res.data.error || 'Could not sign in. Please try again.', true);
              return;
            }
            resetOtpStep();
            localStorage.setItem(TOKEN_KEY, res.data.token);
            localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
            renderLoggedInState();
            const m = document.getElementById('authModal');
            if (m) {
              m.classList.remove('is-open');
              m.setAttribute('aria-hidden', 'true');
            }
            const firstName = ((res.data.user && res.data.user.name) || 'Member').split(/\s+/)[0];
            showStoreToast(authMode === 'register'
              ? 'Sign Up Successful! Welcome, ' + firstName + '.'
              : 'Login Successful! Welcome, ' + firstName + '.');
          })
          .catch(function () {
            if (authSubmitBtn) {
              authSubmitBtn.disabled = false;
              authSubmitBtn.textContent = authMode === 'register' ? 'Create Account & Sign In →' : 'Log In Instantly →';
            }
            showAuthFeedback('Server unreachable. Please try again.', true);
          });
      }, true);
    }

    renderLoggedInState();

    // 3. Product Card Top-Right Wishlist & Add-to-Cart Icon Handlers
    document.addEventListener('click', function (e) {
      const wishBtn = e.target.closest('[data-card-wishlist]');
      if (wishBtn) {
        const pid = wishBtn.getAttribute('data-card-wishlist') || 'seat-tray';
        const color = wishBtn.getAttribute('data-card-color') || 'Matte Black';
        const prod = PRODUCTS_CATALOG[pid] || { name: wishBtn.getAttribute('data-card-name') || 'SMILEDRIVE® Product', price: Number(wishBtn.getAttribute('data-card-price')) || 1999 };
        const existIdx = wishlistItems.findIndex(function (w) { return w.productId === pid && w.variant === color; });
        if (existIdx >= 0) {
          wishlistItems.splice(existIdx, 1);
          wishBtn.classList.remove('is-wishlisted');
        } else {
          wishlistItems.push({ productId: pid, name: prod.name, variant: color, price: prod.price });
          wishBtn.classList.add('is-wishlisted');
        }
        renderWishlist();
        return;
      }

      const cartBtn = e.target.closest('[data-card-cart]');
      if (cartBtn) {
        const pid = cartBtn.getAttribute('data-card-cart') || 'seat-tray';
        const color = cartBtn.getAttribute('data-card-color') || 'Matte Black';
        addToCart(pid, color, '');
        cartBtn.classList.add('is-added');
        setTimeout(function () { cartBtn.classList.remove('is-added'); }, 900);
        openUtility('cartDrawer');
      }
    });

    // 4. Load custom products published from Super Admin PostgreSQL directly into .models-grid
    const grid = document.querySelector('.models-grid');
    if (grid) {
      fetch('/api/products')
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (list) {
          if (!Array.isArray(list)) return;
          list.filter(function (p) { return !p.core; }).forEach(function (p) {
            const slug = p.slug || ('custom-' + p.id);
            PRODUCTS_CATALOG[slug] = { name: p.name, price: Number(p.price || 1999), colors: [p.color || 'Standard'] };
            const card = document.createElement('article');
            card.className = 'model-card';
            card.innerHTML =
              '<div class="model-pedestal">' +
              '<div class="card-quick-icons">' +
              '<button type="button" class="card-icon-btn" data-card-wishlist="' + slug + '" data-card-color="' + (p.color || 'Standard') + '" title="Add to Wishlist"><svg viewBox="0 0 24 24" fill="none"><path d="M12 20.2s-7.4-4.7-9.1-9.1C1.8 8.2 3.6 5 6.8 5c1.9 0 3.4 1 5.2 2.9C13.8 6 15.3 5 17.2 5c3.2 0 5 3.2 3.9 6.1-1.7 4.4-9.1 9.1-9.1 9.1Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg></button>' +
              '<button type="button" class="card-icon-btn" data-card-cart="' + slug + '" data-card-color="' + (p.color || 'Standard') + '" title="Add to Cart"><svg viewBox="0 0 24 24" fill="none"><path d="M3 4.5h2.2l2.1 10.2a1.4 1.4 0 0 0 1.4 1.1h8.8a1.4 1.4 0 0 0 1.4-1.1L20.5 8H6.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.6" cy="19.6" r="1.4" fill="currentColor"/><circle cx="17.2" cy="19.6" r="1.4" fill="currentColor"/></svg></button>' +
              '</div>' +
              '<img src="' + (p.img || 'assets/p1-studio-hd.png') + '" alt="' + p.name + '" class="static-model-img" style="max-height:220px;object-fit:contain;" />' +
              '</div>' +
              '<div class="model-card-top"><span class="ecom-brand">SMILEDRIVE<sup>&reg;</sup> &bull; &#8377;' + Number(p.price || 1999).toLocaleString('en-IN') + '</span></div>' +
              '<div class="model-content"><h3>' + p.name + '</h3><p class="model-purpose">' + (p.desc || '') + '</p>' +
              '<button type="button" class="ecom-buy-btn" data-open-buy-modal="seat-tray"><span>Buy Now</span></button></div>';
            grid.appendChild(card);
          });
        })
        .catch(function () {});
    }
  })();

  // Global Bulletproof Popup Scroll-Lock Guard (Background NEVER scrolls while ANY popup/modal/drawer is open!)
  (function initUniversalPopupScrollLock() {
    const POPUP_SELECTOR = '.auth-modal-backdrop.is-open, .utility-modal-backdrop.is-open, .utility-drawer-backdrop.is-open, .specs-modal-backdrop.is-open, .celebration-modal-backdrop.is-open';
    const SCROLLABLE_INNER = '.auth-modal-card, .utility-modal-card, .utility-drawer-body, .specs-modal-card, .celebration-modal-card, .sd-bot-messages';

    function hasOpenPopup() {
      return Boolean(document.querySelector(POPUP_SELECTOR));
    }

    function syncLock() {
      const locked = hasOpenPopup();
      document.documentElement.classList.toggle('is-scroll-locked', locked);
      document.body.classList.toggle('is-scroll-locked', locked);
      document.body.style.overflow = locked ? 'hidden' : '';
      if (lenis) {
        if (locked) lenis.stop();
        else lenis.start();
      }
    }

    const obs = new MutationObserver(syncLock);
    document.querySelectorAll('.auth-modal-backdrop, .utility-modal-backdrop, .utility-drawer-backdrop, .specs-modal-backdrop, .celebration-modal-backdrop').forEach(function (el) {
      obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    });

    // Block wheel/touch scroll from leaking to the background page whenever any popup is open
    function blockBackgroundScroll(e) {
      if (!hasOpenPopup()) return;
      const inner = e.target.closest(SCROLLABLE_INNER);
      if (!inner) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Inside scrollable popup: stop propagation so Lenis/window never moves
      e.stopPropagation();
      if (e.type === 'wheel') {
        const atTop = inner.scrollTop <= 0 && e.deltaY < 0;
        const atBottom = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 1 && e.deltaY > 0;
        if (inner.scrollHeight <= inner.clientHeight || atTop || atBottom) {
          e.preventDefault();
        }
      }
    }

    window.addEventListener('wheel', blockBackgroundScroll, { passive: false, capture: true });
    window.addEventListener('touchmove', blockBackgroundScroll, { passive: false, capture: true });
    syncLock();
  })();

  // Password Show / Hide Eye Toggle in Login Modal
  const authPassInput = document.getElementById('authPasswordInput');
  const authEyeToggle = document.getElementById('authEyeToggle');
  if (authPassInput && authEyeToggle) {
    authEyeToggle.addEventListener('click', function () {
      const showing = authPassInput.type === 'text';
      authPassInput.type = showing ? 'password' : 'text';
      authEyeToggle.classList.toggle('is-visible', !showing);
      authEyeToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      authEyeToggle.setAttribute('title', showing ? 'Show password' : 'Hide password');
    });
  }
})();
