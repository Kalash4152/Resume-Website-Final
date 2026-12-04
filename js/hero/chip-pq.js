/*
 * chip-pq.js : procedural 3D navigation board for the portfolio hero.
 * Six white-ceramic, gold-lid packages (the PQ-Attest explorer's ceramic part style) on a
 * compact charcoal PCB. Plain script for global THREE r128. No imports, no network, no assets.
 *
 *   const { root, blocks } = window.buildPQChip(THREE, opts);
 *   scene.add(root);
 *
 * root   : THREE.Group, centred on the origin, +Y up, PCB top at y = 0,
 *          PCB footprint 4.8 x 3.3 world units with the default scale.
 * blocks : 6 x { id, mesh, label, subtitle } in the order
 *          projects, experience, skills, about, research, contact.
 *          mesh is the ceramic body of one package: a single pickable THREE.Mesh with its own
 *          MeshStandardMaterial (emissive starts black) and mesh.userData.block = id.
 *          The gold lid copies that mesh's emissive every frame (the printed label keeps its ink);
 *          lid and label are excluded from raycasting, so picking always lands on the block mesh.
 *
 * Grid on the board (as seen from the default camera):
 *   row 1: PROJECTS   EXPERIENCE   RESEARCH FOCUS
 *   row 2: ABOUT      SKILLS       CONTACT + RESUME
 *
 * opts (all optional):
 *   scale       world units per model unit (default 0.125; the model is 38.4 x 26.4 units)
 *   board       'fade' (default) or 'full': the PCB slab; 'none': packages only
 *   labels      { id: [title, subtitle] } overrides for the six block markings
 *   envMapIntensity  multiplier for environment reflections (default 1)
 *   font        CSS font-family list for the markings
 */
