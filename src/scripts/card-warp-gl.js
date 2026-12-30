// Scroll warp for the project cards, drawn with Three.js.
//
// One transparent WebGL canvas sits over the page (under the header). Each
// card picture gets a plane on it, kept on top of the card's own <img>. While
// the page scrolls, the planes bend in the direction of travel (the middle
// leads, the edges trail) and stretch a touch, in proportion to scroll speed,
// then ease back flat. At rest the canvas is cleared and the real <img> shows,
// so hover zoom, the "Open project" overlay and the card tilt all work as before.
//
// A card whose picture can't be used as a texture (no CORS from its host, or
// no WebGL) keeps the CSS warp instead (see the inline script in Base.astro).
//
// Built to public/js/card-warp.js as a classic script by scripts/build-warp.mjs,
// so it also runs from the file:// copy.
import { WebGLRenderer, Scene, OrthographicCamera, PlaneGeometry, ShaderMaterial, Mesh, Texture, LinearFilter } from 'three';

(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var boxes = [].slice.call(document.querySelectorAll('.cs-grid .cs-image'));
  if (!boxes.length) return;

  var renderer;
  try { renderer = new WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: false }); }
  catch (e) { return; }
  var html = document.documentElement;
  var canvas = renderer.domElement;
  canvas.className = 'card-warp-gl';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  var scene = new Scene();
  var camera = new OrthographicCamera(-1, 1, 1, -1, -10, 10);
  var W = 0, H = 0;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  var geometry = new PlaneGeometry(1, 1, 32, 16);
  var vertex = [
    'uniform float uBend;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  vec3 p = position;',
    // The middle of the picture leads, the left and right edges trail behind.
    '  p.y += sin(uv.x * 3.14159265) * uBend;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
    '}'
  ].join('\n');
  var fragment = [
    'uniform sampler2D uTex;',
    'uniform vec2 uCover;',
    'uniform float uStretch;',
    'uniform float uZoom;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec2 uv = (vUv - 0.5) * uCover / uZoom;',
    '  uv.y /= 1.0 + uStretch;',
    '  gl_FragColor = texture2D(uTex, uv + 0.5);',
    '}'
  ].join('\n');

  var items = boxes.map(function (box) {
    var img = box.querySelector('img');
    var card = box.closest('.cs-card');
    var mat = new ShaderMaterial({
      uniforms: { uTex: { value: null }, uCover: { value: [1, 1] }, uBend: { value: 0 }, uStretch: { value: 0 }, uZoom: { value: 1 } },
      vertexShader: vertex, fragmentShader: fragment, transparent: true
    });
    var mesh = new Mesh(geometry, mat);
    mesh.visible = false;
    scene.add(mesh);
    return { box: box, img: img, card: card, mat: mat, mesh: mesh, ready: false, iw: 1, ih: 1, asked: false };
  });

  function load(it) {
    if (it.asked || !it.img) return;
    it.asked = true;
    var src = it.img.currentSrc || it.img.src;
    if (!src || /^data:/.test(src)) return;
    var im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = function () {
      var t = new Texture(im);
      t.minFilter = LinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = false;
      t.needsUpdate = true;
      it.mat.uniforms.uTex.value = t;
      it.iw = im.naturalWidth || 1; it.ih = im.naturalHeight || 1;
      it.ready = true;
      it.card && it.card.classList.add('gl-ready');
      it.box.classList.add('gl-ready');
    };
    im.onerror = function () { /* stays on the CSS warp */ };
    im.src = src;
  }
  // Load textures as cards come near the window.
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var it = items.find(function (x) { return x.box === e.target; });
        if (it) load(it);
        io.unobserve(e.target);
      });
    }, { rootMargin: '150% 0px' });
    items.forEach(function (it) { io.observe(it.box); });
  } else items.forEach(load);

  var last = window.scrollY, v = 0, running = false, warping = false;
  function place() {
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.ready) { it.mesh.visible = false; continue; }
      var r = it.box.getBoundingClientRect();
      if (r.bottom < -100 || r.top > H + 100 || !r.width) { it.mesh.visible = false; continue; }
      it.mesh.visible = true;
      it.mesh.position.set(r.left + r.width / 2 - W / 2, H / 2 - (r.top + r.height / 2), 0);
      it.mesh.scale.set(r.width, r.height, 1);
      var s = Math.max(r.width / it.iw, r.height / it.ih);
      var u = it.mat.uniforms;
      u.uCover.value = [r.width / (it.iw * s), r.height / (it.ih * s)];
      // Scroll down (v > 0): the page moves up, so the middle bulges upward.
      var bend = Math.max(-34, Math.min(34, v * 0.7));
      u.uBend.value = bend / r.height;
      u.uStretch.value = Math.min(0.14, Math.abs(v) * 0.0035);
      u.uZoom.value = it.card && it.card.matches(':hover') ? 1.02 : 1;
    }
  }
  function tick() {
    var y = window.scrollY, d = y - last; last = y;
    v += (d - v) * 0.14;
    var moving = Math.abs(v) > 0.06 || d !== 0;
    if (moving && !warping) { warping = true; html.classList.add('gl-warping'); }
    if (warping) { place(); renderer.render(scene, camera); }
    if (moving) { requestAnimationFrame(tick); return; }
    // Settled: hand back to the real pictures.
    running = false; v = 0;
    if (warping) { warping = false; html.classList.remove('gl-warping'); renderer.clear(); }
  }
  window.addEventListener('scroll', function () {
    if (!running) { running = true; requestAnimationFrame(tick); }
  }, { passive: true });
})();
