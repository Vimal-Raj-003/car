/* ==========================================================================
   SMILEDRIVE® — Hero + Travelling BLACK Product 1 Scroll Engine (Lenis + GSAP)
   The product NEVER changes colour: it stays the exact matte-black tray.
   Family stage is pinned: product flies in -> locks on headrest rods ->
   same black tray is used for feeding + drawing.
   ========================================================================== */

(function () {
  'use strict';

  // 1. Lenis Smooth Scroll + GSAP ScrollTrigger Sync
  let lenis = null;
  if (typeof window.Lenis !== 'undefined') {
    lenis = new window.Lenis({
      duration: 1.15,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      syncTouch: false
    });

    if (typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
      window.gsap.registerPlugin(window.ScrollTrigger);
      lenis.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      (function rafLoop(time) {
        lenis.raf(time);
        requestAnimationFrame(rafLoop);
      })(0);
    }
  }

  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      const targetId = link.getAttribute('href');
      if (!targetId || targetId === '#') return;
      const targetEl = document.querySelector(targetId);
      if (!targetEl) return;
      e.preventDefault();
      const drawer = document.getElementById('mobileNavDrawer');
      const menuBtn = document.getElementById('mobileMenuBtn');
      if (drawer && drawer.classList.contains('is-open')) {
        drawer.classList.remove('is-open');
        drawer.setAttribute('aria-hidden', 'true');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
      }
      if (lenis) lenis.scrollTo(targetEl, { offset: 0, duration: 1.25 });
      else targetEl.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // 1b. Mobile menu drawer toggle
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileNavDrawer = document.getElementById('mobileNavDrawer');
  if (mobileMenuBtn && mobileNavDrawer) {
    mobileMenuBtn.addEventListener('click', function () {
      const open = mobileNavDrawer.classList.toggle('is-open');
      mobileNavDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
      mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // 2. Hero contrast backdrop switcher
  const bgChips = document.querySelectorAll('[data-bg]');
  bgChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      document.body.setAttribute('data-backdrop', chip.getAttribute('data-bg'));
      bgChips.forEach(function (c) { c.classList.toggle('is-active', c === chip); });
    });
  });

  // 3. Product 02 Beige / Black switcher (final lineup card only)
  const p2Btns = document.querySelectorAll('[data-p2-color]');
  const p2ImgBeige = document.getElementById('p2ImgBeige');
  const p2ImgBlack = document.getElementById('p2ImgBlack');
  p2Btns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const color = btn.getAttribute('data-p2-color');
      p2Btns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      if (p2ImgBeige && p2ImgBlack) {
        p2ImgBeige.classList.toggle('is-active', color === 'beige');
        p2ImgBlack.classList.toggle('is-active', color === 'black');
      }
    });
  });

  // 4. TRAVELLING BLACK PRODUCT ENGINE
  const siteHeader = document.getElementById('siteHeader');
  const rig = document.getElementById('travellingRig');
  const rigFlightBadge = document.getElementById('rigFlightBadge');
  const rigBadgeText = document.getElementById('rigBadgeText');
  const railLineFill = document.getElementById('railLineFill');
  const famSection = document.getElementById('family');
  const famSticky = document.getElementById('familySticky');
  const famUseLayer = document.getElementById('famUseLayer');
  const famCaptionText = document.getElementById('famCaptionText');

  const navItems = document.querySelectorAll('.nav-item[data-nav]');
  const railSteps = document.querySelectorAll('.rail-step[data-rail]');

  const STOPS_DEF = [
    { dockId: 'dockHero', sectionId: 'overview', key: 'overview', badge: '', fitScale: 1.0 },
    { dockId: 'dockFamily', sectionId: 'family', key: 'family', badge: 'LOCKED ON HEADREST RODS', fitScale: 1.0, pinned: true },
    { dockId: 'dockBusiness', sectionId: 'business', key: 'business', badge: 'WORKSTATION MODE', fitScale: 0.94 },
    { dockId: 'dockElders', sectionId: 'elders', key: 'elders', badge: 'ELDER COMFORT MODE', fitScale: 0.94 },
    { dockId: 'dockFinal', sectionId: 'models', key: 'models', badge: '', fitScale: 0.96 }
  ];

  let stops = [];
  let famPinStart = 0;
  let famPinLen = 1;

  function measureStops() {
    const sy = window.scrollY || 0;
    const sx = window.scrollX || 0;
    const vh = window.innerHeight || 800;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);

    if (famSection) {
      famPinStart = famSection.getBoundingClientRect().top + sy;
      famPinLen = Math.max(1, famSection.offsetHeight - vh);
    }

    stops = STOPS_DEF.map(function (def, idx) {
      const dockEl = document.getElementById(def.dockId);
      const secEl = document.getElementById(def.sectionId);
      if (!dockEl || !secEl) return null;

      const dRect = dockEl.getBoundingClientRect();
      const sRect = secEl.getBoundingClientRect();
      const docX = dRect.left + sx + dRect.width * 0.5;
      let docY;
      let anchor;
      let leave;

      if (def.pinned && famSticky) {
        // Natural (un-pinned) document position = section top + offset inside sticky stage
        const stRect = famSticky.getBoundingClientRect();
        docY = famPinStart + (dRect.top - stRect.top) + dRect.height * 0.5;
        anchor = famPinStart;
        leave = famPinStart + famPinLen;
      } else {
        docY = dRect.top + sy + dRect.height * 0.5;
        if (idx === 0) anchor = 0;
        else if (idx === STOPS_DEF.length - 1) anchor = Math.min(maxScroll, Math.max(0, docY - vh * 0.52));
        else anchor = Math.min(maxScroll, Math.max(0, (sRect.top + sy + sRect.height * 0.5) - vh * 0.5));
        leave = anchor;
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
      if (stops[i].anchor <= stops[i - 1].leave + 40) {
        stops[i].anchor = stops[i - 1].leave + 40;
        if (!stops[i].def.pinned) stops[i].leave = stops[i].anchor;
      }
    }
  }

  // Effective document Y of a stop at the current scroll (pinned stop stays on screen)
  function effDocY(st, sy) {
    if (st.def.pinned) {
      return st.docY + Math.max(0, Math.min(famPinLen, sy - famPinStart));
    }
    return st.docY;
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

  function syncNavAndRail(activeKey, sy) {
    navItems.forEach(function (item) {
      item.classList.toggle('is-active', item.getAttribute('data-nav') === activeKey);
    });
    railSteps.forEach(function (step) {
      step.classList.toggle('is-active', step.getAttribute('data-rail') === activeKey);
    });
    if (railLineFill) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      railLineFill.style.height = Math.max(15, Math.min(100, (sy / maxScroll) * 100)).toFixed(1) + '%';
    }
  }

  // Family stage timeline (pin progress 0 -> 1):
  // 0.00 - 0.30 : black tray locked on the headrest rods (fit clearly visible)
  // 0.30 - 0.60 : smooth dissolve to family using the same black trays
  // 0.60 - 1.00 : hold on feeding + drawing
  function familyUseOpacity(sy) {
    const p = (sy - famPinStart) / famPinLen;
    return smooth((p - 0.30) / 0.30);
  }

  function updateFamilyStage(sy) {
    const useOp = familyUseOpacity(sy);
    if (famUseLayer) famUseLayer.style.opacity = useOp.toFixed(3);
    if (famCaptionText) {
      const txt = useOp > 0.5 ? 'Happy Kids. Zero Car Mess.' : 'Fits on Any Car Seat.';
      if (famCaptionText.textContent !== txt) famCaptionText.textContent = txt;
    }
    return useOp;
  }

  function updateRig() {
    const sy = window.scrollY || 0;
    if (siteHeader) siteHeader.classList.toggle('is-scrolled', sy > 28);

    const famUseOp = updateFamilyStage(sy);

    const isDesktop = window.innerWidth > 980;
    if (!isDesktop || !rig || stops.length < 2) {
      document.body.classList.remove('rig-ready');
      if (stops.length) syncNavAndRail(stops[locate(sy).a].def.key, sy);
      return;
    }
    document.body.classList.add('rig-ready');

    const loc = locate(sy);
    const A = stops[loc.a];
    const B = stops[loc.b];
    const t = smooth(loc.u);
    const arc = loc.a === loc.b ? 0 : Math.sin(Math.PI * t);

    const ax = A.docX, ay = effDocY(A, sy);
    const bx = B.docX, by = effDocY(B, sy);
    const curDocX = ax + (bx - ax) * t;
    const curDocY = ay + (by - ay) * t - arc * 22;
    const curSize = A.size + (B.size - A.size) * t + arc * 18;

    const screenX = curDocX - (window.scrollX || 0) - curSize * 0.5;
    const screenY = curDocY - sy - curSize * 0.5;

    rig.style.width = curSize.toFixed(1) + 'px';
    rig.style.height = curSize.toFixed(1) + 'px';
    rig.style.transform = 'translate3d(' + screenX.toFixed(1) + 'px,' + screenY.toFixed(1) + 'px,0)';

    // Rig fades out while the family-use image (which already shows the fitted trays) fades in,
    // and fades back in as the product leaves the family stage toward the next car.
    let rigOpacity = 1;
    if (A.def.pinned && B.def.pinned) {
      rigOpacity = 1 - famUseOp;
    } else if (A.def.pinned) {
      rigOpacity = smooth(loc.u / 0.3);
    }
    rig.style.opacity = rigOpacity.toFixed(3);

    const curStop = t < 0.5 ? A : B;
    if (rigBadgeText && curStop.def.badge) rigBadgeText.textContent = curStop.def.badge;
    if (rigFlightBadge) rigFlightBadge.style.opacity = (curStop.def.badge && loc.a === loc.b) ? '1' : '0';

    syncNavAndRail(curStop.def.key, sy);
  }

  // 5. GSAP entrance reveals for the remaining car stages
  function initReveals() {
    if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') return;
    document.querySelectorAll('.car-scroll-stage').forEach(function (sec) {
      const info = sec.querySelector('.stage-info-col');
      const media = sec.querySelector('.car-cinema-card');
      if (info) {
        window.gsap.fromTo(info, { y: 36, opacity: 0.2 }, {
          y: 0, opacity: 1, ease: 'power2.out',
          scrollTrigger: { trigger: sec, start: 'top 80%', end: 'top 30%', scrub: 0.6 }
        });
      }
      if (media) {
        window.gsap.fromTo(media, { y: 44, scale: 0.96 }, {
          y: 0, scale: 1, ease: 'power2.out',
          scrollTrigger: { trigger: sec, start: 'top 84%', end: 'top 28%', scrub: 0.7 }
        });
      }
    });
  }

  window.addEventListener('scroll', updateRig, { passive: true });
  window.addEventListener('resize', function () { measureStops(); updateRig(); });
  window.addEventListener('load', function () {
    measureStops();
    initReveals();
    // QA helper: ?qa=0.15 jumps to that fraction of the family pin (for screenshots)
    const qa = new URLSearchParams(location.search).get('qa');
    if (qa !== null && famSection) {
      const target = qa === 'pre'
        ? famPinStart * 0.5
        : famPinStart + parseFloat(qa) * famPinLen;
      window.scrollTo(0, target);
    }
    updateRig();
  });

  measureStops();
  updateRig();
})();
