// Scroll warp for the project cards, drawn with Three.js.
//
// One transparent WebGL canvas sits over the page (under the header). Each
// card is redrawn on it as one flexible surface: its background, its text,
// its picture, the hover overlay and the hover sheen. While the page scrolls,
// that surface bends in the direction of travel (the middle leads, the edges
// trail) and the picture stretches a touch, in proportion to scroll speed,
// then everything eases back flat. During the warp the real card is made
// transparent (it still takes the pointer); at rest the canvas is cleared and
// the real card shows again, so hover, the overlay and the tilt work as before.
//
// The card's text is painted onto a 2D canvas glyph by glyph, at the exact
// positions the browser laid it out, so the hand-over at rest doesn't shift it.
//
// A card whose picture can't be used as a texture (no CORS from its host)
// keeps the CSS warp instead (see the inline script in Base.astro), and so
// does every card if WebGL isn't available.
//
// Built to public/js/card-warp.js as a classic script by scripts/build-warp.mjs,
// so it also runs from the file:// copy.
import { WebGLRenderer, Scene, OrthographicCamera, PlaneGeometry, ShaderMaterial, Mesh, Texture, LinearFilter, LinearMipmapLinearFilter } from 'three';

(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // What warps: the project cards, and on a project page its blocks (the
  // header lines, title, cover, each paragraph, each picture with its caption,
  // and the pager), and the stage rows on the home page. Video players are iframes, which WebGL can't draw, so they
  // keep the CSS warp (class warp-s), and so does anything else this can't draw.
  var CASE = '.case .hero-meta-row, .case .section-kicker, .case-h1, .case-discipline, .case-cover img, ' +
             '.case-text > *, .case-body > p, .case-media figure:not(.is-video), .case-pager, ' +
             // Home page process section. Its headline is animated (letters
             // fading in, outlines drawing), so it keeps the CSS warp instead.
             '.stages .section-kicker, .stages .stage-row';
  var cards = [].slice.call(document.querySelectorAll('.cs-grid .cs-card'));
  var blocks = [].slice.call(document.querySelectorAll(CASE));
  blocks.forEach(function (el) { el.classList.add('warp-s'); });
  cards = cards.concat(blocks);
  if (!cards.length) return;

  var renderer;
  try { renderer = new WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: false }); }
  catch (e) { return; }
  var html = document.documentElement;
  var canvas = renderer.domElement;
  canvas.className = 'card-warp-gl';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);

  var scene = new Scene();
  var camera = new OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  var W = 0, H = 0;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
  }
  resize();

  var geometry = new PlaneGeometry(1, 1, 32, 24);
  var vertex = [
    'uniform float uBend;',   // px; > 0 bulges the middle upwards
    'uniform vec2 uSize;',    // card size in px
    'uniform vec2 uTilt;',    // the hover tilt: rotateX, rotateY in radians (as in CSS)
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  vec2 p = position.xy * uSize;',
    // The middle of the card leads, the left and right edges trail behind.
    '  p.y += sin(uv.x * 3.14159265) * uBend;',
    // CSS: perspective(1100px) rotateX(rx) rotateY(ry), in CSS axes (y down).
    '  vec3 c = vec3(p.x, -p.y, 0.0);',
    '  float cy = cos(uTilt.y), sy = sin(uTilt.y), cx = cos(uTilt.x), sx = sin(uTilt.x);',
    '  c = vec3(c.x * cy + c.z * sy, c.y, -c.x * sy + c.z * cy);',
    '  c = vec3(c.x, c.y * cx - c.z * sx, c.y * sx + c.z * cx);',
    '  float k = 1100.0 / (1100.0 - c.z);',
    '  vec3 q = vec3(c.x * k, -c.y * k, 0.0);',
    // Divide through by k so the picture is mapped with true perspective.
    '  gl_Position = (projectionMatrix * modelViewMatrix * vec4(q, 1.0)) / k;',
    '}'
  ].join('\n');
  var fragment = [
    'uniform sampler2D uFace;',  // backgrounds and text, card-sized
    'uniform sampler2D uPic;',   // the picture (an <img>, or the type panel)
    'uniform sampler2D uTop;',   // the hover overlay, card-sized
    'uniform vec4 uBg;',
    'uniform vec4 uPicRect;',    // picture box in card uv: x0, y0, x1, y1 (y up)
    'uniform vec2 uCover;',
    'uniform float uStretch;',
    'uniform float uZoom;',
    'uniform float uTopA;',
    'uniform vec3 uGlare;',      // x, y (card uv, y up), opacity
    'uniform vec2 uSize;',
    'varying vec2 vUv;',
    // Straight-alpha "over": blocks without a background stay see-through.
    'vec4 over(vec4 s, vec4 d) {',
    '  float a = s.a + d.a * (1.0 - s.a);',
    '  return a > 0.0 ? vec4((s.rgb * s.a + d.rgb * d.a * (1.0 - s.a)) / a, a) : vec4(0.0);',
    '}',
    'void main() {',
    '  vec4 col = over(texture2D(uFace, vUv), uBg);',
    '  if (vUv.x >= uPicRect.x && vUv.x <= uPicRect.z && vUv.y >= uPicRect.y && vUv.y <= uPicRect.w) {',
    '    vec2 lp = (vUv - uPicRect.xy) / (uPicRect.zw - uPicRect.xy);',
    '    vec2 uv = (lp - 0.5) * uCover / uZoom;',
    '    uv.y /= 1.0 + uStretch;',
    '    col = over(texture2D(uPic, uv + 0.5), col);',
    '    vec4 t = texture2D(uTop, vUv);',
    '    col = over(vec4(t.rgb, t.a * uTopA), col);',
    '  }',
    // The sheen: radial-gradient(circle at gx gy, rgba(255,255,255,.22), transparent 55%).
    '  if (uGlare.z > 0.001) {',
    '    vec2 px = vUv * uSize, g = uGlare.xy * uSize;',
    '    float far = length(max(g, uSize - g));',
    '    float a = 0.22 * clamp(1.0 - length(px - g) / (0.55 * far), 0.0, 1.0) * uGlare.z;',
    '    col = over(vec4(1.0, 1.0, 1.0, a), col);',
    '  }',
    '  gl_FragColor = col;',
    '}'
  ].join('\n');

  // ---- painting a card onto 2D canvases --------------------------------
  var swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  swatch.canvas.width = swatch.canvas.height = 1;
  var colorCache = {};
  function rgba(str) {
    if (colorCache[str]) return colorCache[str];
    swatch.clearRect(0, 0, 1, 1);
    swatch.fillStyle = '#000'; swatch.fillStyle = str;
    swatch.fillRect(0, 0, 1, 1);
    var d = swatch.getImageData(0, 0, 1, 1).data;
    return (colorCache[str] = [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255]);
  }
  function seen(cs) { return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0; }
  var metrics = {};
  function fontAscent(ctx, font) {
    if (metrics[font]) return metrics[font];
    ctx.font = font;
    var m = ctx.measureText('Hg');
    var a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent;
    return (metrics[font] = a ? a / (a + d) : 0.8);
  }
  var range = document.createRange();
  // One element's own background (not the block's own: that is uBg), the
  // overlay's gradient, and its borders.
  function box(ctx, node, cs, r, ox, oy, root, skipped) {
    if (!r.width || !r.height) return;
    var bg = rgba(cs.backgroundColor);
    if (bg[3] > 0 && node !== root) { ctx.fillStyle = cs.backgroundColor; ctx.fillRect(r.left - ox, r.top - oy, r.width, r.height); }
    if (!skipped && node.classList.contains('cs-image-overlay')) {
      // Mirrors the CSS: linear-gradient(180deg, transparent 50%, rgba(0,0,0,.55) 100%).
      var g = ctx.createLinearGradient(0, r.top - oy, 0, r.top + r.height - oy);
      g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = g; ctx.fillRect(r.left - ox, r.top - oy, r.width, r.height);
    }
    [['Top', 0], ['Bottom', 1], ['Left', 2], ['Right', 3]].forEach(function (s) {
      var w = parseFloat(cs['border' + s[0] + 'Width']);
      if (!w || cs['border' + s[0] + 'Style'] === 'none') return;
      ctx.fillStyle = cs['border' + s[0] + 'Color'];
      var x = r.left - ox, y = r.top - oy;
      if (s[1] === 0) ctx.fillRect(x, y, r.width, w);
      else if (s[1] === 1) ctx.fillRect(x, y + r.height - w, r.width, w);
      else if (s[1] === 2) ctx.fillRect(x, y, w, r.height);
      else ctx.fillRect(x + r.width - w, y, w, r.height);
    });
  }
  // Draws the backgrounds, borders and text of `root` and its descendants
  // (leaving out any that `skip` matches) at their laid-out positions, relative
  // to (ox, oy). With `force`, elements are drawn even if they are invisible now
  // (the overlay is drawn at full strength and faded in the shader).
  function paint(ctx, root, ox, oy, skip, force) {
    // Elements turned by a CSS transform (like an open stage's rotated +):
    // measure them untransformed, then draw their text through the same matrix.
    var tfs = [];
    [].forEach.call(root.querySelectorAll('*'), function (el) {
      var t = getComputedStyle(el).transform;
      if (!t || t === 'none') return;
      tfs.push({ el: el, m: new DOMMatrix(t), o: getComputedStyle(el).transformOrigin });
    });
    tfs.forEach(function (f) { f.el.style.transition = 'none'; f.el.style.transform = 'none'; });
    tfs.forEach(function (f) {
      var r = f.el.getBoundingClientRect(), o = f.o.split(' ').map(parseFloat);
      f.x = r.left + (o[0] || 0) - ox; f.y = r.top + (o[1] || 0) - oy;
    });
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    var node = root, texts = [];
    var hidden = [];
    for (; node; node = walker.nextNode()) {
      if (node.nodeType === 3) {
        var p = node.parentElement;
        if (hidden.some(function (h) { return h.contains(p); })) continue;
        texts.push(node); continue;
      }
      if (hidden.some(function (h) { return h.contains(node); })) continue;
      var skipped = node !== root && skip && node.matches(skip);
      if (skipped) hidden.push(node);
      var cs = getComputedStyle(node);
      if (!force && node !== root && !seen(cs)) { if (!skipped) hidden.push(node); continue; }
      // Inline elements (links) can wrap: draw each line box.
      var rects = cs.display === 'inline' ? [].slice.call(node.getClientRects()) : [node.getBoundingClientRect()];
      rects.forEach(function (r) { box(ctx, node, cs, r, ox, oy, root, skipped); });
    }
    texts.forEach(function (t) {
      var cs = getComputedStyle(t.parentElement);
      var font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      var asc = fontAscent(ctx, font);
      ctx.font = font;
      ctx.fillStyle = cs.color;
      ctx.textBaseline = 'alphabetic';
      var tt = cs.textTransform, s = t.data;
      var f = null;
      for (var k = 0; k < tfs.length; k++) if (tfs[k].el.contains(t)) f = tfs[k];
      ctx.save();
      if (f) { ctx.translate(f.x, f.y); ctx.transform(f.m.a, f.m.b, f.m.c, f.m.d, f.m.e, f.m.f); ctx.translate(-f.x, -f.y); }
      // One glyph at a time, at the spot the browser put it: that keeps the
      // kerning, letter-spacing and line breaks exactly as laid out.
      for (var i = 0; i < s.length; i++) {
        var n = (s.charCodeAt(i) & 0xfc00) === 0xd800 ? 2 : 1;
        var ch = s.substr(i, n);
        if (/\s/.test(ch)) { i += n - 1; continue; }
        range.setStart(t, i); range.setEnd(t, i + n);
        i += n - 1;
        var rr = range.getClientRects()[0];
        if (!rr || !rr.width) continue;
        if (tt === 'uppercase') ch = ch.toUpperCase(); else if (tt === 'lowercase') ch = ch.toLowerCase();
        // The browser puts baselines on whole device pixels; do the same.
        ctx.fillText(ch, rr.left - ox, snap(rr.top + rr.height * asc) - oy);
      }
      ctx.restore();
    });
    tfs.forEach(function (f) { f.el.style.transform = ''; });
    if (tfs.length) getComputedStyle(tfs[0].el).transform;  // settle before transitions come back
    tfs.forEach(function (f) { f.el.style.transition = ''; });
  }
  function snap(n) { return Math.round(n * DPR) / DPR; }
  function canvas2d(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * DPR)); c.height = Math.max(1, Math.round(h * DPR));
    var ctx = c.getContext('2d');
    ctx.scale(DPR, DPR);
    return ctx;
  }
  function tex(src, mip) {
    var t = new Texture(src);
    t.magFilter = LinearFilter;
    if (mip) { t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; }
    else { t.minFilter = LinearFilter; t.generateMipmaps = false; }
    t.needsUpdate = true;
    return t;
  }

  // ---- the cards -----------------------------------------------------
  var items = cards.map(function (card) {
    var isCard = card.classList.contains('cs-card');
    var box = isCard ? card.querySelector('.cs-image') : card.tagName === 'IMG' ? card : card.querySelector('img');
    var mat = new ShaderMaterial({
      uniforms: {
        uFace: { value: null }, uPic: { value: null }, uTop: { value: null },
        uBg: { value: [0, 0, 0, 0] }, uPicRect: { value: [0, 0, 0, 0] }, uCover: { value: [1, 1] },
        uBend: { value: 0 }, uStretch: { value: 0 }, uZoom: { value: 1 }, uTopA: { value: 0 },
        uGlare: { value: [0.5, 0.5, 0] }, uTilt: { value: [0, 0] }, uSize: { value: [1, 1] }
      },
      vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthTest: false, depthWrite: false
    });
    var mesh = new Mesh(geometry, mat);
    mesh.frustumCulled = false;  // the plane is sized in the shader
    mesh.visible = false;
    scene.add(mesh);
    var img = box && (box.tagName === 'IMG' ? box : box.querySelector('img'));
    var type = isCard && box ? box.querySelector('.cs-type') : null;
    return {
      card: card, isCard: isCard, grid: card.closest('.cs-grid') || card.closest('.case') || document.body, box: box,
      img: img, type: type, needsPic: !!(img || type),
      skip: isCard ? '.cs-image > *' : card.tagName === 'IMG' ? null : 'img',
      overlay: isCard && box ? box.querySelector('.cs-image-overlay') : null,
      mat: mat, mesh: mesh, pic: null, iw: 1, ih: 1, asked: false,
      built: false, dirty: true, x: 0, y: 0, w: 0, h: 0
    };
  });

  // Lays the card out flat (no tilt, no hover zoom, no CSS warp), measures
  // it and paints its face, overlay and (for a card without an image) its
  // type panel. All within one task, so nothing of this ever reaches the screen.
  function build(it) {
    var card = it.card, inner = [it.img, it.type].filter(Boolean);
    // A picture that hasn't loaded yet has no height: wait for it.
    if (it.img && !(it.img.complete && it.img.naturalWidth)) { it.dirty = true; return; }
    card.style.transform = 'none';
    inner.forEach(function (el) { el.style.transition = 'none'; el.style.scale = 'none'; el.style.transform = 'none'; });
    var r0 = card.getBoundingClientRect(), gr = it.grid.getBoundingClientRect();
    // Work from the card's origin on the device-pixel grid, as the browser paints it.
    var sl = snap(r0.left), st = snap(r0.top);
    // Whole device pixels for the size too, so the texture maps one to one.
    var cw = snap(r0.width), ch = snap(r0.height);
    var cr = { left: sl, top: st, width: cw, height: ch, right: sl + cw, bottom: st + ch };
    it.x = r0.left - gr.left; it.y = r0.top - gr.top; it.w = cr.width; it.h = cr.height;
    var u = it.mat.uniforms;
    u.uSize.value = [cr.width, cr.height];
    var br = { left: sl, top: st, right: sl, bottom: st, width: 0, height: 0 };
    if (it.box) {
      // The picture fills the box inside its border.
      var b0 = it.box.getBoundingClientRect(), bs = getComputedStyle(it.box);
      var bwl = parseFloat(bs.borderLeftWidth) || 0, bwr = parseFloat(bs.borderRightWidth) || 0;
      var bwt = parseFloat(bs.borderTopWidth) || 0, bwb = parseFloat(bs.borderBottomWidth) || 0;
      var bl = snap(b0.left + bwl), bt = snap(b0.top + bwt);
      var bR = bl + b0.width - bwl - bwr, bB = bt + b0.height - bwt - bwb;
      br = { left: bl, top: bt, right: bR, bottom: bB, width: bR - bl, height: bB - bt };
      u.uPicRect.value = [(br.left - cr.left) / cr.width, 1 - (br.bottom - cr.top) / cr.height,
                          (br.right - cr.left) / cr.width, 1 - (br.top - cr.top) / cr.height];
    } else u.uPicRect.value = [2, 2, 2, 2];  // none

    var face = canvas2d(cr.width, cr.height);
    paint(face, card, cr.left, cr.top, it.skip, false);
    var top = canvas2d(cr.width, cr.height);
    if (it.overlay) paint(top, it.overlay, cr.left, cr.top, null, true);
    if (it.type) {
      var pc = canvas2d(br.width, br.height);
      paint(pc, it.type, br.left, br.top, null, false);
      setPic(it, pc.canvas, br.width, br.height);
    }

    card.style.transform = '';
    inner.forEach(function (el) { el.style.scale = ''; el.style.transform = ''; });
    if (inner.length) getComputedStyle(inner[0]).scale;  // settle before transitions come back
    inner.forEach(function (el) { el.style.transition = ''; });

    if (u.uFace.value) u.uFace.value.dispose();
    if (u.uTop.value) u.uTop.value.dispose();
    u.uFace.value = tex(face.canvas);
    u.uTop.value = tex(top.canvas);
    it.built = true; it.dirty = false;
    ready(it);
  }
  function setPic(it, src, w, h) {
    if (it.mat.uniforms.uPic.value) it.mat.uniforms.uPic.value.dispose();
    it.mat.uniforms.uPic.value = tex(src, src.tagName === 'IMG');
    it.iw = w || 1; it.ih = h || 1; it.pic = src;
  }
  function ready(it) {
    if (it.built && (!it.needsPic || (it.pic && it.pic !== true))) { it.card.classList.add('gl-ready'); return true; }
    return false;
  }
  function loadPic(it) {
    if (it.asked) return;
    it.asked = true;
    if (it.type || !it.img) { it.pic = it.pic || true; return; }  // drawn in build()
    var src = it.img.currentSrc || it.img.src;
    if (!src) return;
    var im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = function () { setPic(it, im, im.naturalWidth, im.naturalHeight); ready(it); };
    im.onerror = function () { /* stays on the CSS warp */ };
    im.src = src;
  }

  // Paint cards as they come near the window, when the browser is idle.
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 60); };
  var queue = [], queued = false;
  function later(it) {
    if (queue.indexOf(it) < 0) queue.push(it);
    if (queued) return;
    queued = true;
    idle(function () {
      queued = false;
      var list = queue.splice(0);
      list.forEach(function (x) { if (x.dirty && !warping) build(x); else if (x.dirty) queue.push(x); });
      if (queue.length) later(queue[0]);
    });
  }
  var near = [];
  function start() {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var it = items.find(function (x) { return x.card === e.target; });
          if (!it) return;
          it.near = e.isIntersecting;
          if (e.isIntersecting) { loadPic(it); if (it.dirty) later(it); }
        });
      }, { rootMargin: '150% 0px' });
      items.forEach(function (it) { io.observe(it.card); });
    } else items.forEach(function (it) { it.near = true; loadPic(it); later(it); });
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);

  // Repaint when the theme flips, the layout changes, or a card's hover
  // colours change (after their transitions have finished).
  function stale(list, wait) {
    setTimeout(function () {
      list.forEach(function (it) { it.dirty = true; if (it.near) later(it); });
    }, wait);
  }
  var dark = html.classList.contains('theme-dark');
  new MutationObserver(function () {
    var now = html.classList.contains('theme-dark');
    if (now !== dark) { dark = now; stale(items, 520); }
  }).observe(html, { attributes: true, attributeFilter: ['class'] });
  var rt;
  function relayout() { clearTimeout(rt); rt = setTimeout(function () { stale(items, 0); }, 150); }
  window.addEventListener('resize', function () { resize(); relayout(); });
  if ('ResizeObserver' in window) {
    var grids = items.map(function (it) { return it.grid; }).filter(function (g, i, a) { return a.indexOf(g) === i; });
    var ro = new ResizeObserver(relayout);
    grids.forEach(function (g) { ro.observe(g); });
  }
  items.forEach(function (it) {
    if (it.img) it.img.addEventListener('load', function () { stale([it], 0); });
    if (!it.isCard && !it.card.classList.contains('stage-row')) return;
    it.card.addEventListener('pointerenter', function () { stale([it], 300); });
    it.card.addEventListener('pointerleave', function () { stale([it], 300); });
  });

  // ---- the warp -------------------------------------------------------
  var last = window.scrollY, v = 0, running = false, warping = false;
  var DEG = Math.PI / 180;
  function place() {
    var gridTops = new Map();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.built || (it.needsPic && (!it.pic || it.pic === true))) { it.mesh.visible = false; continue; }
      var g = gridTops.get(it.grid);
      if (!g) { g = it.grid.getBoundingClientRect(); gridTops.set(it.grid, g); }
      var left = snap(g.left + it.x), top = snap(g.top + it.y);
      if (top + it.h < -100 || top > H + 100 || !it.w) { it.mesh.visible = false; continue; }
      if (it.dirty) build(it);
      it.mesh.visible = true;
      it.mesh.position.set(left + it.w / 2 - W / 2, H / 2 - (top + it.h / 2), 0);
      var u = it.mat.uniforms;
      var bw = (u.uPicRect.value[2] - u.uPicRect.value[0]) * it.w, bh = (u.uPicRect.value[3] - u.uPicRect.value[1]) * it.h;
      var s = Math.max(bw / it.iw, bh / it.ih) || 1;
      u.uCover.value = [bw / (it.iw * s), bh / (it.ih * s)];
      // Scroll down (v > 0): the page moves up, so the middle bulges upward.
      u.uBend.value = Math.max(-34, Math.min(34, v * 0.7));
      u.uStretch.value = Math.min(0.14, Math.abs(v) * 0.0035);
      // Live values, mid-transition included, so the hand-over doesn't jump.
      var cs = getComputedStyle(it.card);
      var bg = rgba(cs.backgroundColor);
      u.uBg.value = bg;
      var picEl = it.img || it.type;
      var sc = picEl ? parseFloat(getComputedStyle(picEl).scale) : 1;
      u.uZoom.value = sc > 0 ? sc : 1;
      u.uTopA.value = it.overlay ? parseFloat(getComputedStyle(it.overlay).opacity) || 0 : 0;
      var st = it.card.style;
      u.uTilt.value = [(parseFloat(st.getPropertyValue('--rx')) || 0) * DEG, (parseFloat(st.getPropertyValue('--ry')) || 0) * DEG];
      u.uGlare.value = [(parseFloat(st.getPropertyValue('--gx')) || 50) / 100, 1 - (parseFloat(st.getPropertyValue('--gy')) || 50) / 100,
                        parseFloat(st.getPropertyValue('--glare')) || 0];
    }
  }
  var lastT = 0;
  function tick(now) {
    var y = window.scrollY, d = y - last; last = y;
    // Scroll speed in px per 60 Hz frame, smoothed the same at any refresh rate.
    var dt = lastT ? Math.min(100, Math.max(1, now - lastT)) : 16.67; lastT = now;
    var f = dt / 16.67;
    v += (d / f - v) * (1 - Math.pow(0.86, f));
    var moving = Math.abs(v) > 0.06 || d !== 0;
    if (moving && !warping) { warping = true; html.classList.add('gl-warping'); }
    if (warping) { place(); renderer.render(scene, camera); }
    if (moving) { requestAnimationFrame(tick); return; }
    // Settled: hand back to the real cards.
    running = false; v = 0; lastT = 0;
    if (warping) { warping = false; html.classList.remove('gl-warping'); renderer.clear(); }
  }
  window.addEventListener('scroll', function () {
    if (!running) { running = true; requestAnimationFrame(tick); }
  }, { passive: true });
})();