(function () {
  'use strict';

  var DEFAULT_LABELS = {
    projects: ['PROJECTS', '6 BUILDS'],
    experience: ['EXPERIENCE', 'INTERNSHIPS'],
    skills: ['SKILLS', 'TOOLS'],
    about: ['ABOUT', 'PROFILE'],
    research: ['RESEARCH FOCUS', 'NEUROMORPHIC'],
    contact: ['CONTACT + RESUME', 'RESUME']
  };
  var ORDER = ['projects', 'experience', 'skills', 'about', 'research', 'contact'];
  // 3 x 2 grid: [id, column, row, silkscreen designator]
  var GRID = [['projects', 0, 0, 'J1'], ['experience', 1, 0, 'J2'], ['research', 2, 0, 'J3'],
    ['about', 0, 1, 'J4'], ['skills', 1, 1, 'J5'], ['contact', 2, 1, 'J6']];

  function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function canvas(w, h, draw) { var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c); return c; }

  window.buildPQChip = function (THREE, opts) {
    opts = opts || {};
    var t0 = (window.performance || Date).now();
    var SCALE = opts.scale || 0.125;
    var BOARD = opts.board || 'fade';
    var ENV = opts.envMapIntensity == null ? 1 : opts.envMapIntensity;
    var FONT = opts.font || '"IBM Plex Mono", ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
    var LABELS = {}; ORDER.forEach(function (k) { LABELS[k] = (opts.labels && opts.labels[k]) || DEFAULT_LABELS[k]; });

    var disposables = [];
    var keep = function (o) { disposables.push(o); return o; };
    // r128 has no colour management: explorer hex values are sRGB, so convert them to linear here
    var col = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };
    var noRay = function () {};
    var maxAniso = 8;

    function tex(c, srgb) {
      var t = keep(new THREE.CanvasTexture(c));
      t.anisotropy = maxAniso;
      if (srgb !== false) t.encoding = THREE.sRGBEncoding;
      return t;
    }

    // ---------------------------------------------------------------- geometry helpers
    // Rounded box (port of three's RoundedBoxGeometry idea, with planar UVs recomputed per face)
    var FACES = [['z', 'y', -1, -1, 'd', 'h'], ['z', 'y', 1, -1, 'd', 'h'], ['x', 'z', 1, 1, 'w', 'd'],
      ['x', 'z', 1, -1, 'w', 'd'], ['x', 'y', 1, -1, 'w', 'h'], ['x', 'y', -1, -1, 'w', 'h']];
    var AX = { x: 0, y: 1, z: 2 };
    var rboxCache = {};
    function rbox(w, h, d, r) {
      var key = [w, h, d, r].map(function (v) { return v.toFixed(4); }).join('|');
      if (rboxCache[key]) return rboxCache[key];
      var S = 5;
      r = Math.min(r, w / 2, h / 2, d / 2) * 0.98;
      var g = keep(new THREE.BoxGeometry(1, 1, 1, S, S, S));
      var pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array;
      var b = [w / 2 - r, h / 2 - r, d / 2 - r], dim = { w: w, h: h, d: d }, half = 0.5 / S, perFace = (S + 1) * (S + 1);
      for (var i = 0, vi = 0; i < pos.length; i += 3, vi++) {
        var p = [pos[i], pos[i + 1], pos[i + 2]];
        var n = [p[0] - Math.sign(p[0]) * half, p[1] - Math.sign(p[1]) * half, p[2] - Math.sign(p[2]) * half];
        var l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
        for (var k = 0; k < 3; k++) { pos[i + k] = b[k] * Math.sign(p[k]) + n[k] * r; nor[i + k] = n[k]; }
        var f = FACES[Math.floor(vi / perFace)], U = dim[f[4]], V = dim[f[5]];
        uv[vi * 2] = (pos[i + AX[f[0]]] / f[2] + U / 2) / U;
        uv[vi * 2 + 1] = 1 - (pos[i + AX[f[1]]] / f[3] + V / 2) / V;
      }
      g.computeBoundingBox(); g.computeBoundingSphere();
      rboxCache[key] = g; return g;
    }
    function merge(geos) {
      var parts = geos.map(function (g) { return g.index ? g.toNonIndexed() : g; }), n = 0, o = 0;
      parts.forEach(function (g) { n += g.attributes.position.count; });
      var P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2);
      parts.forEach(function (g) {
        P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) UV.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count;
      });
      var m = keep(new THREE.BufferGeometry());
      m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
      m.computeBoundingSphere(); return m;
    }
    var box = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); };

    // ---------------------------------------------------------------- layout (model units)
    var BW = 38.4, BD = 26.4, BT = 1.0, BR = 1.8, BEV = 0.12;       // board size, thickness, corner radius, edge bevel
    var PW = 9.6, PD = 7.84, PH = 1.05;                             // ceramic package
    var PX = 11.84, PZ = 10.4;                                      // grid pitch
    var pkgPos = {};
    GRID.forEach(function (g) { pkgPos[g[0]] = [(g[1] - 1) * PX, (g[2] - 0.5) * PZ, g[3]]; });

    // ---------------------------------------------------------------- procedural textures
    var noise = canvas(128, 128, function (g) {
      var r = rnd(5), im = g.createImageData(128, 128);
      for (var i = 0; i < im.data.length; i += 4) { var v = 120 + Math.floor(r() * 90); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      g.putImageData(im, 0, 0);
    });
    // Board top: charcoal solder mask over faint copper, gold vias, sand silkscreen (explorer style)
    var CA = BW - 2 * BEV, CB = BD - 2 * BEV;                       // the cap (flat top) area the texture spans
    var W = 2048, H = Math.round(W * CB / CA), SC = W / CA;
    var Uc = function (x) { return (x / CA + 0.5) * W; }, Vc = function (z) { return (z / CB + 0.5) * H; };
    var pcb = BOARD === 'none' ? null : canvas(W, H, function (g) {
      var r = rnd(23); g.fillStyle = '#212121'; g.fillRect(0, 0, W, H);
      g.lineCap = 'round'; g.lineJoin = 'round';
      var inPkg = function (x, z, pad) {
        return GRID.some(function (q) { var p = pkgPos[q[0]]; return Math.abs(x - p[0]) < PW / 2 + pad && Math.abs(z - p[1]) < PD / 2 + pad + (z > p[1] ? 2.2 : 0); });
      };
      // faint background routing (stays outside the package and tag areas)
      for (var i = 0; i < 140; i++) {
        var x = (r() - 0.5) * CA, z = (r() - 0.5) * CB, a = 2 + r() * 8, b = 1 + r() * 3, s = r() < 0.5 ? b : -b;
        if (inPkg(x, z, 1.2) || inPkg(x + a + b, z + s, 1.2) || inPkg(x + a / 2, z, 1.2)) continue;
        g.strokeStyle = r() < 0.7 ? '#292929' : '#2e2e2e'; g.lineWidth = 3 + Math.floor(r() * 4);
        g.beginPath(); g.moveTo(Uc(x), Vc(z)); g.lineTo(Uc(x + a), Vc(z)); g.lineTo(Uc(x + a + b), Vc(z + s)); g.lineTo(Uc(x + a + b + a * 0.6), Vc(z + s)); g.stroke();
      }
      // buses between neighbouring packages: four parallel copper traces
      g.strokeStyle = '#333333'; g.lineWidth = 5;
      [0, 1].forEach(function (row) {
        var z = (row - 0.5) * PZ;
        [-1, 0].forEach(function (c) {
          for (var k = 0; k < 4; k++) { var dz = -1.8 + k * 1.2; g.beginPath(); g.moveTo(Uc(c * PX + PW / 2 + 0.7), Vc(z + dz)); g.lineTo(Uc((c + 1) * PX - PW / 2 - 0.7), Vc(z + dz)); g.stroke(); }
        });
      });
      // vias
      for (var v = 0; v < 220; v++) {
        var vx = (r() - 0.5) * (CA - 2), vz = (r() - 0.5) * (CB - 2);
        if (inPkg(vx, vz, 0.9)) continue;
        g.fillStyle = '#b89c5e'; g.beginPath(); g.arc(Uc(vx), Vc(vz), 5, 0, 6.3); g.fill();
        g.fillStyle = '#0f0f0f'; g.beginPath(); g.arc(Uc(vx), Vc(vz), 2, 0, 6.3); g.fill();
      }
      // mounting holes in the corners: gold annular ring, dark drill
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) {
        var hx = Uc(s[0] * (CA / 2 - 1.5)), hz = Vc(s[1] * (CB / 2 - 1.5));
        g.fillStyle = '#212121'; g.beginPath(); g.arc(hx, hz, 0.95 * SC, 0, 6.3); g.fill();
        g.fillStyle = '#c7a866'; g.beginPath(); g.arc(hx, hz, 0.75 * SC, 0, 6.3); g.fill();
        g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(hx, hz, 0.45 * SC, 0, 6.3); g.fill();
      });
      // soft contact shadows of the packages (the host scene has no shadow maps)
      GRID.forEach(function (q) {
        var p = pkgPos[q[0]];
        g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 22; g.shadowOffsetX = 6000 + 0.5 * SC; g.shadowOffsetY = 0.35 * SC;
        g.fillStyle = '#000'; g.fillRect(Uc(p[0] - PW / 2) - 6000, Vc(p[1] - PD / 2), PW * SC, PD * SC); g.restore();
      });
      // sand silkscreen: board outline, package outlines with pin-1 chamfer, designator tags
      g.strokeStyle = '#d6c9ae'; g.fillStyle = '#d6c9ae';
      g.lineWidth = 3; g.strokeRect(Uc(-CA / 2 + 0.55), Vc(-CB / 2 + 0.55), (CA - 1.1) * SC, (CB - 1.1) * SC);
      GRID.forEach(function (q) {
        var p = pkgPos[q[0]], x0 = p[0] - PW / 2 - 0.5, z0 = p[1] - PD / 2 - 0.5, w = PW + 1.0, d = PD + 1.0;
        g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(Uc(x0 + 0.9), Vc(z0)); g.lineTo(Uc(x0 + w), Vc(z0)); g.lineTo(Uc(x0 + w), Vc(z0 + d));
        g.lineTo(Uc(x0), Vc(z0 + d)); g.lineTo(Uc(x0), Vc(z0 + 0.9)); g.closePath(); g.stroke();
        g.font = '700 ' + Math.round(0.85 * SC) + 'px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(q[3] + '  ' + LABELS[q[0]][0], Uc(x0), Vc(z0 + d + 0.62));
      });
    });

    // ---------------------------------------------------------------- materials (explorer values)
    var nTex = tex(noise, false); nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping; nTex.repeat.set(3, 3);
    var std = function (o) { var m = keep(new THREE.MeshStandardMaterial(o)); m.envMapIntensity = ENV; return m; };
    var phys = function (o) { var m = keep(new THREE.MeshPhysicalMaterial(o)); m.envMapIntensity = ENV; return m; };
    var goldM = std({ color: col(0xd9b56c), roughness: 0.26, metalness: 1 });
    var goldLid = function () { return std({ color: col(0xd4b06a), roughness: 0.3, roughnessMap: nTex, metalness: 1 }); };

    var root = new THREE.Group(); root.name = 'PQChip';
    var model = new THREE.Group(); model.name = 'PQChip.model'; model.scale.setScalar(SCALE); root.add(model);
    var put = function (parent, geo, mat, x, y, z) { var m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    var tmp = new THREE.Object3D();
    function inst(parent, geo, mat, list) {
      if (!list.length) return null;
      var m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(function (p, i) {
        tmp.position.set(p[0], p[1], p[2]); tmp.rotation.set(0, p[3] || 0, 0); tmp.scale.set(1, 1, 1);
        tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
      });
      m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; m.raycast = noRay; parent.add(m); return m;
    }
    var castGeo = merge([box(0.06, 0.62, 0.3).translate(0.03, 0.31, 0), box(0.42, 0.04, 0.32).translate(0.12, 0.02, 0)]);
    function ring(list, cx, cz, w, d, y, pitch, inset) {
      var span = function (len) { var n = Math.max(2, Math.floor((len - 2 * inset) / pitch) + 1), o = ((n - 1) * pitch) / 2, out = []; for (var i = 0; i < n; i++) out.push(-o + i * pitch); return out; };
      span(d).forEach(function (s) { list.push([cx + w / 2, y, cz + s, 0], [cx - w / 2, y, cz + s, Math.PI]); });
      span(w).forEach(function (s) { list.push([cx + s, y, cz + d / 2, -Math.PI / 2], [cx + s, y, cz - d / 2, Math.PI / 2]); });
    }

    // ---------------------------------------------------------------- PCB slab (rounded rectangle, top at y = 0)
    if (pcb) {
      var a = CA / 2, b = CB / 2, rr = BR - BEV, shape = new THREE.Shape();
      shape.moveTo(-a + rr, -b); shape.lineTo(a - rr, -b); shape.quadraticCurveTo(a, -b, a, -b + rr);
      shape.lineTo(a, b - rr); shape.quadraticCurveTo(a, b, a - rr, b); shape.lineTo(-a + rr, b);
      shape.quadraticCurveTo(-a, b, -a, b - rr); shape.lineTo(-a, -b + rr); shape.quadraticCurveTo(-a, -b, -a + rr, -b);
      var slab = keep(new THREE.ExtrudeGeometry(shape, { depth: BT - 2 * BEV, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelSegments: 2, curveSegments: 6 }));
      slab.rotateX(-Math.PI / 2); slab.computeBoundingBox(); slab.translate(0, -slab.boundingBox.max.y, 0);
      slab.computeBoundingBox(); slab.computeBoundingSphere();
      // cap UVs are the shape's (x, y); shape y is world -z, so this maps the canvas top to the far edge
      var pcbTex = tex(pcb, true); pcbTex.repeat.set(1 / CA, 1 / CB); pcbTex.offset.set(0.5, 0.5);
      var maskM = phys({ color: col(0x8a8a8a), map: pcbTex, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35, metalness: 0 }); maskM.envMapIntensity = ENV * 0.55;
      var edgeM = std({ color: col(0x2a2a2a), roughness: 0.7 });
      var board = put(model, slab, [maskM, edgeM], 0, 0, 0); board.name = 'pcb';
      // gold fiducials near three corners
      inst(model, keep(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24)), goldM,
        [[-CA / 2 + 1.6, 0.02, CB / 2 - 4.0], [CA / 2 - 1.6, 0.02, -CB / 2 + 4.0], [CA / 2 - 4.0, 0.02, CB / 2 - 1.6]]);
    }

    // ---------------------------------------------------------------- the six ceramic packages
    var marks = [];
    // one uniform title size for all lids, fitted so the longest title line fills ~86% of the lid
    var lidW = PW * 0.84, lidD = PD * 0.84, mW = lidW * 0.95, mD = lidD * 0.95;
    var RES = 1024, RH = Math.round(RES * mD / mW);
    function lidLines(t, sub) {
      var title = t.length > 10 && t.indexOf(' ') > 0 ? [t.slice(0, t.indexOf(' ')), t.slice(t.indexOf(' ') + 1)] : [t];
      var showSub = sub && t.indexOf(sub) < 0;
      return { title: title, sub: showSub ? sub : null };
    }
    var meas = document.createElement('canvas').getContext('2d');
    function titleSize() {
      meas.font = '700 100px ' + FONT;
      var widest = 0;
      ORDER.forEach(function (id) { lidLines(LABELS[id][0], LABELS[id][1]).title.forEach(function (l) { widest = Math.max(widest, meas.measureText(l).width); }); });
      return Math.min(100 * RES * 0.92 / Math.max(widest, 1), RH * 0.3);
    }
    function drawMark(m) {
      var g = m.c.getContext('2d'), w = m.c.width, h = m.c.height, L = lidLines(m.lines[0], m.lines[1]), fs = titleSize();
      g.clearRect(0, 0, w, h);
      var ink = '#17120a';
      g.fillStyle = 'rgba(40,32,18,0.5)'; g.beginPath(); g.arc(w * 0.075, h * 0.09, h * 0.035, 0, 6.3); g.fill();   // pin-1 dimple
      var subFs = fs * 0.64, gap = fs * 0.3, lh = fs * 1.06;
      var total = L.title.length * lh + (L.sub ? gap * 2 + subFs : 0), y = h / 2 - total / 2 + lh / 2;
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 ' + fs.toFixed(1) + 'px ' + FONT;
      L.title.forEach(function (l) { g.fillText(l, w / 2, y); y += lh; });
      if (L.sub) {
        var ry = y - lh / 2 + gap;
        g.fillRect(w * 0.18, ry - 3, w * 0.64, 6);                      // thin printed rule
        g.font = '700 ' + subFs.toFixed(1) + 'px ' + FONT;
        g.fillText(L.sub, w / 2, ry + gap + subFs / 2);
      }
      m.t.needsUpdate = true;
    }
    var blockMeshes = {}, casts = [];
    // parts drawn on a block copy its emissive each frame (the host may clone or swap the block material)
    function follow(deco, blockMesh) {
      deco.raycast = noRay;
      deco.onBeforeRender = function () {
        var src = blockMesh.material, dst = deco.material;
        if (src && src.emissive && dst.emissive) { dst.emissive.copy(src.emissive); dst.emissiveIntensity = src.emissiveIntensity; }
      };
    }
    GRID.forEach(function (q) {
      var id = q[0], p = pkgPos[id], x = p[0], z = p[1];
      var mat = new THREE.MeshStandardMaterial({ color: col(0xe4d8c0), roughness: 0.72, roughnessMap: nTex, metalness: 0 });
      mat.emissive.setHex(0x000000); mat.envMapIntensity = ENV; keep(mat);
      var body = put(model, rbox(PW, PH, PD, 0.16), mat, x, PH / 2, z);
      body.name = 'block:' + id; body.userData.block = id; blockMeshes[id] = body;
      var lid = put(model, rbox(lidW, 0.1, lidD, 0.05), goldLid(), x, PH + 0.05, z); lid.name = 'lid:' + id; follow(lid, body);
      var c = document.createElement('canvas'); c.width = RES; c.height = RH;
      var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = maxAniso;
      var mk = { c: c, t: t, lines: LABELS[id] }; marks.push(mk); drawMark(mk);
      var mm = std({ map: t, transparent: true, depthWrite: false, roughness: 0.55, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      var plane = put(model, keep(new THREE.PlaneGeometry(mW, mD)), mm, x, PH + 0.101, z);
      plane.rotation.x = -Math.PI / 2; plane.renderOrder = 2; plane.name = 'mark:' + id; plane.raycast = noRay;   // ink stays dark when the block glows
      ring(casts, x, z, PW, PD, 0, 0.95, 0.55);
    });
    inst(model, castGeo, goldM, casts);

    root.updateMatrixWorld(true);

    var blocks = ORDER.map(function (id) { return { id: id, mesh: blockMeshes[id], label: LABELS[id][0], subtitle: LABELS[id][1] }; });
    var buildMs = (window.performance || Date).now() - t0;
    root.userData.pqchip = { buildMs: buildMs, scale: SCALE, board: BOARD };

    function redrawMarks() { marks.forEach(drawMark); }
    if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.ready) document.fonts.ready.then(redrawMarks);

    return {
      root: root, blocks: blocks, buildMs: buildMs, redrawMarks: redrawMarks,
      // the host can raise anisotropy once it knows renderer.capabilities.getMaxAnisotropy()
      setAnisotropy: function (n) { disposables.forEach(function (d) { if (d && d.isTexture) { d.anisotropy = n; d.needsUpdate = true; } }); },
      dispose: function () { disposables.forEach(function (d) { if (d && d.dispose) d.dispose(); }); }
    };
  };
})();
