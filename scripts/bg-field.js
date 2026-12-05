/* ============================================================
   bg-field.js — Kinetic Topographic & Architectural Signal Field
   Immersive, GPU-friendly multi-surface Canvas2D backdrop synchronized
   across Hero (light stage + dark shrink void), Global light canvas,
   and Contact dark obsidian stage.
   - Continuous motion during scroll (velocity-reactive parallax)
   - Interactive cursor/touch magnetic lens + harmonic wave ripples
   - Autonomous orbital focus so mobile & idle states feel equally alive
   - Zero per-frame array allocations; pauses cleanly on hidden tabs
   - Respects prefers-reduced-motion: reduce
   ============================================================ */
(function () {
  'use strict';

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  var FINE = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var MAX_SEG = 56;
  var MAX_RIPPLES = 5;

  /* ---------- shared simulation state ---------- */
  var state = {
    t: 0,
    lastFrame: 0,
    vw: window.innerWidth || 1280,
    vh: window.innerHeight || 800,
    scrollY: window.scrollY || 0,
    prevScrollY: window.scrollY || 0,
    scrollVel: 0,
    scrollEnergy: 0,
    scrollPhase: (window.scrollY || 0) * 0.0011,
    // Viewport pointer (smoothly lerped) + autonomous fallback
    ptrActive: false,
    lastPtrTime: -9999,
    tx: (window.innerWidth || 1280) * 0.62,
    ty: (window.innerHeight || 800) * 0.42,
    mx: (window.innerWidth || 1280) * 0.62,
    my: (window.innerHeight || 800) * 0.42,
    ptrSpeed: 0,
    ripples: [],
    nextAutoRipple: 3.4
  };

  /* ---------- telemetry pulses shared across ribbons ---------- */
  var PULSES = [
    { ribbonFrac: 0.14, u: 0.12, speed: 0.095, len: 0.17, dir: 1, accent: true },
    { ribbonFrac: 0.30, u: 0.64, speed: 0.078, len: 0.14, dir: -1, accent: false },
    { ribbonFrac: 0.48, u: 0.35, speed: 0.115, len: 0.19, dir: 1, accent: true },
    { ribbonFrac: 0.64, u: 0.82, speed: 0.088, len: 0.15, dir: -1, accent: true },
    { ribbonFrac: 0.79, u: 0.22, speed: 0.105, len: 0.18, dir: 1, accent: false },
    { ribbonFrac: 0.91, u: 0.55, speed: 0.082, len: 0.16, dir: -1, accent: true }
  ];

  /* ---------- pre-allocated scratch buffers (zero GC churn) ---------- */
  var ptsX = new Float32Array(MAX_SEG + 1);
  var ptsY = new Float32Array(MAX_SEG + 1);
  var _ptX = 0;
  var _ptY = 0;
  var localRipplesPool = [];
  for (var _rp = 0; _rp < MAX_RIPPLES; _rp++) {
    localRipplesPool.push({ lx: 0, ly: 0, rad: 0, fade: 0, amp: 0 });
  }
  var pulseRibbonIdx = new Int8Array(6);

  /* ---------- palette definitions (Editorial-Technical Minimalism) ---------- */
  var PALETTES = {
    light: {
      baseBg: null, // transparent over #F4F3EF canvas
      plumes: [
        // Warm terracotta sunwash (upper-right diagonal drift)
        { r0: 'rgba(196, 74, 44, 0.085)', r1: 'rgba(216, 134, 96, 0.04)', r2: 'rgba(216, 134, 96, 0)' },
        // Warm champagne / travertine stone glow (lower-left counterbalance)
        { r0: 'rgba(194, 174, 142, 0.16)', r1: 'rgba(220, 206, 184, 0.065)', r2: 'rgba(220, 206, 184, 0)' },
        // Interactive / orbital signal halo
        { r0: 'rgba(184, 62, 37, 0.075)', r1: 'rgba(210, 118, 86, 0.03)', r2: 'rgba(210, 118, 86, 0)' }
      ],
      gridStroke: 'rgba(22, 22, 20, 0.038)',
      gridGlowStroke: 'rgba(184, 62, 37, 0.22)',
      crosshair: 'rgba(184, 62, 37, 0.44)',
      crosshairInk: 'rgba(22, 22, 20, 0.20)',
      ribbonInk: [22, 22, 20],
      ribbonAccent: [184, 62, 37],
      veilAccent: 'rgba(184, 62, 37, 0.038)',
      veilStone: 'rgba(156, 142, 118, 0.052)',
      veilZero: 'rgba(244, 243, 239, 0)',
      pulseHeadAccent: 'rgba(184, 62, 37, 0.48)',
      pulseTailAccent: 'rgba(184, 62, 37, 0)',
      pulseGlowAccent: 'rgba(200, 75, 49, 0.11)',
      pulseHeadInk: 'rgba(22, 22, 20, 0.30)',
      pulseTailInk: 'rgba(22, 22, 20, 0)',
      pulseGlowInk: 'rgba(22, 22, 20, 0.06)',
      ripplePrimary: 'rgba(184, 62, 37, 0.19)',
      rippleSecondary: 'rgba(22, 22, 20, 0.09)'
    },
    dark: {
      baseBg: null, // transparent over #161614 obsidian
      plumes: [
        // Deep ember terracotta aurora
        { r0: 'rgba(214, 82, 50, 0.25)', r1: 'rgba(184, 62, 37, 0.10)', r2: 'rgba(184, 62, 37, 0)' },
        // Warm bronze dusk atmospheric volume
        { r0: 'rgba(172, 134, 94, 0.165)', r1: 'rgba(116, 94, 70, 0.065)', r2: 'rgba(116, 94, 70, 0)' },
        // Interactive / orbital luminous coral glow
        { r0: 'rgba(233, 122, 94, 0.21)', r1: 'rgba(233, 122, 94, 0.065)', r2: 'rgba(233, 122, 94, 0)' }
      ],
      gridStroke: 'rgba(239, 237, 230, 0.052)',
      gridGlowStroke: 'rgba(233, 122, 94, 0.34)',
      crosshair: 'rgba(233, 122, 94, 0.68)',
      crosshairInk: 'rgba(239, 237, 230, 0.30)',
      ribbonInk: [239, 237, 230],
      ribbonAccent: [233, 122, 94],
      veilAccent: 'rgba(233, 122, 94, 0.095)',
      veilStone: 'rgba(239, 237, 230, 0.042)',
      veilZero: 'rgba(22, 22, 20, 0)',
      pulseHeadAccent: 'rgba(242, 140, 112, 0.78)',
      pulseTailAccent: 'rgba(233, 122, 94, 0)',
      pulseGlowAccent: 'rgba(233, 122, 94, 0.24)',
      pulseHeadInk: 'rgba(239, 237, 230, 0.56)',
      pulseTailInk: 'rgba(239, 237, 230, 0)',
      pulseGlowInk: 'rgba(239, 237, 230, 0.14)',
      ripplePrimary: 'rgba(233, 122, 94, 0.34)',
      rippleSecondary: 'rgba(239, 237, 230, 0.15)'
    }
  };

  /* ---------- pre-rendered plume sprites & ribbon color cache ---------- */
  var plumeSprites = { light: [], dark: [] };
  function buildPlumeSprites(theme) {
    var list = PALETTES[theme].plumes;
    var out = plumeSprites[theme];
    for (var i = 0; i < list.length; i++) {
      var c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      var pctx = c.getContext('2d');
      var g = pctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, list[i].r0);
      g.addColorStop(0.46, list[i].r1);
      g.addColorStop(1, list[i].r2);
      pctx.fillStyle = g;
      pctx.fillRect(0, 0, 128, 128);
      out.push(c);
    }
  }
  buildPlumeSprites('light');
  buildPlumeSprites('dark');

  var NEAR_BUCKETS = 10;
  var RIBBON_STYLE_CACHE = {};
  function getRibbonStroke(isDark, isAccent, u, focusNear) {
    var uIdx = Math.round(u * 20);
    var nIdx = Math.min(NEAR_BUCKETS, Math.max(0, Math.round(focusNear * NEAR_BUCKETS)));
    var key = (isDark ? 1000 : 0) + (isAccent ? 500 : 0) + uIdx * 16 + nIdx;
    var cached = RIBBON_STYLE_CACHE[key];
    if (cached) return cached;
    var uNorm = uIdx / 20;
    var nNorm = nIdx / NEAR_BUCKETS;
    var rgb = isAccent ? (isDark ? PALETTES.dark.ribbonAccent : PALETTES.light.ribbonAccent)
                       : (isDark ? PALETTES.dark.ribbonInk : PALETTES.light.ribbonInk);
    var a = isDark
      ? (isAccent ? (0.20 + uNorm * 0.20 + nNorm * 0.14) : (0.075 + uNorm * 0.095 + nNorm * 0.06))
      : (isAccent ? (0.095 + uNorm * 0.095 + nNorm * 0.075) : (0.048 + uNorm * 0.06 + nNorm * 0.04));
    cached = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a.toFixed(3) + ')';
    RIBBON_STYLE_CACHE[key] = cached;
    return cached;
  }

  /* ---------- ripple helpers ---------- */
  function spawnRipple(vx, vy, amp) {
    var maxR = Math.min(state.vw, state.vh) * 0.48 + 120;
    if (state.ripples.length >= MAX_RIPPLES) state.ripples.shift();
    state.ripples.push({
      vx: vx,
      vy: vy,
      born: state.t,
      dur: 1.75,
      maxR: maxR,
      amp: amp == null ? 1 : amp
    });
  }

  /* ---------- surface manager ---------- */
  var surfaces = [];

  function createSurface(canvas, opts) {
    if (!canvas) return null;
    var ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return null;
    var surf = {
      canvas: canvas,
      ctx: ctx,
      host: opts.host || canvas.parentElement,
      theme: opts.theme || 'light',
      mode: opts.mode || 'global',
      fixed: !!opts.fixed,
      visible: !!opts.initiallyVisible,
      w: 0,
      h: 0,
      dpr: 1,
      rectTop: 0,
      rectLeft: 0,
      rectBottom: 0
    };
    surfaces.push(surf);
    return surf;
  }

  function resizeSurface(s) {
    var rect = s.fixed
      ? { width: window.innerWidth || 1280, height: window.innerHeight || 800, left: 0, top: 0, bottom: window.innerHeight || 800 }
      : s.canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var cap = w < 768 ? 1.25 : 1.5;
    var dpr = Math.min(window.devicePixelRatio || 1, cap);
    if (s.w !== w || s.h !== h || s.dpr !== dpr) {
      s.w = w;
      s.h = h;
      s.dpr = dpr;
      s.canvas.width = Math.round(w * dpr);
      s.canvas.height = Math.round(h * dpr);
      s.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    s.rectLeft = rect.left;
    s.rectTop = rect.top;
    s.rectBottom = rect.bottom;
  }

  function refreshRects() {
    state.vw = window.innerWidth || 1280;
    state.vh = window.innerHeight || 800;
    for (var i = 0; i < surfaces.length; i++) {
      var s = surfaces[i];
      if (s.fixed) {
        s.rectLeft = 0;
        s.rectTop = 0;
        s.rectBottom = state.vh;
      } else {
        var r = s.canvas.getBoundingClientRect();
        s.rectLeft = r.left;
        s.rectTop = r.top;
        s.rectBottom = r.bottom;
      }
    }
  }

  /* ---------- core mathematical field evaluation ---------- */
  function evalFieldY(x, nx, baseY, u, t, scrollPhase, energy, fx, fy, focusR, ptrBoost, localRipples, rippleCount, tiltAmp) {
    var z = 0.28 + 0.72 * u;
    // Gentle architectural diagonal sweep (prevents flat horizontal look)
    var diag = (nx - 0.5) * tiltAmp * (0.45 + 0.55 * Math.sin(u * 2.4 + t * 0.14));

    // Domain-warped multi-frequency harmonic topography (smooth organic folding)
    var p1 = nx * 5.0 + u * 2.55 + t * 0.44 + scrollPhase * (0.42 + u * 0.68);
    var p2 = nx * 8.8 - u * 3.6 - t * 0.31 + scrollPhase * 0.32;
    var p3 = nx * 2.55 + u * 4.8 + t * 0.21;
    var warp = Math.cos(nx * 3.4 - t * 0.24 + u * 1.9) * 0.85;

    var wave =
      Math.sin(p1) * (16 + 22 * u) +
      Math.cos(p2) * (8 + 11 * u) +
      Math.sin(p3 + warp) * (12 + 13 * u);

    wave *= (1 + energy * 0.36);

    var y = baseY + diag + wave;

    // Interactive Gaussian elevation lens around cursor / autonomous focus
    var dx = x - fx;
    var dy = y - fy;
    var d2 = dx * dx + dy * dy;
    var r2 = focusR * focusR;
    if (d2 < r2 * 4.2) {
      var g = Math.exp(-d2 / r2);
      y -= g * (24 + ptrBoost * 20) * (0.48 + 0.52 * z);
    }

    // Traveling harmonic wave crests from click / tap / ambient ripples
    for (var k = 0; k < rippleCount; k++) {
      var rp = localRipples[k];
      var rdx = x - rp.lx;
      var rdy = y - rp.ly;
      var dist = Math.sqrt(rdx * rdx + rdy * rdy);
      var diff = dist - rp.rad;
      if (Math.abs(diff) < 115) {
        var env = Math.exp(-(diff * diff) / 1850) * rp.fade * rp.amp;
        y -= Math.sin(diff * 0.085) * env * 22 * z;
      }
    }

    return y;
  }

  /* ---------- render one surface ---------- */
  function renderSurface(s) {
    var ctx = s.ctx;
    var W = s.w;
    var H = s.h;
    if (W < 2 || H < 2) return;

    var pal = PALETTES[s.theme];
    var isDark = s.theme === 'dark';
    var isMobile = W < 768;
    var t = state.t;
    var energy = state.scrollEnergy;
    var scrollPhase = state.scrollPhase;

    // Convert viewport focus into canvas-local coordinates
    var fx = state.mx - s.rectLeft;
    var fy = state.my - s.rectTop;
    var focusR = Math.min(W, H) * (isMobile ? 0.34 : 0.27);
    var ptrBoost = Math.min(1, state.ptrSpeed * 0.032);

    // Precompute active ripples in local coordinates (zero heap allocations)
    var rippleCount = 0;
    for (var ri = 0; ri < state.ripples.length && ri < MAX_RIPPLES; ri++) {
      var r = state.ripples[ri];
      var age = t - r.born;
      if (age < 0 || age > r.dur) continue;
      var prog = age / r.dur;
      var eased = 1 - Math.pow(1 - prog, 3);
      var slot = localRipplesPool[rippleCount++];
      slot.lx = r.vx - s.rectLeft;
      slot.ly = r.vy - s.rectTop;
      slot.rad = eased * r.maxR;
      slot.fade = (1 - prog) * (1 - prog * 0.35);
      slot.amp = r.amp;
    }

    ctx.clearRect(0, 0, W, H);

    /* ---- LAYER 1: Pre-rendered Atmospheric Plume Blits ---- */
    var sprites = plumeSprites[s.theme];
    var maxDim = Math.max(W, H);
    // Plume A: warm terracotta / ember horizon body
    var pAx = W * (0.76 + 0.14 * Math.sin(t * 0.18 + 0.6)) + (fx - W * 0.5) * 0.06;
    var pAy = H * (0.24 + 0.16 * Math.cos(t * 0.15)) + (fy - H * 0.5) * 0.05;
    var pAr = maxDim * (isMobile ? 0.68 : 0.52);
    ctx.drawImage(sprites[0], pAx - pAr, pAy - pAr, pAr * 2, pAr * 2);

    // Plume B: warm stone / bronze counterbalance body
    var pBx = W * (0.22 + 0.15 * Math.cos(t * 0.13 + 1.4)) - (fx - W * 0.5) * 0.04;
    var pBy = H * (0.76 + 0.14 * Math.sin(t * 0.16 + 0.8)) - (fy - H * 0.5) * 0.04;
    var pBr = maxDim * (isMobile ? 0.66 : 0.50);
    ctx.drawImage(sprites[1], pBx - pBr, pBy - pBr, pBr * 2, pBr * 2);

    // Plume C: interactive / autonomous focus light pool
    var pCr = Math.min(W, H) * (isMobile ? 0.54 : 0.42);
    ctx.drawImage(sprites[2], fx - pCr, fy - pCr, pCr * 2, pCr * 2);

    // Calm ribbons & lattice slightly behind dense light/dark readable surfaces
    var isContentSurface = isDark && (s.mode === 'global' || s.mode === 'hero');
    var inkScale = isContentSurface ? 0.68 : 1;
    if (inkScale !== 1) ctx.globalAlpha = inkScale;

    /* ---- LAYER 2: Warped Architectural Drafting Lattice & Registration Crosshairs ---- */
    var gridStep = isMobile ? 64 : 84;
    var sampleStep = isMobile ? 48 : 56;
    var offsetX = ((W * 0.5) % gridStep + gridStep) % gridStep;
    var scrollGridY = s.fixed ? ((-state.scrollY * 0.18) % gridStep + gridStep) % gridStep : 0;
    var lensR = focusR * 1.15;
    var lensR2 = lensR * lensR;

    ctx.lineWidth = 1;
    ctx.strokeStyle = pal.gridStroke;
    ctx.beginPath();

    // Vertical warped architectural lines
    for (var gx = offsetX; gx <= W + gridStep; gx += gridStep) {
      var firstV = true;
      for (var gy = -gridStep; gy <= H + gridStep; gy += sampleStep) {
        var vdx = gx - fx;
        var vdy = gy - fy;
        var vd2 = vdx * vdx + vdy * vdy;
        var wx = gx;
        var wy = gy;
        if (vd2 < lensR2 * 3.2) {
          var vg = Math.exp(-vd2 / lensR2);
          wx += vdx * vg * 0.11;
          wy += vdy * vg * 0.08;
        }
        // Subtle breathing sway from topographic wave
        wx += Math.sin(gy * 0.008 + t * 0.35 + gx * 0.004) * 3.5;
        if (firstV) { ctx.moveTo(wx, wy); firstV = false; }
        else ctx.lineTo(wx, wy);
      }
    }

    // Horizontal warped architectural lines
    for (var hy = scrollGridY - gridStep; hy <= H + gridStep; hy += gridStep) {
      var firstH = true;
      for (var hx = -gridStep; hx <= W + gridStep; hx += sampleStep) {
        var hdx = hx - fx;
        var hdy = hy - fy;
        var hd2 = hdx * hdx + hdy * hdy;
        var hwx = hx;
        var hwy = hy;
        if (hd2 < lensR2 * 3.2) {
          var hg = Math.exp(-hd2 / lensR2);
          hwx += hdx * hg * 0.08;
          hwy += hdy * hg * 0.11;
        }
        hwy += Math.cos(hx * 0.007 - t * 0.3 + hy * 0.004) * 3.2;
        if (firstH) { ctx.moveTo(hwx, hwy); firstH = false; }
        else ctx.lineTo(hwx, hwy);
      }
    }
    ctx.stroke();

    // Illuminated '+' registration crosshairs near focus lens & ripple fronts
    var crossRadius = focusR * 1.45;
    var crossRadius2 = crossRadius * crossRadius;
    ctx.lineWidth = 1;
    for (var cx = offsetX; cx <= W; cx += gridStep) {
      for (var cy = scrollGridY; cy <= H; cy += gridStep) {
        var cdx = cx - fx;
        var cdy = cy - fy;
        var cd2 = cdx * cdx + cdy * cdy;
        var lit = 0;
        if (cd2 < crossRadius2) {
          lit = Math.pow(1 - Math.sqrt(cd2) / crossRadius, 1.5);
        }
        for (var rk = 0; rk < rippleCount; rk++) {
          var rpp = localRipplesPool[rk];
          var rxDiff = cx - rpp.lx;
          var ryDiff = cy - rpp.ly;
          var reach = rpp.rad + 46;
          if (rxDiff > -reach && rxDiff < reach && ryDiff > -reach && ryDiff < reach) {
            var rdist = Math.sqrt(rxDiff * rxDiff + ryDiff * ryDiff);
            var rdiff = Math.abs(rdist - rpp.rad);
            if (rdiff < 46) {
              var rlit = (1 - rdiff / 46) * rpp.fade * 0.9;
              if (rlit > lit) lit = rlit;
            }
          }
        }
        if (lit > 0.08) {
          var wcx = cx;
          var wcy = cy;
          if (cd2 < lensR2 * 3.2) {
            var cg = Math.exp(-cd2 / lensR2);
            wcx += cdx * cg * 0.10;
            wcy += cdy * cg * 0.10;
          }
          var arm = 3.5 + lit * 3.2;
          ctx.globalAlpha = Math.min(1, lit * 0.92) * inkScale;
          ctx.strokeStyle = lit > 0.34 ? pal.crosshair : pal.crosshairInk;
          ctx.beginPath();
          ctx.moveTo(wcx - arm, wcy);
          ctx.lineTo(wcx + arm, wcy);
          ctx.moveTo(wcx, wcy - arm);
          ctx.lineTo(wcx, wcy + arm);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = inkScale;

    /* ---- LAYER 3: 3D-Layered Flowing Topographic Contour Ribbons ---- */
    var ribbonCount = isMobile ? 12 : (s.mode === 'void' ? 14 : 18);
    var segCount = isMobile ? 34 : MAX_SEG;
    var tiltAmp = Math.min(W, H) * (isMobile ? 0.14 : 0.16);
    var topMargin = H * (s.mode === 'hero' ? 0.12 : 0.08);
    var spanH = H * (s.mode === 'hero' ? 0.92 : 0.94);

    // Map each pulse to its nearest ribbon index once per frame (typed buffer)
    for (var pi = 0; pi < PULSES.length; pi++) {
      var rIdx = Math.min(ribbonCount - 1, Math.max(0, Math.round(PULSES[pi].ribbonFrac * (ribbonCount - 1))));
      pulseRibbonIdx[pi] = rIdx;
    }

    var focusSpanInv = 1 / (H * 0.34);

    for (var i = 0; i < ribbonCount; i++) {
      var u = ribbonCount > 1 ? i / (ribbonCount - 1) : 0.5;
      // Perspective non-linear vertical distribution
      var baseY = topMargin + Math.pow(u, 1.14) * spanH;
      var isAccentRibbon = (i % 4 === 1) || (i === ribbonCount - 3);
      var hasVeil = (i % 4 === 1) || (i % 4 === 3);

      // Sample spline vertices into scratch arrays
      var minY = H, maxY = 0;
      for (var j = 0; j <= segCount; j++) {
        var nx = j / segCount;
        var px = -24 + nx * (W + 48);
        var py = evalFieldY(
          px, nx, baseY, u, t, scrollPhase, energy,
          fx, fy, focusR, ptrBoost, localRipplesPool, rippleCount, tiltAmp
        );
        ptsX[j] = px;
        ptsY[j] = py;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }

      // Build smooth quadratic midpoint spline path ONCE
      ctx.beginPath();
      ctx.moveTo(ptsX[0], ptsY[0]);
      for (var k = 1; k < segCount; k++) {
        var midX = (ptsX[k] + ptsX[k + 1]) * 0.5;
        var midY = (ptsY[k] + ptsY[k + 1]) * 0.5;
        ctx.quadraticCurveTo(ptsX[k], ptsY[k], midX, midY);
      }
      ctx.lineTo(ptsX[segCount], ptsY[segCount]);

      // Dynamic alpha & thickness modulated by depth & focus proximity
      var fNorm = (baseY - fy) * focusSpanInv;
      var focusNear = Math.exp(-(fNorm * fNorm));
      ctx.strokeStyle = getRibbonStroke(isDark, isAccentRibbon, u, focusNear);
      ctx.lineWidth = (isAccentRibbon ? (isDark ? 1.05 : 0.9) : 0.72) + u * 0.42 + focusNear * 0.22;
      ctx.stroke();

      // Translucent architectural depth veil filled directly from existing spline path
      if (hasVeil) {
        var veilDepth = 64 + u * 54;
        ctx.lineTo(ptsX[segCount], maxY + veilDepth);
        ctx.lineTo(ptsX[0], maxY + veilDepth);
        ctx.closePath();
        var vGrad = ctx.createLinearGradient(0, minY, 0, Math.min(H + 40, maxY + veilDepth));
        vGrad.addColorStop(0, isAccentRibbon ? pal.veilAccent : pal.veilStone);
        vGrad.addColorStop(1, pal.veilZero);
        ctx.fillStyle = vGrad;
        ctx.fill();
      }

      /* ---- LAYER 4: Travelling Telemetry Signal Streaks along host ribbon ---- */
      for (var hp = 0; hp < PULSES.length; hp++) {
        if (pulseRibbonIdx[hp] === i) {
          drawSignalStreak(ctx, PULSES[hp], ptsX, ptsY, segCount, pal);
        }
      }
    }

    /* ---- LAYER 5: Expanding Interactive Architectural Ripple Rings ---- */
    ctx.globalAlpha = 1;
    for (var rj = 0; rj < rippleCount; rj++) {
      var rpDraw = localRipplesPool[rj];
      if (rpDraw.rad < 4) continue;
      ctx.save();
      ctx.globalAlpha = rpDraw.fade * rpDraw.amp;

      // Primary crisp ring
      ctx.strokeStyle = pal.ripplePrimary;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rpDraw.lx, rpDraw.ly, rpDraw.rad, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary trailing dashed telemetry ring
      if (rpDraw.rad > 28) {
        ctx.strokeStyle = pal.rippleSecondary;
        ctx.lineWidth = 0.9;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.arc(rpDraw.lx, rpDraw.ly, rpDraw.rad * 0.76, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function sampleRibbonPoint(ptsXArr, ptsYArr, segCount, frac) {
    var clamped = frac < 0 ? 0 : (frac > 1 ? 1 : frac);
    var fIdx = clamped * segCount;
    var i0 = Math.min(segCount - 1, Math.floor(fIdx));
    var fracSeg = fIdx - i0;
    _ptX = ptsXArr[i0] + (ptsXArr[i0 + 1] - ptsXArr[i0]) * fracSeg;
    _ptY = ptsYArr[i0] + (ptsYArr[i0 + 1] - ptsYArr[i0]) * fracSeg;
  }

  function drawSignalStreak(ctx, pulse, ptsXArr, ptsYArr, segCount, pal) {
    var head = pulse.u;
    var tail = head - pulse.dir * pulse.len;
    if ((head < -0.05 && tail < -0.05) || (head > 1.05 && tail > 1.05)) return;

    var steps = 10;
    sampleRibbonPoint(ptsXArr, ptsYArr, segCount, head);
    var headX = _ptX, headY = _ptY;
    sampleRibbonPoint(ptsXArr, ptsYArr, segCount, tail);
    var tailX = _ptX, tailY = _ptY;

    // Outer soft radiant trail
    var gGlow = ctx.createLinearGradient(tailX, tailY, headX, headY);
    gGlow.addColorStop(0, pulse.accent ? pal.pulseTailAccent : pal.pulseTailInk);
    gGlow.addColorStop(1, pulse.accent ? pal.pulseGlowAccent : pal.pulseGlowInk);

    ctx.beginPath();
    for (var s = 0; s <= steps; s++) {
      var f = tail + (head - tail) * (s / steps);
      sampleRibbonPoint(ptsXArr, ptsYArr, segCount, f);
      if (s === 0) ctx.moveTo(_ptX, _ptY);
      else ctx.lineTo(_ptX, _ptY);
    }
    ctx.strokeStyle = gGlow;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp core streak
    var gCore = ctx.createLinearGradient(tailX, tailY, headX, headY);
    gCore.addColorStop(0, pulse.accent ? pal.pulseTailAccent : pal.pulseTailInk);
    gCore.addColorStop(0.7, pulse.accent ? pal.pulseHeadAccent : pal.pulseHeadInk);
    gCore.addColorStop(1, pulse.accent ? pal.pulseHeadAccent : pal.pulseHeadInk);
    ctx.strokeStyle = gCore;
    ctx.lineWidth = pulse.accent ? 1.45 : 1.1;
    ctx.stroke();

    // Leading telemetry beacon dot + delicate ring (when inside frame)
    if (head > 0.01 && head < 0.99) {
      ctx.fillStyle = pulse.accent ? pal.pulseHeadAccent : pal.pulseHeadInk;
      ctx.beginPath();
      ctx.arc(headX, headY, pulse.accent ? 2.0 : 1.5, 0, Math.PI * 2);
      ctx.fill();

      if (pulse.accent) {
        ctx.strokeStyle = pal.pulseGlowAccent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(headX, headY, 6.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  /* ---------- wire up DOM canvases ---------- */
  var ambientCanvas = document.getElementById('ambientCanvas');
  var heroCanvas = document.getElementById('heroCanvas');
  var heroVoidCanvas = document.getElementById('heroVoidCanvas');
  var contactCanvas = document.getElementById('contactCanvas');
  var heroSec = document.querySelector('.hero');
  var contactSec = document.querySelector('.contact');

  var initialTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  var surfAmbient = createSurface(ambientCanvas, { theme: initialTheme, mode: 'global', fixed: true, initiallyVisible: true });
  var surfHero = createSurface(heroCanvas, { host: heroSec, theme: initialTheme, mode: 'hero', fixed: false, initiallyVisible: true });
  var surfVoid = createSurface(heroVoidCanvas, { host: heroSec, theme: 'dark', mode: 'void', fixed: false, initiallyVisible: true });
  var surfContact = createSurface(contactCanvas, { host: contactSec, theme: 'dark', mode: 'contact', fixed: false, initiallyVisible: false });

  if (!surfaces.length) return;

  // Observe section visibility so off-screen canvases cost 0 CPU/GPU
  if ('IntersectionObserver' in window) {
    var visIO = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var en = entries[i];
        if (en.target === heroSec) {
          if (surfHero) surfHero.visible = en.isIntersecting;
          if (surfVoid) surfVoid.visible = en.isIntersecting;
        }
        if (en.target === contactSec && surfContact) {
          surfContact.visible = en.isIntersecting;
        }
      }
      refreshRects();
    }, { rootMargin: '20px 0px' });
    if (heroSec) visIO.observe(heroSec);
    if (contactSec) visIO.observe(contactSec);
  } else {
    for (var sIdx = 0; sIdx < surfaces.length; sIdx++) surfaces[sIdx].visible = true;
  }

  // Size canvases now + on resize
  function resizeAll() {
    state.vw = window.innerWidth || 1280;
    state.vh = window.innerHeight || 800;
    for (var i = 0; i < surfaces.length; i++) resizeSurface(surfaces[i]);
  }
  resizeAll();

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeAll, 90);
  }, { passive: true });
  window.addEventListener('load', resizeAll);

  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function () {
      for (var i = 0; i < surfaces.length; i++) resizeSurface(surfaces[i]);
    });
    if (heroSec) ro.observe(heroSec);
    if (contactSec) ro.observe(contactSec);
  }

  /* ---------- pointer & touch interaction ---------- */
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var dx = e.clientX - state.tx;
    var dy = e.clientY - state.ty;
    state.ptrSpeed = Math.min(60, state.ptrSpeed * 0.65 + Math.hypot(dx, dy) * 0.35);
    state.tx = e.clientX;
    state.ty = e.clientY;
    state.ptrActive = true;
    state.lastPtrTime = performance.now();
  }, { passive: true });

  window.addEventListener('pointerdown', function (e) {
    // Allow interactive taps/clicks anywhere to send a harmonic topographic wave
    state.tx = e.clientX;
    state.ty = e.clientY;
    state.lastPtrTime = performance.now();
    spawnRipple(e.clientX, e.clientY, 1.0);
  }, { passive: true });

  /* ---------- main animation loop (live during scroll, paused on hidden tab) ---------- */
  var rafId = 0;

  function step(now) {
    rafId = requestAnimationFrame(step);
    if (document.hidden) return;

    if (!state.lastFrame) state.lastFrame = now;
    var dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrame) / 1000));
    state.lastFrame = now;
    state.t += dt;

    // Track scroll velocity & phase continuously (keeps animations live & responsive on scroll)
    var curY = window.scrollY || 0;
    var dY = curY - state.prevScrollY;
    state.prevScrollY = curY;
    state.scrollY = curY;
    state.scrollVel = state.scrollVel * 0.86 + Math.max(-60, Math.min(60, dY)) * 0.14;
    state.scrollEnergy = Math.min(1.6, Math.abs(state.scrollVel) * 0.048);
    state.scrollPhase += dt * 0.04 + dY * 0.00125;

    // Sync rects only for visible non-fixed canvases during active scroll
    if (Math.abs(dY) > 0.1) {
      for (var si = 0; si < surfaces.length; si++) {
        var sf = surfaces[si];
        if (!sf.fixed && sf.visible) {
          var sr = sf.canvas.getBoundingClientRect();
          sf.rectLeft = sr.left;
          sf.rectTop = sr.top;
          sf.rectBottom = sr.bottom;
        }
      }
    }

    // Autonomous smooth orbital focus on mobile or when desktop cursor idles
    if (!FINE || !state.ptrActive || (now - state.lastPtrTime > 3200)) {
      state.tx = state.vw * (0.52 + 0.31 * Math.sin(state.t * 0.33));
      state.ty = state.vh * (0.46 + 0.27 * Math.cos(state.t * 0.26 + 0.7));
    }
    state.mx += (state.tx - state.mx) * (1 - Math.exp(-dt * 5.2));
    state.my += (state.ty - state.my) * (1 - Math.exp(-dt * 5.2));
    state.ptrSpeed *= Math.exp(-dt * 4.5);

    // Advance telemetry signal streaks smoothly along ribbons
    var speedMult = 1 + state.scrollEnergy * 0.65;
    for (var pi = 0; pi < PULSES.length; pi++) {
      var p = PULSES[pi];
      p.u += p.dir * p.speed * speedMult * dt;
      if (p.dir > 0 && p.u - p.len > 1.08) {
        p.u = -0.06;
      } else if (p.dir < 0 && p.u + p.len < -0.08) {
        p.u = 1.06;
      }
    }

    // Gentle periodic autonomous pulse so static viewing stays unmistakably alive
    if (state.t >= state.nextAutoRipple) {
      state.nextAutoRipple = state.t + 5.8 + Math.random() * 2.4;
      var rx = state.vw * (0.24 + 0.56 * (0.5 + 0.5 * Math.sin(state.t * 0.71)));
      var ry = state.vh * (0.26 + 0.48 * (0.5 + 0.5 * Math.cos(state.t * 0.53)));
      spawnRipple(rx, ry, 0.52);
    }

    // Prune expired ripples
    for (var r = state.ripples.length - 1; r >= 0; r--) {
      if (state.t - state.ripples[r].born > state.ripples[r].dur) {
        state.ripples.splice(r, 1);
      }
    }

    renderVisible();
  }

  function renderVisible() {
    // Determine occlusion so we never double-draw hidden full-screen canvases
    var heroCoversFull = !!(surfHero && surfHero.visible && surfHero.rectTop <= 2 && surfHero.rectBottom >= state.vh - 2);
    var contactCoversFull = !!(surfContact && surfContact.visible && surfContact.rectTop <= 2 && surfContact.rectBottom >= state.vh - 2);

    if (surfHero && surfHero.visible) {
      renderSurface(surfHero);
    }
    if (surfVoid && surfVoid.visible && state.scrollY > 3 && (!surfHero || surfHero.rectBottom > 24)) {
      renderSurface(surfVoid);
    }
    if (surfAmbient && !heroCoversFull && !contactCoversFull) {
      renderSurface(surfAmbient);
    }
    if (surfContact && surfContact.visible) {
      renderSurface(surfContact);
    }
  }

  function start() {
    if (!rafId) {
      state.lastFrame = 0;
      rafId = requestAnimationFrame(step);
    }
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  // Expose theme & debug hooks
  window.__bgField = {
    spawnRipple: spawnRipple,
    setTheme: function (theme, renderNow) {
      var t = theme === 'dark' ? 'dark' : 'light';
      if (surfAmbient) surfAmbient.theme = t;
      if (surfHero) surfHero.theme = t;
      if (renderNow) renderVisible();
    },
    getState: function () {
      return {
        t: state.t,
        theme: surfAmbient ? surfAmbient.theme : initialTheme,
        surfaces: surfaces.length,
        activeRipples: state.ripples.length,
        scrollEnergy: state.scrollEnergy
      };
    }
  };

  // Seed one subtle opening wave after first paint for immediate immersion
  setTimeout(function () {
    if (!document.hidden) {
      spawnRipple(state.vw * 0.64, state.vh * 0.42, 0.65);
    }
  }, 420);

  start();
})();
