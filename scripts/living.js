/* ============================================================
   living.js — ambient scoreboard / blueprint layer (light edition)
   Additive only. Loops pause off-screen and on hidden tabs, while
   staying live during scroll. Canvas is half-res at ~30fps.
   ============================================================ */
(function () {
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var root = document.documentElement;
  var DESK = window.matchMedia('(min-width: 901px)').matches;
  var FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function pad(n, l) { n = String(n); while (n.length < (l || 2)) n = '0' + n; return n; }

  root.classList.add('lv-on');
  document.addEventListener('visibilitychange', function () {
    root.classList.toggle('lv-hidden', document.hidden);
  });

  /* ---------- reveal helpers ---------- */
  var wordIdx;
  function splitNode(node) {
    Array.prototype.slice.call(node.childNodes).forEach(function (k) {
      if (k.nodeType === 3) {
        var frag = document.createDocumentFragment();
        k.nodeValue.split(/(\s+)/).forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
          var w = el('span', 'lv-w');
          var i = el('span', 'lv-wi');
          i.textContent = p;
          i.style.setProperty('--d', Math.min(wordIdx++, 12) * 42 + 'ms');
          w.setAttribute('aria-hidden', 'true');
          w.appendChild(i);
          frag.appendChild(w);
        });
        k.parentNode.replaceChild(frag, k);
      } else if (k.nodeType === 1 && k.tagName !== 'BR') {
        splitNode(k);
      }
    });
  }

  function heads(sel) {
    $$(sel).forEach(function (h) {
      if (h.classList.contains('lv-h')) return;
      var label = h.getAttribute('aria-label') || h.textContent.replace(/\s+/g, ' ').trim();
      wordIdx = 0;
      splitNode(h);
      h.classList.add('lv-h', 'lv-obs');
      h.setAttribute('aria-label', label);
    });
  }

  function rises(sel) {
    $$(sel).forEach(function (e) {
      if (!e.classList.contains('lv-r') && !e.classList.contains('lv-h')) e.classList.add('lv-r', 'lv-obs');
    });
  }

  function scramble(node) {
    var final = node.textContent, n = final.length, t0 = performance.now(), dur = 560;
    if (!/\d/.test(final)) return;
    (function step(t) {
      var p = Math.min(1, (t - t0) / dur), out = '';
      for (var i = 0; i < n; i++) {
        var c = final.charAt(i);
        out += (/\d/.test(c) && p < (i + 1) / n * 0.9 + 0.1) ? String(Math.floor(Math.random() * 10)) : c;
      }
      node.textContent = out;
      if (p < 1) requestAnimationFrame(step); else node.textContent = final;
    })(t0);
  }

  function reveal(target, d) {
    if (target.classList.contains('lv-h')) {
      target.classList.add('lv-in');
      target.classList.remove('lv-obs');
      setTimeout(function () {
        target.classList.remove('lv-h');
        $$('.lv-w', target).forEach(function (w) { w.style.clipPath = 'none'; });
        $$('.lv-wi', target).forEach(function (i) { i.style.transform = 'none'; i.style.transition = 'none'; });
      }, 2400);
      return;
    }
    var fixed = target.getAttribute('data-lv-d');
    if (fixed != null) d = +fixed;
    target.style.setProperty('--lv-d', d + 'ms');
    target.classList.add('lv-in');
    target.classList.remove('lv-obs');
    if (target.hasAttribute('data-lv-keep')) {
      setTimeout(function () { target.classList.remove('lv-r'); }, 1800 + d);
    } else if (target.classList.contains('lv-r')) {
      setTimeout(function () {
        target.classList.remove('lv-r', 'lv-in');
        target.style.removeProperty('--lv-d');
      }, 1800 + d);
    }
    if (target.matches('.label')) {
      var sp = $('span', target);
      if (sp) scramble(sp);
    }
  }

  /* ---------- fast-scroll catchup (keep animations live during scroll) ---------- */
  var rio = null;
  function sweepMissedReveals() {
    var h = window.innerHeight || 800;
    $$('.lv-obs:not(.lv-in)').forEach(function (e, i) {
      var r = e.getBoundingClientRect();
      if (r.top < h * 0.96) {
        if (rio) rio.unobserve(e);
        reveal(e, Math.min(i, 4) * 45);
      }
    });
  }

  var scrollTimer = 0;
  window.addEventListener('scroll', function () {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(sweepMissedReveals, 180);
  }, { passive: true });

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
    var cb = band(['ZERO HANDOFFS', 'Solo ownership', 'SELF-HOSTED', '24/7 Uptime', 'OPEN SOURCE'], true);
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

  /* ---------- blueprint dust / grain dots ---------- */
  function dust(host, o) {
    o = o || {};
    var cv = el('canvas', 'lv-dust lv-a');
    cv.setAttribute('aria-hidden', 'true');
    host.appendChild(cv);
    var cx = cv.getContext('2d');
    if (!cx) return;
    var sc = 0.5, W = 0, H = 0, pts = [], n = DESK ? (o.n || 80) : Math.round((o.n || 80) * 0.55);
    var raf = 0, tick = 0, run = false;

    function size() {
      var cw = Math.min(host.clientWidth || window.innerWidth, window.innerWidth);
      var ch = Math.min(host.clientHeight || window.innerHeight, window.innerHeight);
      W = cv.width = Math.max(2, Math.ceil(cw * sc));
      H = cv.height = Math.max(2, Math.ceil(ch * sc));
      cv.style.width = cw + 'px';
      cv.style.height = ch + 'px';
    }
    size();
    window.addEventListener('resize', size);
    var boost = o.boost || 1;
    for (var i = 0; i < n; i++) {
      pts.push({
        x: Math.random(), y: Math.random(),
        r: 0.7 + Math.random() * 1.6,
        v: 0.005 + Math.random() * 0.015,
        d: Math.random() * 6.28,
        a: Math.min(0.7, (0.14 + Math.random() * 0.36) * boost),
        acc: o.accent && i % 5 === 0
      });
    }
    var rgb = o.rgb || '22,22,20';
    var acc = o.accent || rgb;
    var dir = o.dir == null ? -1 : o.dir;

    function frame() {
      raf = requestAnimationFrame(frame);
      if ((tick++ & 1) || !run) return;
      cx.clearRect(0, 0, W, H);
      for (var k = 0; k < pts.length; k++) {
        var p = pts[k];
        p.y += p.v * 0.05 * dir;
        p.d += 0.012;
        p.x += Math.sin(p.d) * 0.0005;
        if (p.y < -0.02) p.y = 1.02; else if (p.y > 1.02) p.y = -0.02;
        var tw = 0.55 + 0.45 * Math.sin(p.d * 2.1);
        cx.fillStyle = 'rgb(' + (p.acc ? acc : rgb) + ')';
        cx.globalAlpha = p.a * tw;
        var s = p.r * sc * 1.8;
        cx.fillRect(p.x * W, p.y * H, s, s);
      }
    }
    watch(host,
      function () { run = true; if (!raf) raf = requestAnimationFrame(frame); },
      function () { run = false; cancelAnimationFrame(raf); raf = 0; });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (run && !raf) raf = requestAnimationFrame(frame);
    });
  }

  /* ---------- reveal assignments (no overlap with GSAP autoAlpha) ---------- */
  heads('.h2');
  rises('.label, .metric, .approach-img, .approach-note > *, .approach-facts > div, .card-top, .log-note, .tier, .contact-sub, .contact-form .field, .contact-form > .btn, .contact-meta > *, .foot-grid > div, .foot-legal, .works-ctrl');

  $$('.tier').forEach(function (t, i) { t.setAttribute('data-lv-d', String(i * 110)); });

  $$('.tr:not(.th)').forEach(function (row, ri) {
    $$('span', row).forEach(function (c, ci) {
      c.classList.add('lv-r', 'lv-obs');
      c.setAttribute('data-lv-d', String(Math.min((ri + ci) * 45, 280)));
    });
  });

  if ('IntersectionObserver' in window) {
    rio = new IntersectionObserver(function (es) {
      var vis = es.filter(function (e) { return e.isIntersecting; });
      vis.sort(function (a, b) { return (a.target.compareDocumentPosition(b.target) & 4) ? -1 : 1; });
      vis.forEach(function (e, i) { rio.unobserve(e.target); reveal(e.target, Math.min(i, 6) * 60); });
    }, { threshold: 0.02, rootMargin: '0px 0px -2% 0px' });
    $$('.lv-obs').forEach(function (e) { rio.observe(e); });
  } else {
    $$('.lv-r').forEach(function (e) { e.classList.remove('lv-r'); });
  }

  /* section edge rules with travelling spark */
  function edge(sec) {
    sec.classList.add('lv-sec');
    var l = el('div', 'lv-line lv-a', '<i></i>');
    l.setAttribute('data-lv-keep', '');
    l.setAttribute('aria-hidden', 'true');
    sec.insertBefore(l, sec.firstChild);
    if (rio) rio.observe(l);
  }
  ['.metrics', '.approach', '.works', '.process', '.log', '.services', '.contact'].forEach(function (s) {
    var x = $(s); if (x) edge(x);
  });

  /* ---------- A. hero HUD: blueprint crosses, spot, dust, live readouts ---------- */
  var hero = $('.hero');
  if (hero) {
    var plus = '', cols = DESK ? 8 : 4, rows = DESK ? 4 : 5;
    for (var r = 1; r <= rows; r++) {
      for (var c = 1; c <= cols; c++) {
        var delay = ((r * 7 + c * 3) % 11) * 0.55;
        plus += '<i class="hud-plus" style="left:' + (c / (cols + 1) * 100).toFixed(1) + '%;top:' + (r / (rows + 1) * 100).toFixed(1) + '%;animation-delay:' + delay.toFixed(1) + 's"></i>';
      }
    }
    var hudGrid = $('#hudGrid');
    if (hudGrid) hudGrid.innerHTML = plus;

    var barsEl = $('#hudBars');
    if (barsEl) {
      var bars = '';
      for (var b = 0; b < 24; b++) bars += '<i style="animation-delay:' + (-(b * 0.13 % 1.9)).toFixed(2) + 's;animation-duration:' + (1.5 + (b % 5) * 0.2).toFixed(2) + 's"></i>';
      barsEl.innerHTML = bars;
    }

    var hud = $('#heroHud');
    if (hud) dust(hud, { n: 85, rgb: '22,22,20', accent: '200,75,49', dir: -1 });

    var spot = $('#hudSpot');
    var HW = innerWidth, HH = innerHeight;
    var sx = HW * 0.5, sy = HH * 0.4, tx = sx, ty = sy, lastPtr = 0;
    window.addEventListener('resize', function () { HW = innerWidth; HH = innerHeight; });
    if (FINE && spot) {
      hero.addEventListener('pointermove', function (e) {
        tx = e.clientX; ty = e.clientY; lastPtr = performance.now();
      }, { passive: true });
    }

    var clockEl = $('[data-h="clock"]');
    var clock2El = $('[data-h="clock2"]');
    var syncEl = $('[data-h="sync"]');
    var bigEl = $('[data-h="big"]');
    var svcEl = $('[data-h="svc"]');
    var upEl = $('[data-h="uptime"]');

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

    var upDays = 41 + Math.floor(Math.random() * 8);
    if (upEl) upEl.textContent = upDays + 'd';
    if (svcEl) svcEl.textContent = '10';
    if (syncEl) syncEl.textContent = witaStr().slice(0, 5);

    var t0 = performance.now(), lastTxt = 0, raf = 0;
    function loop(t) {
      raf = requestAnimationFrame(loop);
      if (spot) {
        if (!FINE || t - lastPtr > 2400) {
          tx = HW * (0.55 + 0.28 * Math.sin(t / 5800));
          ty = HH * (0.42 + 0.26 * Math.sin(t / 4100 + 1.2));
        }
        sx += (tx - sx) * 0.055;
        sy += (ty - sy) * 0.055;
        spot.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0)';
      }
      if (t - lastTxt > 120) {
        lastTxt = t;
        var s = (t - t0) / 1000;
        var wt = witaStr();
        if (clockEl) clockEl.textContent = wt;
        if (clock2El) clock2El.textContent = wt.slice(0, 5);
        if (bigEl) {
          var v = 99.86 + 0.08 * Math.abs(Math.sin(s / 7.3));
          bigEl.innerHTML = v.toFixed(2) + '<span>%</span>';
        }
      }
    }
    watch(hero,
      function () { if (!raf) raf = requestAnimationFrame(loop); },
      function () { cancelAnimationFrame(raf); raf = 0; }, '0px');
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (!raf && !hero.classList.contains('lv-off')) raf = requestAnimationFrame(loop);
    });

    // soften HUD gently as the hero window shrinks
    var sT = false;
    window.addEventListener('scroll', function () {
      if (sT) return;
      sT = true;
      requestAnimationFrame(function () {
        sT = false;
        if (!hud) return;
        var span = DESK ? HH * 1.6 : HH * 1.3;
        var p = Math.min(1, window.scrollY / Math.max(1, span));
        hud.style.opacity = Math.max(0.28, 1 - p * 0.72).toFixed(3);
      });
    }, { passive: true });
  }

  /* ---------- B. approach: drifting dots + viewfinder brackets ---------- */
  var approach = $('.approach');
  if (approach) {
    var dots = el('div', 'lv-dots lv-a', '<i></i>');
    dots.setAttribute('aria-hidden', 'true');
    approach.insertBefore(dots, approach.firstChild);
    var ai = $('.approach-img');
    if (ai) {
      var br = el('div', 'lv-br lv-a', '<b></b><b></b><b></b><b></b><span class="tag mono">REC · 2026</span>');
      br.setAttribute('aria-hidden', 'true');
      ai.appendChild(br);
    }
  }

  /* ---------- C. process: rotating calibration ring + live cycle timer ---------- */
  var pm = $('#processMedia');
  if (pm) {
    var tk = '';
    for (var q = 0; q < 60; q++) {
      var aa = q * 6 * Math.PI / 180;
      var lg = q % 5 === 0;
      tk += '<line x1="' + (200 + Math.sin(aa) * (lg ? 186 : 192)).toFixed(1) + '" y1="' + (200 - Math.cos(aa) * (lg ? 186 : 192)).toFixed(1) + '" x2="' + (200 + Math.sin(aa) * 198).toFixed(1) + '" y2="' + (200 - Math.cos(aa) * 198).toFixed(1) + '" stroke="currentColor" stroke-opacity="' + (lg ? .42 : .18) + '"/>';
    }
    var ring = el('div', 'lv-ring lv-a',
      '<svg viewBox="0 0 400 400">' +
      '<g class="r1">' + tk + '</g>' +
      '<g class="r2"><circle cx="200" cy="200" r="170" fill="none" stroke="#C84B31" stroke-opacity=".55" stroke-dasharray="42 280"/><circle cx="200" cy="200" r="170" fill="none" stroke="currentColor" stroke-opacity=".14" stroke-dasharray="2 8"/></g>' +
      '</svg>'
    );
    ring.setAttribute('aria-hidden', 'true');
    pm.insertBefore(ring, pm.firstChild);

    var timer = el('div', 'lv-timer lv-a mono', 'Telemetry <b data-h="timer">00:00</b>');
    timer.setAttribute('aria-hidden', 'true');
    pm.appendChild(timer);
    var tb = $('b', timer), ts = 0, tint = 0;
    function tTick() {
      ts = (ts + 1) % 3600;
      if (tb) tb.textContent = pad(Math.floor(ts / 60)) + ':' + pad(ts % 60);
    }
    var procSec = $('.process');
    if (procSec) {
      watch(procSec,
        function () { if (!tint) tint = setInterval(tTick, 1000); },
        function () { clearInterval(tint); tint = 0; }, '0px');
    }
  }

  /* ---------- D. log: live WITA clock ---------- */
  var logNote = $('.log-note');
  if (logNote) {
    var lclock = el('span', 'mono lv-clock', 'IKN Live <b data-h="logclock">--:--:--</b>');
    logNote.appendChild(lclock);
    var lcb = $('b', lclock), fmtLog = null;
    try {
      fmtLog = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      });
    } catch (e) { }
    var lci = 0;
    function lcTick() {
      lcb.textContent = fmtLog ? fmtLog.format(new Date()) : new Date().toTimeString().slice(0, 8);
    }
    lcTick();
    var logSec = $('.log');
    if (logSec) {
      watch(logSec,
        function () { lcTick(); if (!lci) lci = setInterval(lcTick, 1000); },
        function () { clearInterval(lci); lci = 0; }, '0px');
    }
  }

  /* ---------- E. contact: beam + availability pill + warm dust ---------- */
  if (contactSec) {
    var beam = el('div', 'lv-hbeam lv-a');
    beam.setAttribute('aria-hidden', 'true');
    contactSec.appendChild(beam);
    var inner = $('.contact-inner', contactSec), lab = inner ? $('.label', inner) : null;
    if (lab) {
      lab.insertAdjacentElement('afterend', el('p', 'lv-left mono', 'Q1 2027 intake open · <b>2</b> build slots'));
    }
    dust(contactSec, { n: 85, rgb: '239,237,230', accent: '233,122,94', dir: -1, boost: 1.4 });
  }

  /* ---------- F. footer ticker ---------- */
  var tick = $('#tickerTrack');
  if (tick) {
    var items = [
      'AI AGENTS', 'FULL-STACK PWA', 'LINUX OPS', 'IKN · UTC+8',
      'ORACLE ARM64', 'TAILSCALE MESH', '9ROUTER FALLBACK', '24/7 UPTIME'
    ];
    var one = items.map(function (t) { return '<span>' + t + '</span><b>·</b>'; }).join('');
    tick.innerHTML = one + one;
  }

  /* ---------- G. card scan alignment ---------- */
  function syncScanHeights() {
    $$('.card-media').forEach(function (m) {
      var scan = $('.card-scan', m);
      if (!scan) return;
      if (m.clientHeight > 0) scan.style.setProperty('--scan-h', m.clientHeight + 'px');
    });
  }
  syncScanHeights();
  window.addEventListener('resize', syncScanHeights);
  window.addEventListener('load', syncScanHeights);

  /* ---------- safety net: ensure visible elements always show ---------- */
  window.addEventListener('load', function () {
    setTimeout(sweepMissedReveals, 800);
    setTimeout(sweepMissedReveals, 4000);
  });
})();
