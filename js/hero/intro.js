/* ==========================================================================
   intro.js v3: zoom-through intro (board -> package -> die -> site)
   All motion runs as Web Animations on transform/opacity, so it plays on the
   compositor thread and stays smooth even while the 3D chip loads.
   - Overlay is shown from first paint by an inline <head> script (html.intro-on).
   - One continuous logarithmic zoom; each image is the magnified centre of the
     one before, cross-faded where they line up.
   - Fires `intro:done` on window when it ends or is skipped.
   - Any key, click, wheel or touch skips. Plays once per session.
   ========================================================================== */
(function () {
  "use strict";
  var root = document.documentElement;
  var overlay = document.querySelector(".intro2");
  function announce() { window.__introDone = true; window.dispatchEvent(new Event("intro:done")); }
  if (!root.classList.contains("intro-on") || !overlay || !overlay.animate) {
    if (overlay) overlay.remove();
    root.classList.remove("intro-on");
    announce();
    return;
  }

  var layers = [].slice.call(overlay.querySelectorAll(".intro2-layer"));
  var spark = overlay.querySelector(".intro2-spark");
  var skip = overlay.querySelector(".intro2-skip");
  var compact = innerWidth < 768;

  var HAND = [Math.log(5.5), Math.log(3.3), Math.log(1.8)];
  var TOTAL = HAND[0] + HAND[1] + HAND[2];
  var HOLD = 220;                              // spark before the push
  var DUR = compact ? 2900 : 3500;             // the zoom itself
  var SPAN = HOLD + DUR;
  var anims = [], done = false;

  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function smooth(a, b, x) { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  // ease in quickly, cruise, settle: feels fast without a jolt
  function ease(x) { x = clamp(x); return x < 0.35 ? 0.5 * Math.pow(x / 0.35, 2) * 0.35 / 0.5 * 0.5 : 0.175 + (1 - Math.pow(1 - (x - 0.35) / 0.65, 2.2)) * 0.825; }

  // Pre-compute keyframes for every layer from the same zoom curve.
  var N = 60, frames = layers.map(function () { return []; });
  for (var i = 0; i <= N; i++) {
    var off = i / N, ms = off * SPAN;
    var p = ease((ms - HOLD) / DUR), L = p * TOTAL, acc = 0;
    for (var k = 0; k < layers.length; k++) {
      var local = L - acc, s = Math.exp(local);
      var fin = k === 0 ? smooth(0, HOLD + 380, ms) : smooth(-0.32, 0, local);
      var fout = k === layers.length - 1 ? 1 - smooth(0.86, 1, off) : 1 - smooth(HAND[k] - 0.32, HAND[k], local);
      var o = Math.max(0, Math.min(fin, fout));
      frames[k].push({ offset: off, opacity: +o.toFixed(3),
        transform: "translate3d(-50%,-50%,0) scale(" + Math.max(0.3, s).toFixed(4) + ")" });
      acc += HAND[k];
    }
  }
  layers.forEach(function (el, k) {
    anims.push(el.animate(frames[k], { duration: SPAN, easing: "linear", fill: "both" }));
  });
  anims.push(spark.animate([
    { opacity: 0, transform: "translate(-50%,-50%) scale(.3)" },
    { opacity: 1, transform: "translate(-50%,-50%) scale(1)", offset: HOLD / SPAN },
    { opacity: 0, transform: "translate(-50%,-50%) scale(1.8)", offset: Math.min(0.5, (HOLD + 700) / SPAN) },
    { opacity: 0, transform: "translate(-50%,-50%) scale(1.8)" }
  ], { duration: SPAN, easing: "linear", fill: "both" }));

  // Signal streaks: one radial burst drawn once, then scaled on the compositor.
  overlay.querySelectorAll(".intro2-burst").forEach(function (cv, j) {
    var S = 1024, g = cv.getContext("2d");
    cv.width = cv.height = S;
    g.translate(S / 2, S / 2); g.lineCap = "round";
    for (var n = 0; n < (compact ? 46 : 72); n++) {
      var a = Math.random() * Math.PI * 2, r0 = 60 + Math.random() * 260, r1 = r0 + 40 + Math.random() * 180;
      var lemon = Math.random() < 0.22;
      var grad = g.createLinearGradient(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1);
      grad.addColorStop(0, lemon ? "rgba(255,244,79,0)" : "rgba(255,255,255,0)");
      grad.addColorStop(1, lemon ? "rgba(255,244,79,.75)" : "rgba(255,255,255,.5)");
      g.strokeStyle = grad; g.lineWidth = 1 + Math.random() * 1.6;
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
    }
    anims.push(cv.animate([
      { opacity: 0, transform: "translate(-50%,-50%) scale(.4) rotate(0deg)" },
      { opacity: 0.8, transform: "translate(-50%,-50%) scale(1.3) rotate(4deg)", offset: 0.45 },
      { opacity: 0, transform: "translate(-50%,-50%) scale(2.6) rotate(8deg)" }
    ], { duration: 1150, delay: HOLD + 300 + j * 575, iterations: Math.max(1, Math.floor((DUR - 900) / 1150)), easing: "cubic-bezier(.4,0,.6,1)", fill: "both" }));
  });

  function finish(reason) {
    if (done) return; done = true;
    try { sessionStorage.setItem("introSeen", "1"); } catch (e) {}
    var fade = overlay.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.04)" }],
      { duration: reason === "elapsed" ? 650 : 320, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
    root.classList.add("intro-landing");
    root.classList.remove("intro-on");
    announce();
    fade.onfinish = function () {
      anims.forEach(function (a) { a.cancel(); });
      overlay.remove();
      setTimeout(function () { root.classList.remove("intro-landing"); }, 900);
    };
    window.removeEventListener("keydown", onSkip, true);
    ["wheel", "pointerdown", "touchstart"].forEach(function (e) { window.removeEventListener(e, onSkip, true); });
  }
  function onSkip() { finish("skip"); }

  anims[0].onfinish = function () { finish("elapsed"); };
  skip.addEventListener("click", onSkip);
  window.addEventListener("keydown", onSkip, true);
  ["wheel", "pointerdown", "touchstart"].forEach(function (e) { window.addEventListener(e, onSkip, { capture: true, passive: true }); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) finish("hidden"); });
  setTimeout(function () { finish("failsafe"); }, SPAN + 1500);
})();
