/* ============================================================
   site.js — behaviour. Lenis + ScrollTrigger + GSAP.
   Every motion path degrades to a static, readable layout.
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  /* ---------------------------------------------------------
     theme controller (light / dark obsidian + iris ripple transition)
     --------------------------------------------------------- */
  const themeToggle = $('#themeToggle');
  const themeLabel = $('#themeLabel');
  const metaTheme = $('#metaThemeColor');
  let themeAnimTimer = 0;
  let themeTransitionLock = false;

  function currentTheme() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(mode, persist) {
    const isDark = mode === 'dark';
    root.dataset.theme = mode;
    if (metaTheme) metaTheme.content = isDark ? '#141412' : '#F4F3EF';
    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }
    if (themeLabel) themeLabel.textContent = isDark ? 'Dark' : 'Light';
    if (persist) {
      try { localStorage.setItem('mt-theme', mode); } catch (_) {}
    }
    if (window.__bgField && typeof window.__bgField.setTheme === 'function') {
      window.__bgField.setTheme(mode, true);
    }
  }

  applyTheme(currentTheme(), false);

  const osDarkMQ = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  if (osDarkMQ) {
    const onOsChange = e => {
      try {
        if (localStorage.getItem('mt-theme')) return;
      } catch (_) {}
      applyTheme(e.matches ? 'dark' : 'light', false);
    };
    if (osDarkMQ.addEventListener) osDarkMQ.addEventListener('change', onOsChange);
    else if (osDarkMQ.addListener) osDarkMQ.addListener(onOsChange);
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      if (themeTransitionLock) return;
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      const rect = themeToggle.getBoundingClientRect();
      const cx = Math.round(rect.left + rect.width / 2);
      const cy = Math.round(rect.top + rect.height / 2);

      if (!RM && window.__bgField && typeof window.__bgField.spawnRipple === 'function') {
        window.__bgField.spawnRipple(cx, cy, 1.35);
      }

      if (!RM && typeof document.startViewTransition === 'function') {
        themeTransitionLock = true;
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const maxR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));
        const vt = document.startViewTransition(() => applyTheme(next, true));
        vt.ready.then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${maxR}px at ${cx}px ${cy}px)`] },
            { duration: 640, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' }
          );
        }).catch(() => {});
        vt.finished.finally(() => {
          themeTransitionLock = false;
        });
      } else {
        if (!RM) {
          root.classList.add('theme-animating');
          clearTimeout(themeAnimTimer);
          themeAnimTimer = setTimeout(() => root.classList.remove('theme-animating'), 520);
        }
        applyTheme(next, true);
      }
    });
  }

  /* ---------------------------------------------------------
     nav: menu, mobile, anchors, active section
     --------------------------------------------------------- */
  let lenis = null;
  const nav = $('#nav');
  const menuBtn = $('#menuBtn');
  const menu = $('#menu');

  function setMenu(open) {
    root.classList.toggle('menu-open', open);
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
    if (menu) menu.setAttribute('aria-hidden', String(!open));
    if (lenis) open ? lenis.stop() : lenis.start();
  }
  if (menuBtn) menuBtn.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (root.classList.contains('menu-open')) setMenu(false);
      if (root.classList.contains('lb-open')) closeLightbox();
    }
  });

  // anchors
  let pinnedLogST = null;

  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    if (!id || id.length < 2 || id[0] !== '#') return;
    const t = document.querySelector(id);
    if (!t) return;
    e.preventDefault();
    setMenu(false);
    const scrollTarget =
      (id === '#work' && pinnedWorksST) ? pinnedWorksST.start
      : (id === '#process' && pinnedProcessST) ? pinnedProcessST.start
      : (id === '#log' && pinnedLogST) ? pinnedLogST.start
      : t;
    if (lenis) { lenis.start(); lenis.scrollTo(scrollTarget, { offset: 0, duration: 1.3 }); }
    else if (typeof scrollTarget === 'number') window.scrollTo({ top: scrollTarget, behavior: RM ? 'auto' : 'smooth' });
    else scrollTarget.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' });
  }));

  // active link by section
  const navLinks = $$('.nav-links a');
  const sections = navLinks
    .map(a => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const nio = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id));
      });
    }, { rootMargin: '-40% 0px -50% 0px' });
    sections.forEach(s => nio.observe(s));
  }

  /* ---------------------------------------------------------
     contact form -> mailto handoff (no backend)
     --------------------------------------------------------- */
  const form = $('#contactForm');
  const okMsg = $('#formOk');
  const errMsg = $('#formErr');
  if (form) {
    $$('input', form).forEach(inp => inp.addEventListener('input', () => {
      inp.closest('.field')?.classList.remove('is-error');
      if (errMsg) errMsg.hidden = true;
    }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const email = String(data.get('email') || '').trim();
      const brief = String(data.get('brief') || '').trim();
      const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      const checks = [
        ['name', !!name, 'Fill in your name.'],
        ['email', emailValid, 'Enter a valid email address.'],
        ['brief', !!brief, 'Add a short brief or project idea.']
      ];
      let firstBad = null, firstMsg = '';
      checks.forEach(([k, ok, msg]) => {
        const f = form.elements[k];
        if (!f) return;
        f.closest('.field')?.classList.toggle('is-error', !ok);
        if (!ok && !firstBad) { firstBad = f; firstMsg = msg; }
      });
      if (firstBad) {
        if (errMsg) { errMsg.textContent = firstMsg; errMsg.hidden = false; }
        if (okMsg) okMsg.hidden = true;
        firstBad.focus();
        return;
      }
      if (errMsg) errMsg.hidden = true;
      const subject = `Project inquiry — ${name}`;
      const body = `Name: ${name}\nEmail: ${email}\n\n${brief}`;
      if (okMsg) okMsg.hidden = false;
      window.location.href = `mailto:marcelturangan2@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    });
  }

  // one-click email copy
  const copyMailBtn = $('#copyMail');
  if (copyMailBtn) {
    let copyTimer = 0;
    copyMailBtn.addEventListener('click', () => {
      const addr = copyMailBtn.dataset.copy || 'marcelturangan2@gmail.com';
      const done = () => {
        copyMailBtn.textContent = 'Copied ✓';
        copyMailBtn.classList.add('is-copied');
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          copyMailBtn.textContent = 'Copy address';
          copyMailBtn.classList.remove('is-copied');
        }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(done).catch(() => {
          window.prompt('Copy email address:', addr);
        });
      } else {
        window.prompt('Copy email address:', addr);
      }
    });
  }

  /* ---------------------------------------------------------
     works studio video playback + lightbox inspector
     --------------------------------------------------------- */
  const cardVideos = $$('.card-video');
  const visibleCardVideos = new Set();

  function syncCardVideos() {
    if (!cardVideos.length) return;
    const lbOpen = root.classList.contains('lb-open');
    const pausedGlobally = RM || document.hidden || lbOpen;
    cardVideos.forEach(vid => {
      if (!pausedGlobally && visibleCardVideos.has(vid)) {
        if (vid.paused) {
          const p = vid.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      } else if (!vid.paused) {
        vid.pause();
      }
    });
  }

  if (cardVideos.length) {
    if ('IntersectionObserver' in window) {
      const vio = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (en.isIntersecting) visibleCardVideos.add(en.target);
          else visibleCardVideos.delete(en.target);
        });
        syncCardVideos();
      }, { threshold: 0.08, rootMargin: '140px 80px' });
      cardVideos.forEach(vid => vio.observe(vid));
    } else {
      cardVideos.forEach(vid => visibleCardVideos.add(vid));
      syncCardVideos();
    }
    document.addEventListener('visibilitychange', syncCardVideos);
  }

  const lb = $('#lightbox');
  const lbImg = $('#lbImg');
  const lbVideo = $('#lbVideo');
  const lbMeta = $('#lbMeta');
  const lbTitle = $('#lbTitle');
  const lbDesc = $('#lbDesc');
  const lbStack = $('#lbStack');
  const lbLink = $('#lbLink');
  const lbClose = $('#lbClose');
  let lastTrigger = null;

  function openLightbox(card, triggerEl) {
    if (!lb || !card) return;
    const vid = $('video', card);
    const img = $('img', card);
    const title = $('h3', card);
    const desc = $('.card-impact', card);
    const meta = $('.card-n', card);
    const year = $('.card-y', card);
    const stack = $('.card-foot .mono', card);
    const link = $('.card-foot .link', card);

    lastTrigger = triggerEl || card;
    if (vid && lbVideo) {
      const srcEl = $('source', vid);
      const videoUrl = (srcEl && srcEl.getAttribute('src')) || vid.currentSrc || vid.getAttribute('src') || '';
      if (lbImg) {
        lbImg.hidden = true;
        lbImg.removeAttribute('src');
      }
      lbVideo.hidden = false;
      lbVideo.poster = vid.getAttribute('poster') || '';
      lbVideo.src = videoUrl;
      lbVideo.setAttribute('aria-label', vid.getAttribute('aria-label') || '');
      const resumeAt = Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
      const playLb = () => {
        if (resumeAt > 0.1 && resumeAt < (lbVideo.duration || 9)) {
          try { lbVideo.currentTime = resumeAt; } catch (_) {}
        }
        const p = lbVideo.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      };
      if (lbVideo.readyState >= 1) playLb();
      else lbVideo.addEventListener('loadedmetadata', playLb, { once: true });
    } else if (lbImg && img) {
      if (lbVideo) {
        lbVideo.pause();
        lbVideo.hidden = true;
        lbVideo.removeAttribute('src');
      }
      lbImg.hidden = false;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || '';
    }
    if (lbMeta) {
      const m = meta ? meta.textContent.replace(/\s+/g, ' ').trim() : '';
      const y = year ? year.textContent.trim() : '';
      lbMeta.textContent = y ? `${m} · ${y}` : m;
    }
    if (lbTitle) lbTitle.textContent = title ? title.textContent.trim() : '';
    if (lbDesc) lbDesc.textContent = desc ? desc.textContent.trim() : '';
    if (lbStack) lbStack.textContent = stack ? stack.textContent.trim() : '';
    if (lbLink && link) {
      const href = link.getAttribute('href') || '#work';
      lbLink.setAttribute('href', href);
      const isExt = link.getAttribute('target') === '_blank';
      if (isExt) {
        lbLink.setAttribute('target', '_blank');
        lbLink.setAttribute('rel', 'noopener');
      } else {
        lbLink.removeAttribute('target');
        lbLink.removeAttribute('rel');
      }
      lbLink.innerHTML = link.innerHTML;
    }

    root.classList.add('lb-open');
    syncCardVideos();
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    if (lenis) lenis.stop();
    if (lbClose) lbClose.focus({ preventScroll: true });
  }

  function closeLightbox() {
    if (!lb || !root.classList.contains('lb-open')) return;
    if (lbVideo) {
      lbVideo.pause();
      lbVideo.removeAttribute('src');
      lbVideo.load();
      lbVideo.hidden = true;
    }
    root.classList.remove('lb-open');
    lb.classList.remove('is-open');
    lb.setAttribute('aria-hidden', 'true');
    syncCardVideos();
    if (lenis) lenis.start();
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus({ preventScroll: true });
    }
    lastTrigger = null;
  }

  if (lb) {
    $$('[data-lb-close]', lb).forEach(el => el.addEventListener('click', closeLightbox));
    if (lbLink) {
      lbLink.addEventListener('click', () => {
        if (!lbLink.getAttribute('target')) closeLightbox();
      });
    }
    $$('.card .card-media').forEach(media => {
      const card = media.closest('.card');
      media.addEventListener('click', () => openLightbox(card, media));
      media.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openLightbox(card, media);
        }
      });
    });
  }

  /* ---------------------------------------------------------
     works track helpers (works natively on mobile + pinned on desktop)
     --------------------------------------------------------- */
  const track = $('#track');
  const trackWrap = track ? track.parentElement : null;
  const rail = $('#trackRail');
  const cards = track ? $$('.card', track) : [];
  const navBtns = $$('.track-btn');
  let pinnedWorksST = null;
  let lastRailW = -1;
  let lastActiveIdx = -1;
  let lastDisStart = null;
  let lastDisEnd = null;

  function setRailProgress(progress, visibleRatio) {
    if (!rail) return;
    const w = Math.max(0.12, Math.min(1, visibleRatio || (1 / Math.max(1, cards.length))));
    const clamped = Math.max(0, Math.min(1, progress));
    if (Math.abs(w - lastRailW) > 0.001) {
      lastRailW = w;
      rail.style.width = (w * 100) + '%';
    }
    rail.style.transform = `translate3d(${clamped * (100 / w - 100)}%, 0, 0)`;
  }

  function highlightActiveCard(progress) {
    if (!cards.length) return;
    const idx = Math.min(cards.length - 1, Math.max(0, Math.round(progress * (cards.length - 1))));
    if (idx !== lastActiveIdx) {
      if (lastActiveIdx >= 0 && cards[lastActiveIdx]) cards[lastActiveIdx].classList.remove('is-active');
      cards[idx].classList.add('is-active');
      lastActiveIdx = idx;
    }
    const disStart = progress <= 0.02;
    const disEnd = progress >= 0.98;
    if (disStart !== lastDisStart || disEnd !== lastDisEnd) {
      lastDisStart = disStart;
      lastDisEnd = disEnd;
      navBtns.forEach(btn => {
        const dir = Number(btn.dataset.trackDir);
        btn.disabled = (dir < 0 && disStart) || (dir > 0 && disEnd);
      });
    }
  }

  if (track) {
    const isWorksPinned = () => !!pinnedWorksST;

    const syncNativeRail = () => {
      if (isWorksPinned()) return;
      const max = track.scrollWidth - track.clientWidth;
      const p = max > 0 ? track.scrollLeft / max : 0;
      const w = max > 0 ? track.clientWidth / track.scrollWidth : 1;
      setRailProgress(p, w);
      highlightActiveCard(p);
    };

    function stepTrack(dir) {
      if (isWorksPinned()) {
        const span = pinnedWorksST.end - pinnedWorksST.start;
        const step = span / Math.max(1, cards.length - 1);
        const scrollPos = lenis ? lenis.scroll : window.scrollY;
        const curY = Math.max(pinnedWorksST.start, Math.min(pinnedWorksST.end, scrollPos));
        const target = Math.max(pinnedWorksST.start, Math.min(pinnedWorksST.end, curY + dir * step));
        if (lenis) lenis.scrollTo(target, { duration: 0.7 });
        else window.scrollTo({ top: target, behavior: RM ? 'auto' : 'smooth' });
      } else {
        const card = cards[0];
        const step = card ? card.getBoundingClientRect().width + 20 : 320;
        track.scrollBy({ left: dir * step, behavior: RM ? 'auto' : 'smooth' });
      }
    }

    navBtns.forEach(btn => btn.addEventListener('click', () => stepTrack(Number(btn.dataset.trackDir) || 1)));
    track.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { stepTrack(1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { stepTrack(-1); e.preventDefault(); }
    });

    let railResizeT = 0;
    let recentTrackPtr = 0;
    track.addEventListener('pointerdown', () => { recentTrackPtr = performance.now(); }, { passive: true });
    track.addEventListener('focusin', e => {
      if (!isWorksPinned() || performance.now() - recentTrackPtr < 500) return;
      const card = e.target.closest('.card');
      if (!card) return;
      const idx = cards.indexOf(card);
      if (idx < 0) return;
      const r = card.getBoundingClientRect();
      if (r.left >= 0 && r.right <= window.innerWidth) return;
      const span = pinnedWorksST.end - pinnedWorksST.start;
      const target = pinnedWorksST.start + (idx / Math.max(1, cards.length - 1)) * span;
      if (lenis) lenis.scrollTo(target, { duration: 0.45 });
      else window.scrollTo({ top: target, behavior: RM ? 'auto' : 'smooth' });
    });
    if (trackWrap) {
      trackWrap.addEventListener('scroll', () => {
        if (isWorksPinned() && trackWrap.scrollLeft !== 0) trackWrap.scrollLeft = 0;
      }, { passive: true });
    }
    track.addEventListener('scroll', syncNativeRail, { passive: true });
    addEventListener('resize', () => {
      clearTimeout(railResizeT);
      railResizeT = setTimeout(syncNativeRail, 120);
    }, { passive: true });
    syncNativeRail();
  }

  /* ---------------------------------------------------------
     process interactive sync (works on mobile + desktop clicks)
     --------------------------------------------------------- */
  const steps = $$('#steps .step');
  const figs = $$('#processMedia figure');
  const procPills = $$('.proc-pill');
  const bar = $('#progressBar');
  const processMedia = $('#processMedia');
  let pinnedProcessST = null;
  let suppressMediaSyncUntil = 0;
  let currentActiveStep = -1;

  function scrollProcessMediaTo(idx) {
    if (!processMedia || !figs[idx] || pinnedProcessST) return;
    suppressMediaSyncUntil = performance.now() + 550;
    const left = figs[idx].offsetLeft - (processMedia.clientWidth - figs[idx].clientWidth) / 2;
    processMedia.scrollTo({ left: Math.max(0, left), behavior: RM ? 'auto' : 'smooth' });
  }

  function setActiveStep(idx, opts) {
    const safeIdx = Math.max(0, Math.min(steps.length - 1, idx));
    if (safeIdx !== currentActiveStep) {
      currentActiveStep = safeIdx;
      steps.forEach((st, i) => st.classList.toggle('is-on', i === safeIdx));
      figs.forEach((f, i) => f.classList.toggle('is-on', i === safeIdx));
      procPills.forEach((p, i) => {
        const on = i === safeIdx;
        p.classList.toggle('is-on', on);
        p.setAttribute('aria-selected', String(on));
      });
    }
    if (bar && !pinnedProcessST) {
      bar.style.transform = `scaleX(${(safeIdx + 1) / steps.length})`;
    }
    if (opts && opts.syncScroll) scrollProcessMediaTo(safeIdx);
  }

  function goToProcessStep(idx) {
    if (pinnedProcessST) {
      const span = pinnedProcessST.end - pinnedProcessST.start;
      const target = pinnedProcessST.start + ((idx + 0.15) / steps.length) * span;
      if (lenis) lenis.scrollTo(target, { duration: 0.8 });
      else window.scrollTo({ top: target, behavior: RM ? 'auto' : 'smooth' });
    } else {
      setActiveStep(idx, { syncScroll: true });
    }
  }

  if (steps.length && figs.length) {
    steps.forEach((st, i) => {
      st.addEventListener('click', () => goToProcessStep(i));
    });

    procPills.forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.procStep) || 0;
        goToProcessStep(idx);
      });
    });

    // fallback when unpinned: sync horizontal swipe in #processMedia back to active .step
    if (processMedia) {
      let pmTimer = 0;
      processMedia.addEventListener('scroll', () => {
        if (pinnedProcessST) return;
        if (performance.now() < suppressMediaSyncUntil) return;
        clearTimeout(pmTimer);
        pmTimer = setTimeout(() => {
          if (performance.now() < suppressMediaSyncUntil) return;
          const center = processMedia.scrollLeft + processMedia.clientWidth / 2;
          let best = 0, minDist = Infinity;
          figs.forEach((f, i) => {
            const fc = f.offsetLeft + f.clientWidth / 2;
            const d = Math.abs(fc - center);
            if (d < minDist) { minDist = d; best = i; }
          });
          setActiveStep(best, { syncScroll: false });
        }, 60);
      }, { passive: true });
    }

    // fallback when unpinned: highlight step reading in viewport
    if ('IntersectionObserver' in window) {
      const stepIO = new IntersectionObserver(entries => {
        if (pinnedProcessST) return;
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          const idx = steps.indexOf(en.target);
          if (idx >= 0) setActiveStep(idx, { syncScroll: true });
        });
      }, { rootMargin: '-38% 0px -46% 0px', threshold: 0.1 });
      steps.forEach(s => stepIO.observe(s));
    }
  }

  if (RM) return;

  /* ---------------------------------------------------------
     custom cursor + magnetic (desktop fine pointers)
     --------------------------------------------------------- */
  if (FINE && typeof window.gsap !== 'undefined') {
    const c = $('#cursor');
    const label = $('#cursorLabel');
    if (c) {
      root.classList.add('has-cursor');
      const qx = gsap.quickTo(c, 'x', { duration: 0.4, ease: 'power3.out' });
      const qy = gsap.quickTo(c, 'y', { duration: 0.4, ease: 'power3.out' });
      addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') {
          c.classList.remove('is-on', 'is-hover', 'is-media', 'is-pointer');
          return;
        }
        c.classList.add('is-on');
        qx(e.clientX); qy(e.clientY);
      }, { passive: true });
      addEventListener('pointerdown', e => {
        if (e.pointerType === 'touch') c.classList.remove('is-on', 'is-hover', 'is-media', 'is-pointer');
      }, { passive: true });

      const sel = 'a,button,input,[data-cursor]';
      document.addEventListener('pointerover', e => {
        if (e.pointerType === 'touch') return;
        const el = e.target.closest(sel);
        if (!el) return;
        const hasLabel = !!(el.dataset.cursor && el.dataset.cursor.trim());
        const media = el.matches('[data-cursor]:not(a):not(button):not(input)');
        if (label) label.textContent = el.dataset.cursor || '';
        c.classList.toggle('is-media', media && hasLabel);
        c.classList.toggle('is-hover', !media && hasLabel);
        c.classList.toggle('is-pointer', !hasLabel);
      });
      document.addEventListener('pointerout', e => {
        const el = e.target.closest(sel);
        if (!el) return;
        const to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(sel);
        if (to === el) return;
        c.classList.remove('is-hover', 'is-media', 'is-pointer');
      });
    }
    $$('[data-magnetic]').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        gsap.to(el, {
          x: (e.clientX - r.left - r.width / 2) * 0.24,
          y: (e.clientY - r.top - r.height / 2) * 0.3,
          duration: 0.6, ease: 'power3.out'
        });
      });
      el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1,.45)' }));
    });
  }

  const preloader = $('#preloader');
  const preloaderBar = $('#preloaderBar');
  const preloaderPct = $('#preloaderPct');
  const preloaderStatus = $('#preloaderStatus');

  if (!hasGsap) {
    if (preloader) {
      preloader.classList.add('is-leaving');
      setTimeout(() => {
        root.classList.remove('is-loading');
        preloader.hidden = true;
      }, 520);
    } else {
      root.classList.remove('is-loading');
    }
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ force3D: true });
  root.classList.add('pin');

  /* ---------------------------------------------------------
     Lenis smooth scroll
     --------------------------------------------------------- */
  if (window.Lenis) {
    lenis = new Lenis({ lerp: 0.10, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------------------------------------------------------
     nav hide/show
     --------------------------------------------------------- */
  let lastY = 0;
  let isNavScrolled = false;
  let isNavHidden = false;
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: s => {
      const y = s.scroll();
      if (nav) {
        const sc = y > 40;
        if (sc !== isNavScrolled) {
          isNavScrolled = sc;
          nav.classList.toggle('is-scrolled', sc);
        }
        if (!root.classList.contains('menu-open')) {
          if (y > lastY + 4 && y > 300 && !isNavHidden) {
            isNavHidden = true;
            nav.classList.add('nav-hide');
          } else if (y < lastY - 4 && isNavHidden) {
            isNavHidden = false;
            nav.classList.remove('nav-hide');
          }
        }
      }
      lastY = y;
    }
  });

  /* ---------------------------------------------------------
     intro choreography + editorial boot preloader handoff
     --------------------------------------------------------- */
  gsap.set('.hl-inner', { yPercent: 112 });
  gsap.set('.hero-sub, .hero-cta, .chip, .kicker, .hero-media, .hero-foot, .hero-rail', { autoAlpha: 0, y: 18 });
  gsap.set('.hero-br b', { scale: 1.35, autoAlpha: 0 });
  gsap.set('.nav', { autoAlpha: 0 });

  const hasBootLoader = !!(preloader && root.classList.contains('is-loading') && !RM);

  const introTL = gsap.timeline({
    paused: hasBootLoader,
    delay: hasBootLoader ? 0 : 0.08,
    defaults: { ease: 'expo.out' },
    onComplete: () => gsap.set('.hl-inner', { clearProps: 'willChange' })
  })
    .to('.nav', { autoAlpha: 1, duration: 0.7, ease: 'power2.out' }, 0)
    .to('.kicker', { autoAlpha: 1, y: 0, duration: 0.7 }, 0.12)
    .to('.hl-inner', { yPercent: 0, duration: 1.05, stagger: 0.09 }, 0.06)
    .to('.hero-sub, .hero-cta', { autoAlpha: 1, y: 0, duration: 0.85, stagger: 0.08 }, 0.42)
    .to('.hero-media', { autoAlpha: 1, y: 0, duration: 1.0 }, 0.48)
    .to('.hero-br b', { scale: 1, autoAlpha: 1, duration: 0.8, stagger: 0.04 }, 0.62)
    .to('.hero-rail', { autoAlpha: 1, y: 0, duration: 0.9 }, 0.56)
    .to('.chip', { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06 }, 0.62)
    .to('.hero-foot', { autoAlpha: 1, y: 0, duration: 0.8 }, 0.68);

  if (hasBootLoader) {
    if (lenis) lenis.stop();
    const prog = { v: 0 };
    let released = false;
    const renderProgress = () => {
      const n = Math.min(100, Math.round(prog.v));
      if (preloaderPct) preloaderPct.textContent = String(n).padStart(3, '0');
      if (preloaderBar) preloaderBar.style.transform = `scaleX(${Math.max(0.02, prog.v / 100)})`;
      if (preloaderStatus) {
        preloaderStatus.textContent = n < 45 ? 'MESH SYNC' : (n < 92 ? 'ASSETS READY' : 'ONLINE');
      }
    };

    const finishPreloader = () => {
      if (released) return;
      released = true;
      gsap.to(prog, {
        v: 100,
        duration: 0.24,
        ease: 'power2.out',
        onUpdate: renderProgress,
        onComplete: () => {
          const exitTL = gsap.timeline({
            onComplete: () => {
              root.classList.remove('is-loading');
              preloader.hidden = true;
              if (lenis) lenis.start();
              ScrollTrigger.refresh();
            }
          });
          exitTL
            .to('.preloader-inner', { y: -18, autoAlpha: 0, duration: 0.26, ease: 'power2.in' }, 0)
            .to(preloader, { yPercent: -100, duration: 0.68, ease: 'expo.inOut' }, 0.14)
            .add(() => introTL.play(0), 0.34);
        }
      });
    };

    // Smooth initial ramp to ~82% while page/fonts settle
    gsap.to(prog, {
      v: 84,
      duration: 0.72,
      ease: 'power2.out',
      onUpdate: renderProgress
    });

    const minDisplay = new Promise(r => setTimeout(r, 760));
    const fontsReady = (document.fonts && document.fonts.ready)
      ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))])
      : Promise.resolve();
    const docLoaded = document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise(r => addEventListener('load', r, { once: true }));

    Promise.all([minDisplay, fontsReady, Promise.race([docLoaded, new Promise(r => setTimeout(r, 1400))])])
      .then(finishPreloader);
    setTimeout(finishPreloader, 2400);
  } else {
    root.classList.remove('is-loading');
    if (preloader) preloader.hidden = true;
  }

  /* ---------------------------------------------------------
     hero: Corvo-style shrinking window (pinned clip-path inset)
     --------------------------------------------------------- */
  const hero = $('.hero');
  const heroStage = $('#heroStage');
  const heroMediaEl = $('#heroMedia');
  const heroMediaImg = $('.hero-media img');
  const hudPlate = $('.hud-plate');

  if (hero && heroStage) {
    const heroMM = gsap.matchMedia();
    heroMM.add('(min-width: 901px)', () => {
      const heroTL = gsap.timeline({
        scrollTrigger: {
          trigger: hero, start: 'top top', end: '+=110%',
          pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true
        }
      });
      heroTL
        .to(heroStage, { clipPath: 'inset(12% 10% 14% 10% round 16px)', duration: 1, ease: 'none' }, 0)
        .to('.hero-copy', { yPercent: -42, autoAlpha: 0, duration: 0.58, ease: 'none' }, 0)
        .to('.hero-rail', { yPercent: 24, autoAlpha: 0, duration: 0.5, ease: 'none' }, 0)
        .to('.hero-foot', { yPercent: 28, autoAlpha: 0, duration: 0.45, ease: 'none' }, 0)
        .to(heroMediaEl, {
          x: () => {
            if (!heroMediaEl || !heroStage) return 0;
            const st = heroStage.getBoundingClientRect();
            const mr = heroMediaEl.getBoundingClientRect();
            const curX = Number(gsap.getProperty(heroMediaEl, 'x')) || 0;
            return (st.left + st.width / 2) - (mr.left - curX + mr.width / 2);
          },
          yPercent: 6, scale: 1.02, duration: 1, ease: 'none'
        }, 0)
        .to('.hero-media img', { scale: 1.08, duration: 1, ease: 'none' }, 0)
        .to('#heroHud', { opacity: 0.28, duration: 1, ease: 'none' }, 0)
        .to('.card-labels', { autoAlpha: 1, duration: 0.4, ease: 'none' }, 0.58);
    });
    heroMM.add('(max-width: 900px)', () => {
      const heroTL = gsap.timeline({
        scrollTrigger: {
          trigger: hero, start: 'top top', end: '+=95%',
          pin: true, scrub: true, anticipatePin: 1
        }
      });
      heroTL
        .to(heroStage, { clipPath: 'inset(11% 7% 13% 7% round 16px)', duration: 1, ease: 'none' }, 0)
        .to('.hero-copy', { yPercent: -35, autoAlpha: 0, duration: 0.55, ease: 'none' }, 0)
        .to('.hero-foot', { yPercent: 28, autoAlpha: 0, duration: 0.45, ease: 'none' }, 0)
        .to('.hero-media', { yPercent: -36, scale: 1.04, duration: 1, ease: 'none' }, 0)
        .to('.hero-media img', { scale: 1.08, duration: 1, ease: 'none' }, 0)
        .to('#heroHud', { opacity: 0.28, duration: 1, ease: 'none' }, 0)
        .to('.card-labels', { autoAlpha: 1, duration: 0.4, ease: 'none' }, 0.58);
    });
  }

  // subtle pointer parallax on portrait & HUD dial (desktop fine pointer)
  if (FINE && hero && heroMediaImg) {
    const qmx = gsap.quickTo(heroMediaImg, 'x', { duration: 1.4, ease: 'power3.out' });
    const qmy = gsap.quickTo(heroMediaImg, 'y', { duration: 1.4, ease: 'power3.out' });
    const qpx = hudPlate ? gsap.quickTo(hudPlate, 'x', { duration: 1.8, ease: 'power3.out' }) : null;
    const qpy = hudPlate ? gsap.quickTo(hudPlate, 'y', { duration: 1.8, ease: 'power3.out' }) : null;
    let heroW = window.innerWidth || 1280;
    let heroH = window.innerHeight || 800;
    let heroTop = 0;
    const syncHeroBox = () => {
      heroW = hero.clientWidth || window.innerWidth || 1280;
      heroH = hero.clientHeight || window.innerHeight || 800;
    };
    hero.addEventListener('pointerenter', () => {
      syncHeroBox();
      heroTop = hero.getBoundingClientRect().top;
    }, { passive: true });
    ScrollTrigger.addEventListener('refresh', syncHeroBox);
    hero.addEventListener('pointermove', e => {
      const nx = e.clientX / heroW - 0.5;
      const ny = (e.clientY - heroTop) / heroH - 0.5;
      qmx(nx * -12);
      qmy(ny * -8);
      if (qpx) qpx(nx * 18);
      if (qpy) qpy(ny * 12);
    }, { passive: true });
  }

  /* ---------------------------------------------------------
     metrics count-up
     --------------------------------------------------------- */
  $$('.num').forEach(el => {
    const to = +el.dataset.to;
    const suffix = el.dataset.suffix || '';
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => gsap.to(o, {
        v: to, duration: 1.05, ease: 'power3.out',
        onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-GB') + (Math.round(o.v) === to ? suffix : ''); },
        onComplete: () => { el.textContent = to.toLocaleString('en-GB') + suffix; }
      })
    });
  });

  /* ---------------------------------------------------------
     approach: word-by-word scrub fill + image scroll parallax
     --------------------------------------------------------- */
  const ft = $('#fillText');
  if (ft) {
    const words = ft.textContent.trim().split(/\s+/);
    ft.innerHTML = words.map(w => `<span class="w">${w}</span>`).join(' ');
    gsap.timeline({ scrollTrigger: { trigger: ft, start: 'top 84%', end: 'bottom 64%', scrub: 0.35 } })
      .to($$('.w', ft), { opacity: 1, stagger: 0.1, ease: 'none' });
  }

  const approachImg = $('.approach-img img');
  if (approachImg) {
    gsap.fromTo(approachImg, { yPercent: -6 }, {
      yPercent: 6, ease: 'none',
      scrollTrigger: { trigger: '.approach-img', start: 'top bottom', end: 'bottom top', scrub: true }
    });
  }

  /* ---------------------------------------------------------
     works: pinned horizontal scroll gallery (desktop + mobile)
     --------------------------------------------------------- */
  if (track) {
    const revealWorksAll = () => {
      $$('#work .lv-obs, #work .lv-h, #work .lv-r').forEach(el => {
        el.classList.add('lv-in');
        el.classList.remove('lv-obs');
      });
    };
    const mountWorksPin = (scrollScale = 1) => {
      let cachedDist = 0;
      let cachedRatio = 1;
      const measureDist = () => {
        if (trackWrap) trackWrap.scrollLeft = 0;
        if (track.scrollLeft) track.scrollLeft = 0;
        const cw = document.documentElement.clientWidth;
        cachedDist = Math.max(0, track.scrollWidth - cw);
        cachedRatio = cachedDist > 0 ? cw / (cachedDist + cw) : 1;
        return cachedDist;
      };
      measureDist();
      const tween = gsap.to(track, {
        x: () => -measureDist(),
        ease: 'none',
        scrollTrigger: {
          trigger: '.works',
          start: 'top top',
          end: () => '+=' + Math.max(1, Math.round(measureDist() * scrollScale)),
          pin: true,
          scrub: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onRefresh: () => measureDist(),
          onEnter: revealWorksAll,
          onEnterBack: revealWorksAll,
          onUpdate: self => {
            setRailProgress(self.progress, cachedRatio);
            highlightActiveCard(self.progress);
          }
        }
      });
      const worksRevealST = ScrollTrigger.create({
        trigger: '.works',
        start: 'top 90%',
        once: true,
        onEnter: revealWorksAll
      });
      pinnedWorksST = tween.scrollTrigger;
      return () => {
        pinnedWorksST = null;
        worksRevealST.kill();
        gsap.set(track, { clearProps: 'transform' });
      };
    };
    const worksMM = gsap.matchMedia();
    worksMM.add('(min-width: 769px)', () => mountWorksPin(1));
    worksMM.add('(max-width: 768px)', () => mountWorksPin(0.85));

    gsap.fromTo('.card', { y: 24 }, {
      y: 0, duration: 0.9, stagger: 0.08, ease: 'expo.out',
      scrollTrigger: { trigger: '.works', start: 'top 78%', once: true }
    });
  }

  /* ---------------------------------------------------------
     process: pinned four-step story (desktop + mobile)
     --------------------------------------------------------- */
  if (steps.length && figs.length) {
    const revealProcessAll = () => {
      $$('#process .lv-obs, #process .lv-h, #process .lv-r').forEach(el => {
        el.classList.add('lv-in');
        el.classList.remove('lv-obs');
      });
    };
    const mountProcessPin = endOffset => {
      const st = ScrollTrigger.create({
        trigger: '.process', start: 'top top', end: endOffset,
        pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true,
        onEnter: revealProcessAll,
        onEnterBack: revealProcessAll,
        onUpdate: s => {
          const idx = Math.min(steps.length - 1, Math.floor(s.progress * steps.length));
          setActiveStep(idx);
          if (bar) bar.style.transform = `scaleX(${Math.max(0.05, s.progress)})`;
        }
      });
      const revealST = ScrollTrigger.create({
        trigger: '.process',
        start: 'top 90%',
        once: true,
        onEnter: revealProcessAll
      });
      pinnedProcessST = st;
      return () => {
        pinnedProcessST = null;
        st.kill();
        revealST.kill();
      };
    };
    const processMM = gsap.matchMedia();
    processMM.add('(min-width: 901px)', () => mountProcessPin('+=185%'));
    processMM.add('(max-width: 900px)', () => mountProcessPin('+=155%'));
  }

  /* ---------------------------------------------------------
     log: desktop pinned card deck (>=901px); mobile sticky stack
     --------------------------------------------------------- */
  const logSec = $('#log');
  const logStack = $('#logStack');
  const logCards = $$('#logStack .log-card');
  if (logSec && logStack && logCards.length > 1) {
    const n = logCards.length;
    const dims = logCards.map((c, i) => {
      if (i === n - 1) return null;
      let dim = $('.log-dim', c);
      if (!dim) {
        dim = document.createElement('span');
        dim.className = 'log-dim';
        dim.setAttribute('aria-hidden', 'true');
        c.appendChild(dim);
      }
      return dim;
    });

    const revealLogAll = () => {
      $$('#log .lv-obs, #log .lv-h, #log .lv-r').forEach(el => {
        el.classList.add('lv-in');
        el.classList.remove('lv-obs');
      });
    };

    const logMM = gsap.matchMedia();

    logMM.add('(min-width: 901px)', () => {
      let stackStep = 42;
      let enterY = 640;

      const measureDeck = () => {
        logCards.forEach(c => { c.style.height = ''; });

        let contentMax = 0;
        let headerSpan = 38;
        logCards.forEach(c => {
          contentMax = Math.max(contentMax, c.offsetHeight);
          const tEl = $('.log-card-top', c);
          if (tEl) {
            headerSpan = Math.max(headerSpan, Math.ceil(tEl.offsetTop + tEl.offsetHeight + 1));
          }
        });

        const stackH = Math.max(320, logStack.clientHeight);
        const stepBudget = Math.floor((stackH - contentMax - 6) / (n - 1));
        stackStep = Math.max(32, Math.min(headerSpan + 2, stepBudget));

        const preferredCardH = Math.round(Math.min(395, window.innerHeight * 0.43));
        const maxFitH = Math.max(contentMax, stackH - (n - 1) * stackStep - 6);
        const uniformH = Math.min(maxFitH, Math.max(contentMax, preferredCardH));
        logCards.forEach(c => { c.style.height = uniformH + 'px'; });

        enterY = stackH + 48;
        logStack.style.setProperty('--stack-step', stackStep + 'px');
      };

      measureDeck();
      gsap.set(logCards[0], { y: 0, scale: 1 });
      if (dims[0]) gsap.set(dims[0], { opacity: 0 });
      for (let i = 1; i < n; i++) {
        gsap.set(logCards[i], { y: enterY, scale: 1 });
        if (dims[i]) gsap.set(dims[i], { opacity: 0 });
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: logSec,
          start: 'top top',
          end: '+=' + Math.round((n - 1) * 46) + '%',
          pin: true,
          scrub: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onEnter: revealLogAll,
          onEnterBack: revealLogAll,
          onRefreshInit: measureDeck
        }
      });
      pinnedLogST = tl.scrollTrigger;

      // Short dwell at entry so header + L-01 settle cleanly before L-02 rises
      tl.to({}, { duration: 0.14 });

      for (let k = 1; k < n; k++) {
        const label = 'card_' + k;
        tl.add(label);
        tl.fromTo(
          logCards[k],
          { y: () => enterY },
          { y: () => k * stackStep, duration: 1, ease: 'power1.out' },
          label
        );
        for (let j = 0; j < k; j++) {
          const depth = k - j;
          tl.to(logCards[j], {
            scale: Math.max(0.92, 1 - depth * 0.015),
            duration: 1,
            ease: 'power1.out'
          }, label);
          if (dims[j]) {
            tl.to(dims[j], {
              opacity: Math.min(0.24, depth * 0.05),
              duration: 1,
              ease: 'power1.out'
            }, label);
          }
        }
      }

      // Brief hold at end so L-06 reads comfortably before releasing to #services
      tl.to({}, { duration: 0.28 });

      const revealST = ScrollTrigger.create({
        trigger: logSec,
        start: 'top 90%',
        once: true,
        onEnter: revealLogAll
      });

      return () => {
        pinnedLogST = null;
        revealST.kill();
        logStack.style.removeProperty('--stack-step');
        logCards.forEach(c => { c.style.height = ''; });
        gsap.set(logCards, { clearProps: 'transform,y,scale' });
        dims.forEach(d => { if (d) gsap.set(d, { clearProps: 'opacity' }); });
      };
    });

    logMM.add('(max-width: 900px)', () => {
      logCards.forEach((c, i) => {
        if (i === n - 1) return;
        const dim = dims[i];
        const st = {
          trigger: logCards[i + 1],
          start: 'top 92%',
          end: 'top 24%',
          scrub: true,
          invalidateOnRefresh: true
        };
        gsap.fromTo(c, { scale: 1 }, { scale: 0.93, ease: 'none', scrollTrigger: st });
        if (dim) gsap.fromTo(dim, { opacity: 0 }, { opacity: 0.18, ease: 'none', scrollTrigger: st });
      });
    });
  }

  /* ---------------------------------------------------------
     contact title reveal (sole owner of .contact-title motion)
     --------------------------------------------------------- */
  gsap.from('.contact-title', {
    yPercent: 14, autoAlpha: 0, duration: 1.1, ease: 'expo.out',
    scrollTrigger: { trigger: '.contact', start: 'top 84%', once: true }
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
  addEventListener('load', () => ScrollTrigger.refresh());
})();
