/* ==========================================================================
   circuit-bg.js: live VLSI routing background
   Manhattan routes, vias and standard-cell rows drawn once to an offscreen
   canvas; signal pulses then travel along the routes every frame, with a
   soft trailing glow. Mostly ocean blue, an occasional coral pulse.
   - prefers-reduced-motion: routes are drawn, pulses do not move
   - pauses when the tab is hidden; DPR capped at 2 (1.5 on small screens)
   - falls back to the static SVG background if canvas is unavailable
   ========================================================================== */
(function () {
  "use strict";
  var host = document.querySelector(".vlsi-routes");
  if (!host) return;
  var base = document.createElement("canvas");
  var canvas = document.createElement("canvas");
  var ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx) return;
  base.setAttribute("aria-hidden", "true");
  canvas.setAttribute("aria-hidden", "true");
  base.className = "vlsi-canvas";
  canvas.className = "vlsi-canvas vlsi-pulses";
  host.appendChild(base);
  host.appendChild(canvas);
  host.classList.add("has-canvas");

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var OCEAN = [143, 143, 143], OCEAN_D = [99, 99, 99], CORAL = [255, 244, 79];
  var GRID = 16;
  var W = 0, H = 0, dpr = 1, routes = [], pulses = [], staticLayer = null, raf = 0, last = 0;

  // small deterministic PRNG so the layout is stable between resizes of similar size
  var seed = 20261204;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  function snap(v) { return Math.round(v / GRID) * GRID; }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }

  function makeRoute() {
    var x = snap(rnd() * W), y = snap(rnd() * H);
    var pts = [[x, y]], horiz = rnd() < 0.5, n = 2 + Math.floor(rnd() * 4);
    for (var i = 0; i < n; i++) {
      var L = snap(48 + rnd() * 380) * (rnd() < 0.5 ? -1 : 1);
      if (horiz) x = Math.max(GRID, Math.min(W - GRID, x + L));
      else y = Math.max(GRID, Math.min(H - GRID, y + L));
      if (x === pts[pts.length - 1][0] && y === pts[pts.length - 1][1]) continue;
      pts.push([x, y]);
      horiz = !horiz;
    }
    if (pts.length < 2) return null;
    // cumulative lengths for constant-speed travel
    var lens = [0];
    for (var k = 1; k < pts.length; k++) {
      lens.push(lens[k - 1] + Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]));
    }
    var r = rnd();
    return { pts: pts, lens: lens, len: lens[lens.length - 1], layer: r < 0.55 ? 0 : (r < 0.9 ? 1 : 2) };
  }

  function pointAt(rt, d) {
    var p = rt.pts, l = rt.lens;
    if (d <= 0) return p[0];
    if (d >= rt.len) return p[p.length - 1];
    for (var i = 1; i < l.length; i++) {
      if (d <= l[i]) {
        var t = (d - l[i - 1]) / (l[i] - l[i - 1] || 1);
        return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t];
      }
    }
    return p[p.length - 1];
  }

  function drawStatic() {
    staticLayer = base;
    staticLayer.width = W * dpr; staticLayer.height = H * dpr;
    staticLayer.style.width = W + "px"; staticLayer.style.height = H + "px";
    var s = staticLayer.getContext("2d");
    s.scale(dpr, dpr);
    // standard-cell rows
    s.strokeStyle = rgba(OCEAN, 0.0); s.lineWidth = 1;
    for (var y = 0; y < 0; y += 32) { s.beginPath(); s.moveTo(0, y + 0.5); s.lineTo(W, y + 0.5); s.stroke(); }
    // a few macro outlines
    var macros = Math.max(2, Math.round((W * H) / 520000));
    for (var m = 0; m < macros; m++) {
      var mw = snap(120 + rnd() * 180), mh = snap(90 + rnd() * 140), mx = snap(rnd() * (W - mw)), my = snap(rnd() * (H - mh));
      s.fillStyle = rgba(OCEAN_D, 0.03); s.fillRect(mx, my, mw, mh);
      s.strokeStyle = rgba(OCEAN, 0.15); s.strokeRect(mx + 0.5, my + 0.5, mw, mh);
      s.fillStyle = rgba(OCEAN, 0.22);
      for (var px = mx + 14; px < mx + mw - 8; px += 20) s.fillRect(px - 2, my - 3, 4, 6);
    }
    // routes and vias
    routes.forEach(function (rt) {
      var style = rt.layer === 0 ? [OCEAN, 0.07, 1] : rt.layer === 1 ? [OCEAN_D, 0.12, 1.6] : [OCEAN, 0.05, 3];
      s.strokeStyle = rgba(style[0], style[1]); s.lineWidth = style[2]; s.lineJoin = "miter";
      s.beginPath(); s.moveTo(rt.pts[0][0], rt.pts[0][1]);
      for (var i = 1; i < rt.pts.length; i++) s.lineTo(rt.pts[i][0], rt.pts[i][1]);
      s.stroke();
      s.strokeStyle = rgba(OCEAN, 0.26); s.lineWidth = 1;
      for (var j = 1; j < rt.pts.length - 1; j++) s.strokeRect(rt.pts[j][0] - 3, rt.pts[j][1] - 3, 6, 6);
      s.fillStyle = rgba(OCEAN, 0.3);
      s.fillRect(rt.pts[0][0] - 2.5, rt.pts[0][1] - 2.5, 5, 5);
      s.fillRect(rt.pts[rt.pts.length - 1][0] - 2.5, rt.pts[rt.pts.length - 1][1] - 2.5, 5, 5);
    });
  }

  function spawn(p, initial) {
    p.rt = routes[Math.floor(Math.random() * routes.length)];
    p.d = initial ? Math.random() * p.rt.len : 0;
    p.v = 70 + Math.random() * 110;               // px per second
    p.tail = 50 + Math.random() * 70;              // trail length in px
    p.col = Math.random() < 0.08 ? CORAL : OCEAN;
    p.flash = 0;
    return p;
  }

  function build() {
    var small = window.innerWidth < 760;
    dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    seed = 20261204;
    routes = [];
    var count = Math.round((W * H) / (small ? 42000 : 30000));
    for (var i = 0; i < count; i++) { var r = makeRoute(); if (r && r.len > 64) routes.push(r); }
    drawStatic();
    var np = Math.round(routes.length * (small ? 0.12 : 0.16));
    pulses = [];
    for (var k = 0; k < np; k++) pulses.push(spawn({}, true));
    paint(0);
  }

  function drawTrail(p) {
    var head = p.d, tailD = head - p.tail, pts = [pointAt(p.rt, tailD)];
    for (var i = 1; i < p.rt.lens.length; i++) {
      var L = p.rt.lens[i - 1];
      if (L > tailD && L < head) pts.push(p.rt.pts[i - 1]);
    }
    var h = pointAt(p.rt, head), t0 = pts[0];
    pts.push(h);
    var g = ctx.createLinearGradient(t0[0], t0[1], h[0], h[1]);
    g.addColorStop(0, rgba(p.col, 0));
    g.addColorStop(1, rgba(p.col, 0.55));
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = rgba(p.col, 0.16);
    ctx.beginPath(); ctx.arc(h[0], h[1], 5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = rgba(p.col, 0.95);
    ctx.beginPath(); ctx.arc(h[0], h[1], 1.7, 0, 6.2832); ctx.fill();
  }

  function paint(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (reduce) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (var i = 0; i < pulses.length; i++) {
      var p = pulses[i];
      if (p.flash > 0) {
        // via flash at the end of a route, then respawn
        var e = p.rt.pts[p.rt.pts.length - 1];
        ctx.fillStyle = rgba(p.col, 0.5 * p.flash);
        ctx.fillRect(e[0] - 4, e[1] - 4, 8, 8);
        p.flash -= dt * 3;
        if (p.flash <= 0) spawn(p, false);
        continue;
      }
      p.d += p.v * dt;
      if (p.d - p.tail >= p.rt.len) { p.flash = 1; continue; }
      drawTrail(p);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function loop(t) {
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
    last = t;
    paint(dt);
    raf = requestAnimationFrame(loop);
  }

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(build, 200);
  });
  document.addEventListener("visibilitychange", function () {
    if (reduce) return;
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
  });

  build();
  if (!reduce) raf = requestAnimationFrame(loop);
})();
