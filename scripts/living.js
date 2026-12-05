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

  /* ---------- matrix particle trail engine (60fps, DPR-aware, silky trails) ---------- */
  function matrixTrail(target, o) {
    o = o || {};
    var isCanvas = target && target.tagName === 'CANVAS';
    var cv = isCanvas ? target : el('canvas', 'lv-matrix lv-a');
    if (!isCanvas) {
      cv.setAttribute('aria-hidden', 'true');
      target.appendChild(cv);
    }
    var cx = cv.getContext('2d');
    if (!cx) return;

    var fixed = !!o.fixed;
    var rgb = o.rgb || '22,22,20';
    var acc = o.accent || '184,62,37';
    var cell = o.cell || (DESK ? 54 : 44);
    var count = o.count || (DESK ? 46 : 24);
    var trailLen = o.trailLen || (DESK ? 16 : 12);
    var connectDist = o.connectDist || (DESK ? 108 : 82);
    var alphaBoost = o.alphaBoost || 1;
    var W = 0, H = 0, dpr = 1;
    var pts = [];
    var raf = 0, run = fixed, lastT = 0, sampleAcc = 0;

    // pointer & scroll state for silky wake interaction
    var ptr = { active: false, x: -9999, y: -9999, sx: -9999, sy: -9999, vx: 0, vy: 0 };
    var lastScrollY = window.scrollY || 0;
    var scrollVel = 0;

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var cw = fixed ? window.innerWidth : Math.min(target.clientWidth || window.innerWidth, window.innerWidth);
      var ch = fixed ? window.innerHeight : Math.min(target.clientHeight || window.innerHeight, window.innerHeight);
      W = Math.max(2, cw);
      H = Math.max(2, ch);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px';
      cv.style.height = H + 'px';
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function snap(val) {
      return Math.round(val / cell) * cell;
    }

    function makeParticle(i, randomPos) {
      var runner = (i % 5) < 2; // ~40% orthogonal matrix runners, ~60% curl-flow silk particles
      var isAcc = (i % 4 === 0);
      var x = randomPos ? Math.random() * W : (runner ? snap(Math.random() * W) : Math.random() * W);
      var y = randomPos ? Math.random() * H : (runner ? snap(Math.random() * H) : Math.random() * H);
      var vx = 0, vy = 0;
      if (runner) {
        var spd = 46 + Math.random() * 52;
        if (Math.random() < 0.5) {
          vx = (Math.random() < 0.5 ? 1 : -1) * spd;
          y = snap(y);
        } else {
          vy = -spd;
          x = snap(x);
        }
      } else {
        var ang = Math.random() * Math.PI * 2;
        var fspd = 22 + Math.random() * 28;
        vx = Math.cos(ang) * fspd;
        vy = Math.sin(ang) * fspd - 12;
      }
      return {
        runner: runner,
        acc: isAcc,
        x: x, y: y,
        vx: vx, vy: vy,
        baseSpd: Math.hypot(vx, vy) || 40,
        phase: Math.random() * 6.283,
        r: runner ? (1.35 + Math.random() * 0.7) : (1.0 + Math.random() * 0.9),
        alpha: Math.min(0.75, (runner ? (0.30 + Math.random() * 0.22) : (0.22 + Math.random() * 0.18)) * alphaBoost),
        turnCooldown: 0.4 + Math.random() * 1.4,
        trail: [{ x: x, y: y }]
      };
    }

    function stepParticles(dt, pushSample) {
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.phase += dt * 1.4;

        if (p.runner) {
          p.turnCooldown -= dt;
          if (p.turnCooldown <= 0) {
            var gx = snap(p.x), gy = snap(p.y);
            if (Math.abs(p.x - gx) < 2.4 && Math.abs(p.y - gy) < 2.4 && Math.random() < 0.38) {
              p.x = gx; p.y = gy;
              var spd = p.baseSpd;
              if (Math.abs(p.vx) > 1) {
                p.vx = 0;
                p.vy = (Math.random() < 0.65 ? -1 : 1) * spd;
              } else {
                p.vy = 0;
                p.vx = (Math.random() < 0.5 ? 1 : -1) * spd;
              }
              p.turnCooldown = 0.7 + Math.random() * 1.8;
            }
          }
          p.x += p.vx * dt;
          p.y += (p.vy + scrollVel * 0.28) * dt;
        } else {
          var curlX = Math.sin(p.phase + p.y * 0.008) * 10;
          var curlY = Math.cos(p.phase * 0.8 + p.x * 0.008) * 7;
          var wx = 0, wy = 0;
          if (ptr.active) {
            var dx = p.x - ptr.sx, dy = p.y - ptr.sy;
            var d = Math.hypot(dx, dy);
            if (d > 1 && d < 145) {
              var inf = 1 - d / 145;
              wx = (dx / d) * inf * 34 + ptr.vx * inf * 0.14;
              wy = (dy / d) * inf * 34 + ptr.vy * inf * 0.14;
            }
          }
          p.x += (p.vx + curlX + wx) * dt;
          p.y += (p.vy + curlY + wy + scrollVel * 0.42) * dt;
        }

        wrapParticle(p);

        if (pushSample) {
          var lastPt = p.trail[p.trail.length - 1];
          if (!lastPt || Math.hypot(p.x - lastPt.x, p.y - lastPt.y) >= 0.6) {
            p.trail.push({ x: p.x, y: p.y });
            if (p.trail.length > trailLen) p.trail.shift();
          }
        }
      }
    }

    size();
    for (var i = 0; i < count; i++) pts.push(makeParticle(i, true));
    for (var w = 0; w < trailLen; w++) stepParticles(0.025, true);
    window.addEventListener('resize', size);

    if (FINE) {
      var ptrHost = fixed ? window : target;
      ptrHost.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var rect = fixed ? { left: 0, top: 0 } : target.getBoundingClientRect();
        var nx = e.clientX - rect.left;
        var ny = e.clientY - rect.top;
        if (ptr.active) {
          ptr.vx = Math.max(-260, Math.min(260, (nx - ptr.x) * 8));
          ptr.vy = Math.max(-260, Math.min(260, (ny - ptr.y) * 8));
        } else {
          ptr.sx = nx; ptr.sy = ny;
        }
        ptr.x = nx; ptr.y = ny; ptr.active = true;
      }, { passive: true });
      if (!fixed) {
        target.addEventListener('pointerleave', function () { ptr.active = false; });
      }
    }

    if (o.scrollReactive) {
      window.addEventListener('scroll', function () {
        var sy = window.scrollY || 0;
        var dy = sy - lastScrollY;
        lastScrollY = sy;
        scrollVel = Math.max(-160, Math.min(160, scrollVel - dy * 0.55));
      }, { passive: true });
    }

    function wrapParticle(p) {
      var margin = 24;
      var wrapped = false;
      if (p.x < -margin) { p.x = W + margin; wrapped = true; }
      else if (p.x > W + margin) { p.x = -margin; wrapped = true; }
      if (p.y < -margin) { p.y = H + margin; wrapped = true; }
      else if (p.y > H + margin) { p.y = -margin; wrapped = true; }
      if (wrapped) {
        if (p.runner) {
          if (Math.abs(p.vx) > Math.abs(p.vy)) p.y = snap(p.y);
          else p.x = snap(p.x);
        }
        p.trail = [{ x: p.x, y: p.y }];
      }
    }

    function drawLattice() {
      var cols = Math.ceil(W / cell) + 1;
      var rows = Math.ceil(H / cell) + 1;
      var offX = (W % cell) * 0.5;
      var offY = (H % cell) * 0.5;

      cx.fillStyle = 'rgba(' + rgb + ',' + (0.095 * alphaBoost).toFixed(3) + ')';
      cx.beginPath();
      for (var gx = 0; gx < cols; gx++) {
        var lx = offX + gx * cell;
        for (var gy = 0; gy < rows; gy++) {
          var ly = offY + gy * cell;
          cx.moveTo(lx + 1, ly);
          cx.arc(lx, ly, 0.9, 0, 6.283);
        }
      }
      cx.fill();

      if (ptr.active) {
        var rad = 148, rSq = rad * rad;
        for (var ix = 0; ix < cols; ix++) {
          var px = offX + ix * cell;
          var dx = px - ptr.sx;
          if (Math.abs(dx) > rad) continue;
          for (var iy = 0; iy < rows; iy++) {
            var py = offY + iy * cell;
            var dy = py - ptr.sy;
            var d2 = dx * dx + dy * dy;
            if (d2 < rSq) {
              var falloff = 1 - Math.sqrt(d2) / rad;
              cx.fillStyle = 'rgba(' + acc + ',' + (falloff * 0.42 * alphaBoost).toFixed(3) + ')';
              cx.beginPath();
              cx.arc(px, py, 0.9 + falloff * 1.1, 0, 6.283);
              cx.fill();
            }
          }
        }
      }
    }

    function drawTrail(p) {
      var tr = p.trail;
      var len = tr.length;
      if (len < 2) return;
      var col = p.acc ? acc : rgb;
      var bands = 5;
      for (var b = 0; b < bands; b++) {
        var startIdx = Math.floor((b / bands) * (len - 1));
        var endIdx = Math.min(len - 1, Math.floor(((b + 1) / bands) * (len - 1)));
        if (endIdx <= startIdx) continue;
        var ratio = (b + 1) / bands;
        cx.strokeStyle = 'rgba(' + col + ',' + (p.alpha * 0.66 * ratio * ratio).toFixed(3) + ')';
        cx.lineWidth = Math.max(0.45, p.r * (0.25 + 0.82 * ratio));
        cx.lineCap = 'round';
        cx.lineJoin = 'round';
        cx.beginPath();
        cx.moveTo(tr[startIdx].x, tr[startIdx].y);
        for (var j = startIdx + 1; j <= endIdx; j++) {
          cx.lineTo(tr[j].x, tr[j].y);
        }
        cx.stroke();
      }
    }

    var heroRef = fixed ? document.querySelector('.hero') : null;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (!run || document.hidden) { lastT = now; return; }
      if (heroRef && heroRef.getBoundingClientRect().bottom >= H - 2) {
        cx.clearRect(0, 0, W, H);
        lastT = now;
        return;
      }

      var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
      lastT = now;
      sampleAcc += dt;
      var pushSample = sampleAcc >= 0.016;
      if (pushSample) sampleAcc = 0;

      if (ptr.active) {
        ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 14);
        ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 14);
        ptr.vx *= Math.exp(-8 * dt);
        ptr.vy *= Math.exp(-8 * dt);
      }
      scrollVel *= Math.exp(-5.5 * dt);

      cx.clearRect(0, 0, W, H);
      drawLattice();
      stepParticles(dt, pushSample);

      var cSq = connectDist * connectDist;
      cx.lineWidth = 0.75;
      for (var a = 0; a < pts.length; a++) {
        var pa = pts[a];
        for (var b = a + 1; b < pts.length; b++) {
          var pb = pts[b];
          var ddx = pa.x - pb.x, ddy = pa.y - pb.y;
          var dist2 = ddx * ddx + ddy * ddy;
          if (dist2 < cSq) {
            var k = 1 - Math.sqrt(dist2) / connectDist;
            var linkCol = (pa.acc || pb.acc) ? acc : rgb;
            cx.strokeStyle = 'rgba(' + linkCol + ',' + (k * 0.105 * alphaBoost).toFixed(3) + ')';
            cx.beginPath();
            cx.moveTo(pa.x, pa.y);
            cx.lineTo(pb.x, pb.y);
            cx.stroke();
          }
        }
      }

      for (var m = 0; m < pts.length; m++) {
        var pt = pts[m];
        drawTrail(pt);
        var c = pt.acc ? acc : rgb;
        if (pt.acc) {
          cx.fillStyle = 'rgba(' + c + ',' + (pt.alpha * 0.22).toFixed(3) + ')';
          cx.beginPath();
          cx.arc(pt.x, pt.y, pt.r * 2.4, 0, 6.283);
          cx.fill();
        }
        cx.fillStyle = 'rgba(' + c + ',' + Math.min(0.95, pt.alpha * 1.25).toFixed(3) + ')';
        cx.beginPath();
        cx.arc(pt.x, pt.y, pt.r, 0, 6.283);
        cx.fill();
      }
    }

    if (!fixed) {
      watch(target,
        function () { run = true; lastT = performance.now(); if (!raf) raf = requestAnimationFrame(frame); },
        function () { run = false; cancelAnimationFrame(raf); raf = 0; });
    } else {
      run = true;
      raf = requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (run && !raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
    });
  }

  var globalMatrix = $('#matrixBg');
  if (globalMatrix) {
    matrixTrail(globalMatrix, {
      fixed: true,
      rgb: '22,22,20',
      accent: '184,62,37',
      count: DESK ? 48 : 26,
      trailLen: DESK ? 34 : 24,
      alphaBoost: 1.08,
      scrollReactive: true
    });
  }

  /* ---------- reveal assignments (no overlap with GSAP transforms) ---------- */
  heads('.h2, .log-card-title');
  rises('.label, .metric, .approach-img, .approach-note > *, .approach-facts > div, .card-top, .log-note, .log-card-top, .log-card-desc, .log-card-specs > div, .tier, .contact-sub, .contact-form .field, .contact-form > .btn, .contact-meta > *, .foot-grid > div, .foot-legal, .works-ctrl');

  $$('.tier').forEach(function (t, i) { t.setAttribute('data-lv-d', String(i * 110)); });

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
    var barsEl = $('#hudBars');
    if (barsEl) {
      var bars = '';
      for (var b = 0; b < 24; b++) bars += '<i style="animation-delay:' + (-(b * 0.13 % 1.9)).toFixed(2) + 's;animation-duration:' + (1.5 + (b % 5) * 0.2).toFixed(2) + 's"></i>';
      barsEl.innerHTML = bars;
    }

    var hud = $('#heroHud');
    if (hud) {
      matrixTrail(hud, {
        rgb: '22,22,20',
        accent: '184,62,37',
        count: DESK ? 46 : 24,
        trailLen: DESK ? 34 : 24,
        alphaBoost: 1.08
      });
    }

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

  /* ---------- B. approach: viewfinder brackets ---------- */
  var approach = $('.approach');
  if (approach) {
    var ai = $('.approach-img');
    if (ai) {
      var br = el('div', 'lv-br lv-a', '<b></b><b></b><b></b><b></b><span class="tag mono">REC · 2026</span>');
      br.setAttribute('aria-hidden', 'true');
      ai.appendChild(br);
    }
  }

  /* ---------- C. process: rotating calibration ring + live cycle timer ---------- */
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
      '<g class="r2"><circle cx="200" cy="200" r="170" fill="none" stroke="#C84B31" stroke-opacity=".55" stroke-dasharray="42 280"/><circle cx="200" cy="200" r="170" fill="none" stroke="currentColor" stroke-opacity=".14" stroke-dasharray="2 8"/></g>' +
      '</svg>'
    );
    ring.setAttribute('aria-hidden', 'true');
    pHost.insertBefore(ring, pHost.firstChild);

    var timer = el('div', 'lv-timer lv-a mono', 'Telemetry <b data-h="timer">00:00</b>');
    timer.setAttribute('aria-hidden', 'true');
    pHost.appendChild(timer);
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
    matrixTrail(contactSec, {
      rgb: '239,237,230',
      accent: '233,122,94',
      count: DESK ? 42 : 22,
      trailLen: DESK ? 34 : 24,
      alphaBoost: 1.3
    });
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
