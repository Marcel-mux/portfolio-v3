/* ============================================================
   living.js — ambient scoreboard / blueprint layer (light edition)
   Additive only. Loops pause off-screen and on hidden tabs, while
   staying live during scroll. Canvas is half-res at ~30fps.
   ============================================================ */
(function () {
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var root = document.documentElement;

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  root.classList.add('lv-on');
  document.addEventListener('visibilitychange', function () {
    root.classList.toggle('lv-hidden', document.hidden);
  });

  /* ---------- reveal helpers ---------- */
  function reveal(target, d) {
    target.style.setProperty('--lv-d', d + 'ms');
    target.classList.add('lv-in');
    target.classList.remove('lv-obs');
  }

  /* ---------- fast-scroll catchup (auto-unhooks once all reveals complete) ---------- */
  var rio = null;
  var scrollTimer = 0;
  function sweepMissedReveals() {
    var pending = $$('.lv-obs:not(.lv-in)');
    if (!pending.length) {
      window.removeEventListener('scroll', onScrollSweep);
      return;
    }
    var h = window.innerHeight || 800;
    for (var i = 0; i < pending.length; i++) {
      var e = pending[i];
      if (e.getBoundingClientRect().top < h * 0.96) {
        if (rio) rio.unobserve(e);
        reveal(e, Math.min(i, 4) * 45);
      }
    }
  }
  function onScrollSweep() {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(sweepMissedReveals, 180);
  }
  window.addEventListener('scroll', onScrollSweep, { passive: true });

  /* ---------- kinetic bands ---------- */
  function band(words, rev) {
    var one = words.map(function (w, i) {
      return '<span' + (i % 2 ? ' class="on"' : '') + '>' + w + '</span>';
    }).join('');
    var b = el('div', 'lv-band lv-a' + (rev ? ' lv-band--rev' : ''), '<div class="lv-band__t">' + one + one + one + '</div>');
    b.setAttribute('aria-hidden', 'true');
    return b;
  }

  var metricsSec = $('.metrics');
  if (metricsSec) {
    var mb = band(['AI SYSTEMS', 'Full-stack PWA', 'LINUX OPS', 'Tailscale Mesh', 'PRODUCTION']);
    metricsSec.parentNode.insertBefore(mb, metricsSec.nextSibling);
  }
  var contactSec = $('.contact');
  if (contactSec) {
    var cb = band(['END-TO-END', 'Solo ownership', 'SELF-HOSTED', 'Oracle ARM64', 'OPEN SOURCE'], true);
    contactSec.parentNode.insertBefore(cb, contactSec);
  }

  /* ---------- gate loops by section visibility ---------- */
  var secs = $$('main > section, main > .lv-band, body > footer');
  var offIO = null;
  if ('IntersectionObserver' in window) {
    offIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('lv-off', !e.isIntersecting); });
    }, { rootMargin: '80px 0px' });
    secs.forEach(function (s) { offIO.observe(s); });
  }

  var gatePins = function () {
    if (offIO) $$('.pin-spacer').forEach(function (s) {
      if (!s.__lvGate) { s.__lvGate = 1; offIO.observe(s); }
    });
  };
  window.addEventListener('load', function () { setTimeout(gatePins, 300); setTimeout(gatePins, 1600); });

  function watch(host, on, off, margin) {
    if (!('IntersectionObserver' in window)) { on(); return; }
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { (e.isIntersecting ? on : off)(); });
    }, { rootMargin: margin || '60px 0px' }).observe(host);
  }

  /* ---------- reveal assignments (only section edge border draws; content stays legible) ---------- */
  function edge(sec) {
    sec.classList.add('lv-sec');
    var l = el('div', 'lv-line lv-a lv-obs');
    l.setAttribute('data-lv-keep', '');
    l.setAttribute('aria-hidden', 'true');
    sec.insertBefore(l, sec.firstChild);
    if (rio) rio.observe(l);
  }
  if ('IntersectionObserver' in window) {
    rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        rio.unobserve(e.target);
        reveal(e.target, 0);
      });
    }, { threshold: 0.02, rootMargin: '0px 0px -2% 0px' });
  }
  ['.metrics', '.approach', '.works', '.process', '.log', '.services', '.contact'].forEach(function (s) {
    var x = $(s); if (x) edge(x);
  });

  /* ---------- A. hero & contact live WITA clock (genuine Asia/Makassar time) ---------- */
  var hero = $('.hero');
  if (hero) {
    var clockHmEl = $('[data-h="clock-hm"]');
    var clock2El = $('[data-h="clock2"]');

    var fmtWita = null;
    try {
      fmtWita = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      });
    } catch (e) { }
    function witaStr() {
      return fmtWita ? fmtWita.format(new Date()) : new Date().toTimeString().slice(0, 8);
    }

    var hmTextNode = null;
    if (clockHmEl) {
      hmTextNode = document.createTextNode(witaStr().slice(0, 5));
      clockHmEl.textContent = '';
      clockHmEl.appendChild(hmTextNode);
      var tzEl = document.createElement('span');
      tzEl.textContent = 'UTC+8';
      clockHmEl.appendChild(tzEl);
    }

    var hudTimer = 0, lastClockMin = '';
    function tickHud() {
      var hm = witaStr().slice(0, 5);
      if (hm !== lastClockMin) {
        lastClockMin = hm;
        if (hmTextNode) hmTextNode.nodeValue = hm;
        if (clock2El) clock2El.textContent = hm;
      }
    }
    tickHud();
    watch(hero,
      function () {
        if (!hudTimer) {
          tickHud();
          hudTimer = setInterval(tickHud, 5000);
        }
      },
      function () {
        clearInterval(hudTimer);
        hudTimer = 0;
      }, '0px');
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        clearInterval(hudTimer);
        hudTimer = 0;
      } else if (!hudTimer && !hero.classList.contains('lv-off')) {
        tickHud();
        hudTimer = setInterval(tickHud, 5000);
      }
    });
  }

  /* ---------- C. process: rotating calibration ring ---------- */
  var ps = $('#processStage');
  var pm = $('#processMedia');
  var pHost = ps || pm;
  if (pHost) {
    var tk = '';
    for (var q = 0; q < 60; q++) {
      var aa = q * 6 * Math.PI / 180;
      var lg = q % 5 === 0;
      tk += '<line x1="' + (200 + Math.sin(aa) * (lg ? 186 : 192)).toFixed(1) + '" y1="' + (200 - Math.cos(aa) * (lg ? 186 : 192)).toFixed(1) + '" x2="' + (200 + Math.sin(aa) * 198).toFixed(1) + '" y2="' + (200 - Math.cos(aa) * 198).toFixed(1) + '" stroke="currentColor" stroke-opacity="' + (lg ? .42 : .18) + '"/>';
    }
    var ring = el('div', 'lv-ring lv-a',
      '<svg viewBox="0 0 400 400">' +
      '<g class="r1">' + tk + '</g>' +
      '<g class="r2"><circle cx="200" cy="200" r="170" fill="none" stroke="var(--accent-signal)" stroke-opacity=".55" stroke-dasharray="42 280"/><circle cx="200" cy="200" r="170" fill="none" stroke="currentColor" stroke-opacity=".14" stroke-dasharray="2 8"/></g>' +
      '</svg>'
    );
    ring.setAttribute('aria-hidden', 'true');
    pHost.insertBefore(ring, pHost.firstChild);
  }

  /* ---------- E. contact: beam ---------- */
  if (contactSec) {
    var beam = el('div', 'lv-hbeam lv-a');
    beam.setAttribute('aria-hidden', 'true');
    contactSec.appendChild(beam);
  }

  /* ---------- F. footer ticker ---------- */
  var tick = $('#tickerTrack');
  if (tick) {
    var items = [
      'AI AGENTS', 'FULL-STACK PWA', 'LINUX OPS', 'NUSANTARA · UTC+8',
      'ORACLE ARM64', 'TAILSCALE MESH', '9ROUTER FALLBACK', 'END-TO-END OPS'
    ];
    var one = items.map(function (t) { return '<span>' + t + '</span><b>·</b>'; }).join('');
    tick.innerHTML = one + one;
  }

  /* ---------- safety net: ensure visible elements always show ---------- */
  window.addEventListener('load', function () {
    setTimeout(sweepMissedReveals, 800);
    setTimeout(sweepMissedReveals, 4000);
  });
})();
