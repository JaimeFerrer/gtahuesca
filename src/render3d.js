// Huesca en 3D con Three.js: terreno, edificios, árboles, farolas, coches, peatones, cielo, luz y posproceso
// Unidades: 1 = 1 metro. x = este, z = sur (la y de los datos 2D), y = arriba.
const M = 1 / PXM;
THREE.ColorManagement.legacyMode = false;
const LOWQ = SETTINGS.q === 'baja' || (SETTINGS.q !== 'alta' && (matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600));
let renderer = null, scene, camera3, sun, hemi, skyMat, mountains, headSpot, post = null;
let pmrem = null, envScene = null, envGround = null, envHour = -99;
const cam3 = { yaw: 0, look: 0, lookT: 0, pitch: 0.2, dist: 4, menuA: 0 };
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), CL = new THREE.Color(), CL2 = new THREE.Color();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const UP = new THREE.Vector3(0, 1, 0);
const tr = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const env3 = { night: 0, day: 1, gold: 0, exposure: 1, sunDir: new THREE.Vector3(0.4, 0.8, 0.4) };

// ---------------- Utilidades de geometría ----------------
// Une piezas {g, c, m, mat} en una geometría con colores por vértice y un grupo por material
// (0 pintura, 1 luces, 2 cristal, 3 plásticos y gomas)
function mergeParts(list) {
  list.forEach((p) => { p.mi = p.mat === true ? 1 : p.mat || 0; });
  list.sort((a, b) => a.mi - b.mi);
  const geos = list.map((p) => { const g = p.g.index ? p.g.toNonIndexed() : p.g.clone(); p.g.dispose(); if (p.m) g.applyMatrix4(p.m); if (!g.attributes.normal) g.computeVertexNormals(); return { g, c: CL.set(p.c).clone(), mi: p.mi }; });
  let n = 0;
  for (const q of geos) n += q.g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const g = new THREE.BufferGeometry();
  let o = 0, gs = 0, gm = geos.length ? geos[0].mi : 0;
  for (const q of geos) {
    if (q.mi !== gm) { g.addGroup(gs, o - gs, gm); gs = o; gm = q.mi; }
    const P = q.g.attributes.position.array, N = q.g.attributes.normal.array, U = q.g.attributes.uv, k = P.length / 3;
    pos.set(P, o * 3); nor.set(N, o * 3); if (U) uv.set(U.array.subarray(0, k * 2), o * 2);
    for (let i = 0; i < k; i++) { col[(o + i) * 3] = q.c.r; col[(o + i) * 3 + 1] = q.c.g; col[(o + i) * 3 + 2] = q.c.b; }
    o += k; q.g.dispose();
  }
  g.addGroup(gs, o - gs, gm);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
function partsKit() {
  const P = [];
  return {
    P,
    box(w, h, d, x, y, z, c, mat) { P.push({ g: new THREE.BoxGeometry(w, h, d), c, mat, m: tr(x, y, z) }); },
    cyl(r, h, x, y, z, c, seg, axis, mat) { const g = new THREE.CylinderGeometry(r, r, h, seg || 10); if (axis === 'z') g.rotateX(Math.PI / 2); P.push({ g, c, mat, m: tr(x, y, z) }); },
    geo(g, c, m, mat) { P.push({ g, c, m, mat }); },
    // perfil lateral (x, y) extruido a lo ancho, con los cantos redondeados
    prof(pts, width, z, c, mat, bev) {
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const b = bev ?? 0.05;
      const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, width - b * 2), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 2, curveSegments: 4 });
      g.translate(0, 0, z - width / 2 + b);
      P.push({ g, c, mat });
    },
  };
}
function canvasTex(w, h, draw, srgb) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb !== false) t.encoding = THREE.sRGBEncoding;
  return t;
}
function radialTex(stops) {
  return canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
}
// Mapa de normales a partir de un lienzo de alturas (gris)
function normalFromHeight(hc, k) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const oc = out.getContext('2d'), img = oc.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = (H(x - 1, y) - H(x + 1, y)) * k, ny = (H(x, y + 1) - H(x, y - 1)) * k, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(out);
}
// Varios lienzos dibujados a la vez: color, altura, rugosidad y luz nocturna
function layered(w, h, draw) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const L = { col: mk(), hgt: mk(), rough: mk(), em: mk() };
  const g = { col: L.col.getContext('2d'), hgt: L.hgt.getContext('2d'), rough: L.rough.getContext('2d'), em: L.em.getContext('2d') };
  g.em.fillStyle = '#000'; g.em.fillRect(0, 0, w, h);
  draw(g, w, h);
  return L;
}
function texFrom(cv, srgb) { const t = new THREE.CanvasTexture(cv); if (srgb) t.encoding = THREE.sRGBEncoding; return t; }
function noiseCanvas(n, blobs, seed) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < blobs; i++) {
    const x = hash2(i, seed) * n, y = hash2(seed, i) * n, r = 2 + hash2(i * 3, seed + 1) ** 3 * n * 0.12, v = hash2(i + 7, seed * 3) > 0.5 ? 255 : 0;
    for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',.18)'); gr.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  return c;
}

// ---------------- Arranque de la escena ----------------
function init3d() {
  const cvs = document.getElementById('view');
  renderer = new THREE.WebGLRenderer({ canvas: cvs, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOWQ ? 1.25 : SETTINGS.q === 'media' ? 1.25 : 1.5));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xcfdbe6, 0.0024);
  camera3 = new THREE.PerspectiveCamera(56, 1, 0.25, 2400);
  camera3.position.set(PLACES.catedral.x * M, 120, PLACES.catedral.y * M + 200);
  hemi = new THREE.HemisphereLight(0xbcd4f0, 0x7a6a52, 0.3);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  sun.castShadow = true;
  const S = LOWQ ? 45 : 80, SM = LOWQ ? 1024 : SETTINGS.q === 'media' ? 2048 : 4096;
  sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 500 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  headSpot = new THREE.SpotLight(0xfff2d0, 0, 45, 0.36, 0.6, 1.6);
  scene.add(headSpot, headSpot.target);
  buildSky();
  buildGroundBase();
  buildBuildings();
  buildFences();
  buildTrees();
  buildLamps();
  buildZones();
  buildFx();
  bizInit();
  initPost();
  resize3d();
}
function resize3d() {
  if (!renderer) return;
  renderer.setSize(W, H, false);
  camera3.aspect = W / Math.max(1, H); camera3.updateProjectionMatrix();
  if (post) {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.rt.setSize(s.x, s.y);
    post.a.setSize(s.x >> 1, s.y >> 1); post.b.setSize(s.x >> 1, s.y >> 1);
    post.c.setSize(s.x >> 2, s.y >> 2); post.d.setSize(s.x >> 2, s.y >> 2);
  }
}

// ---------------- Posproceso: brillo, gradación de color y viñeta ----------------
function initPost() {
  if (LOWQ || !renderer.capabilities.isWebGL2) return;
  const hf = { type: THREE.HalfFloatType };
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mat = (fs, uni) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false });
  post = {
    rt: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
    a: new THREE.WebGLRenderTarget(1, 1, hf), b: new THREE.WebGLRenderTarget(1, 1, hf),
    c: new THREE.WebGLRenderTarget(1, 1, hf), d: new THREE.WebGLRenderTarget(1, 1, hf),
    scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  };
  post.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  post.quad.frustumCulled = false; post.scene.add(post.quad);
  post.bright = mat('uniform sampler2D tex; uniform float thr; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(thr, thr * 2.5, l), 1.0); }', { tex: { value: null }, thr: { value: 1 } });
  post.blur = mat(`uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tex, vUv).rgb * 0.227;
      c += (texture2D(tex, vUv + dir * 1.385).rgb + texture2D(tex, vUv - dir * 1.385).rgb) * 0.316;
      c += (texture2D(tex, vUv + dir * 3.231).rgb + texture2D(tex, vUv - dir * 3.231).rgb) * 0.07;
      gl_FragColor = vec4(c, 1.0); }`, { tex: { value: null }, dir: { value: new THREE.Vector2() } });
  post.final = mat(`uniform sampler2D tex; uniform sampler2D b1; uniform sampler2D b2; uniform float exposure; uniform float bloom; uniform float warm; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec3 c = texture2D(tex, vUv).rgb;
      c += (texture2D(b1, vUv).rgb * 0.6 + texture2D(b2, vUv).rgb * 0.9) * bloom;
      c *= exposure;
      c *= vec3(1.0 + warm * 0.06, 1.0 + warm * 0.01, 1.0 - warm * 0.07);
      c = aces(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = clamp(mix(vec3(l), c, 1.12), 0.0, 1.0);
      c = c * c * (3.0 - 2.0 * c) * 0.22 + c * 0.78;
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.55;
      c = toSRGB(clamp(c, 0.0, 1.0));
      c += (fract(sin(dot(vUv * 731.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0); }`, { tex: { value: null }, b1: { value: null }, b2: { value: null }, exposure: { value: 1 }, bloom: { value: 0.6 }, warm: { value: 0 } });
  renderer.toneMapping = THREE.NoToneMapping;
}
function pass(m, target) { post.quad.material = m; renderer.setRenderTarget(target); renderer.render(post.scene, post.cam); }
function renderFrame() {
  if (!post) { renderer.toneMappingExposure = env3.exposure; renderer.setRenderTarget(null); renderer.render(scene, camera3); return; }
  renderer.setRenderTarget(post.rt); renderer.render(scene, camera3);
  post.bright.uniforms.tex.value = post.rt.texture; post.bright.uniforms.thr.value = 1.1 / env3.exposure; pass(post.bright, post.a);
  const bl = (src, tmp, w, h) => {
    post.blur.uniforms.tex.value = src.texture; post.blur.uniforms.dir.value.set(1 / w, 0); pass(post.blur, tmp);
    post.blur.uniforms.tex.value = tmp.texture; post.blur.uniforms.dir.value.set(0, 1 / h); pass(post.blur, src);
  };
  bl(post.a, post.b, post.a.width, post.a.height);
  post.blur.uniforms.tex.value = post.a.texture; post.blur.uniforms.dir.value.set(0, 0); pass(post.blur, post.c);
  bl(post.c, post.d, post.c.width, post.c.height); bl(post.c, post.d, post.c.width, post.c.height);
  const f = post.final.uniforms;
  f.tex.value = post.rt.texture; f.b1.value = post.a.texture; f.b2.value = post.c.texture;
  f.exposure.value = env3.exposure; f.bloom.value = 0.35 + env3.night * 0.45; f.warm.value = env3.gold;
  pass(post.final, null);
}

// ---------------- Cielo con nubes, montañas y luz ----------------
function buildSky() {
  skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 }, time: { value: 0 }, cloudC: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunC; uniform vec3 sunD; uniform vec3 cloudC; uniform float night; uniform float time; varying vec3 vDir;
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nse(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * nse(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.5));
        col = mix(col, hor * 0.8, clamp(-h * 5.0, 0.0, 1.0));
        vec3 sd = normalize(sunD);
        float s = max(dot(d, sd), 0.0);
        col += sunC * (pow(s, 1800.0) * 40.0 + pow(s, 80.0) * 0.5 + pow(s, 6.0) * 0.22);
        if (night > 0.01 && h > 0.02) { vec3 q = floor(d * 380.0); float n = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); col += vec3(step(0.9975, n)) * night * 1.4 * h; }
        if (h > 0.0) {
          vec2 cp = d.xz / (h + 0.12) * 1.6 + vec2(time * 0.004, time * 0.0015);
          float cl = fbm(cp), cov = smoothstep(0.5, 0.82, cl) * smoothstep(0.0, 0.18, h);
          float thick = smoothstep(0.55, 1.0, cl);
          vec3 cc = cloudC * (1.0 - thick * 0.35) + sunC * pow(s, 5.0) * 0.6;
          col = mix(col, cc, cov * 0.9);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false; sky.name = 'sky';
  scene.add(sky);
  // Sierra de Guara y Pirineo al norte, campos de la Hoya al sur
  const N = 240, pos = [], col = [], R0 = 1700;
  const ring = (R, amp, base, snow, phase) => {
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU, north = Math.max(0, -Math.sin(a)), x = Math.cos(a), z = Math.sin(a);
      let h = base + amp * north * north * (0.55 + 0.45 * Math.sin(a * 7 + phase) * Math.sin(a * 3.3 + phase * 2) + 0.25 * Math.sin(a * 23 + phase));
      h = Math.max(h, base * 0.5 + 6 * Math.sin(a * 13 + phase));
      pos.push(x * R, -40, z * R, x * R, h, z * R);
      const sn = snow && h > base + amp * 0.62 ? 1 : 0;
      col.push(0.55, 0.6, 0.68, sn ? 1.25 : 0.82, sn ? 1.28 : 0.88, sn ? 1.35 : 0.98);
    }
  };
  ring(R0 + 300, 260, 40, true, 1.7); ring(R0, 150, 22, false, 0.3);
  const idx = [];
  for (let r = 0; r < 2; r++) { const o = r * (N + 1) * 2; for (let i = 0; i < N; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  mountains = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  mountains.frustumCulled = false; mountains.renderOrder = -9;
  scene.add(mountains);
  // Escena reducida (cielo y suelo) de la que salen la luz ambiente y los reflejos
  pmrem = new THREE.PMREMGenerator(renderer);
  envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
  const eg = new THREE.CircleGeometry(60, 24); eg.rotateX(-Math.PI / 2);
  envGround = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: '#6b604f' }));
  envGround.position.y = -2; envScene.add(envGround);
}

function C3(h) { return new THREE.Color(h); }
const SKY = {
  top: [C3('#2f6fc4'), C3('#3d5e99'), C3('#040815')],
  hor: [C3('#c4d9ec'), C3('#f2a066'), C3('#151d33')],
};
function updateSky() {
  const h = game.hour, f = (h - 6.4) / 14.2, el = Math.sin(Math.PI * clamp(f, -0.15, 1.15));
  const day = smooth(-0.08, 0.2, el), gold = 1 - smooth(0.05, 0.5, el);
  env3.day = day; env3.gold = gold * day; env3.night = darkness(h) / 0.66;
  const sd = env3.sunDir.set(Math.cos(Math.PI * f), Math.max(el, 0.04) * 1.15, 0.5 + 0.25 * el).normalize();
  const top = CL.copy(SKY.top[0]).lerp(SKY.top[1], gold).lerp(SKY.top[2], 1 - day);
  const hor = CL2.copy(SKY.hor[0]).lerp(SKY.hor[1], gold).lerp(SKY.hor[2], 1 - day);
  const u = skyMat.uniforms;
  u.top.value.copy(top); u.hor.value.copy(hor); u.sunD.value.copy(sd);
  u.sunC.value.setRGB(1, 0.78 - gold * 0.32, 0.55 - gold * 0.33).multiplyScalar(day);
  u.night.value = 1 - day; u.time.value = game.time;
  u.cloudC.value.setRGB(1, 0.97 - gold * 0.25, 0.94 - gold * 0.4).multiplyScalar(0.12 + 0.95 * day).lerp(hor, 0.25);
  scene.fog.color.copy(hor);
  scene.fog.density = 0.0021 + (1 - day) * 0.0008;
  mountains.material.color.copy(hor).multiplyScalar(0.92).lerp(top, 0.15);
  if (day > 0.02) {
    sun.intensity = 2.4 * day;
    sun.color.setRGB(1, 0.92 - gold * 0.3, 0.8 - gold * 0.45);
    V.copy(sd);
  } else {
    sun.intensity = 0.35; sun.color.set('#8ea7e0'); V.set(-0.35, 0.85, -0.4).normalize();
  }
  hemi.color.copy(top).lerp(CL.set('#ffffff'), 0.35);
  hemi.groundColor.set('#6e5c44');
  hemi.intensity = 0.2 + 0.1 * (1 - day);
  env3.exposure = (post ? 0.82 : 0.85) + (1 - day) * 0.4;
  // la luz del entorno se recalcula cuando cambia la hora
  if (Math.abs(h - envHour) > 0.2 || envHour < 0) {
    envHour = h;
    envGround.material.color.set('#6b604f').multiplyScalar(0.15 + 0.85 * day);
    const rt = pmrem.fromScene(envScene, 0, 0.1, 200);
    if (scene.environment) scene.environment.dispose();
    scene.environment = rt.texture;
  }
  return V;
}

// ---------------- Terreno ----------------
const CHM = 256, CHP = CHM * PXM, CHNX = Math.ceil(WORLD_W / CHP), CHNY = Math.ceil(WORLD_H / CHP);
const CHRES = LOWQ ? 512 : 1024, CH_RAD = LOWQ ? 220 : 340, CH_MAX = LOWQ ? 14 : 26;
const chunks = new Map();
let maxAniso = 1, detailTex = null;
// el suelo lleva un "ruido" de detalle a escala de metros para que el asfalto y la tierra no se vean lisos
function groundMat(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0, envMapIntensity: 0.22 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.detail = { value: detailTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D detail; varying vec3 vWP;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat dn = texture2D(detail, vWP.xz * 0.31).r * 0.6 + texture2D(detail, vWP.xz * 0.043).g * 0.4;\ndiffuseColor.rgb *= 0.72 + dn * 0.56;');
  };
  return m;
}
// Malla de terreno con las alturas reales y normales calculadas de la pendiente (sin costuras entre trozos)
function terrainGeo(cx, cz, sx, sz, nx, nz, drop) {
  const g = new THREE.PlaneGeometry(sx, sz, nx, nz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, z = p.getZ(i) + cz;
    p.setY(i, groundM(x, z) - (drop || 0));
    const dx = groundM(x + 3, z) - groundM(x - 3, z), dz = groundM(x, z + 3) - groundM(x, z - 3);
    V.set(-dx / 6, 1, -dz / 6).normalize(); nr.setXYZ(i, V.x, V.y, V.z);
  }
  g.computeBoundingSphere();
  return g;
}
function buildGroundBase() {
  maxAniso = renderer.capabilities.getMaxAnisotropy();
  detailTex = new THREE.CanvasTexture(noiseCanvas(256, 900, 5));
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  const BW = LOWQ ? 2048 : 4096, k = BW / WORLD_W, BH = Math.round(WORLD_H * k);
  const tex = canvasTex(BW, BH, (g) => { g.setTransform(k, 0, 0, k, 0, 0); paintGround(g, { l: 0, t: 0, r: WORLD_W, b: WORLD_H }, false); });
  tex.anisotropy = maxAniso;
  const geo = terrainGeo(WORLD_W * M / 2, WORLD_H * M / 2, WORLD_W * M, WORLD_H * M, LOWQ ? 110 : 220, LOWQ ? 100 : 200, 0.25);
  const bm = groundMat(tex); bm.polygonOffset = true; bm.polygonOffsetFactor = 2; bm.polygonOffsetUnits = 2;
  const base = new THREE.Mesh(geo, bm);
  base.position.set(WORLD_W * M / 2, 0, WORLD_H * M / 2); base.receiveShadow = true;
  scene.add(base);
  const outGeo = terrainGeo(WORLD_W * M / 2, WORLD_H * M / 2, 12000, 12000, 120, 120, 2.5);
  const out = new THREE.Mesh(outGeo, new THREE.MeshStandardMaterial({ color: '#b2a46c', roughness: 1 }));
  out.position.set(WORLD_W * M / 2, 0, WORLD_H * M / 2);
  scene.add(out);
}
function updateChunks(fx, fz) {
  let best = -1, bd = Infinity;
  const cx0 = Math.floor(fx / CHM), cz0 = Math.floor(fz / CHM), rr2 = Math.ceil(CH_RAD / CHM) + 1;
  for (let cz = cz0 - rr2; cz <= cz0 + rr2; cz++) for (let cx = cx0 - rr2; cx <= cx0 + rr2; cx++) {
    if (cx < 0 || cz < 0 || cx >= CHNX || cz >= CHNY) continue;
    const k = cz * CHNX + cx;
    const dx = Math.max(0, Math.abs(fx - (cx + 0.5) * CHM) - CHM / 2), dz = Math.max(0, Math.abs(fz - (cz + 0.5) * CHM) - CHM / 2), d = Math.hypot(dx, dz);
    const ch = chunks.get(k);
    if (ch) { ch.d = d; continue; }
    if (d < CH_RAD && d < bd) { bd = d; best = k; }
  }
  if (best >= 0) {
    const cx = best % CHNX, cz = Math.floor(best / CHNX), s = CHRES / CHP;
    const tex = canvasTex(CHRES, CHRES, (g) => { g.setTransform(s, 0, 0, s, -cx * CHP * s, -cz * CHP * s); paintGround(g, { l: cx * CHP, t: cz * CHP, r: (cx + 1) * CHP, b: (cz + 1) * CHP }, true); });
    tex.anisotropy = maxAniso;
    const mesh = new THREE.Mesh(terrainGeo((cx + 0.5) * CHM, (cz + 0.5) * CHM, CHM, CHM, 32, 32, 0), groundMat(tex));
    mesh.position.set((cx + 0.5) * CHM, 0, (cz + 0.5) * CHM); mesh.receiveShadow = true;
    scene.add(mesh);
    chunks.set(best, { mesh, d: bd });
  }
  if (chunks.size > CH_MAX) {
    let far = -1, fd = -1;
    for (const [k, c] of chunks) if (c.d > fd) { fd = c.d; far = k; }
    const c = chunks.get(far);
    if (c.d > CH_RAD) { scene.remove(c.mesh); c.mesh.material.map.dispose(); c.mesh.material.dispose(); c.mesh.geometry.dispose(); chunks.delete(far); }
  }
}

// ---------------- Edificios ----------------
const FACADE = ['#e8dcc2', '#d9c6a0', '#cfae84', '#e6d2b3', '#c98f6a', '#b8836a', '#efe6d6', '#d8b58e', '#bfa384', '#a9745a', '#e2c9a6', '#c4b6a0', '#d7cfc4', '#b9a58c'];
const KIND_COL = { church: '#cfa66b', hospital: '#e4e7ea', police: '#8d9caa', industrial: '#b4b8bb', station: '#a5b4bf', sport: '#c3c9cf', bull: '#d9bb8c', school: '#c98f6a' };
const TERRA = ['#b0603f', '#bc6b45', '#a2553a', '#c4774f', '#a8673f'];
const BAY = 3.6, FLOOR = 3.15, SHOP_H = 4.2, SHOP_BAY = 4.6;
let wallMat = null, shopMat = null, roofTileMat = null, roofFlatMat = null, trimMat = null;
const bldBlocks = [];
// Fachada: 8 huecos × 8 plantas por textura; cada columna tiene un tipo (ventana, balcón, ventana con persiana)
function facadeMaterial() {
  const S = LOWQ ? 64 : 128, N = 8, k = S / 128;
  const L = layered(S * N, S * N, (g) => {
    g.col.fillStyle = '#efeadf'; g.col.fillRect(0, 0, S * N, S * N);
    g.hgt.fillStyle = '#8c8c8c'; g.hgt.fillRect(0, 0, S * N, S * N);
    g.rough.fillStyle = 'rgb(0,225,0)'; g.rough.fillRect(0, 0, S * N, S * N);
    const R = (c, x, y, w, h, col) => { g[c].fillStyle = col; g[c].fillRect(x * k, y * k, w * k, h * k); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * 128, y = j * 128, r = hash2(i * 7 + 3, j * 13 + 1), type = (hash2(i, 99) * 3) | 0;
      const X = (v) => x + v, Y = (v) => y + v;
      // revoque con manchas y la línea de forjado de cada planta
      R('col', X(0), Y(0), 128, 128, 'rgba(0,0,0,' + (0.02 + r * 0.05) + ')');
      R('col', X(0), Y(120), 128, 8, 'rgba(255,255,255,.35)'); R('hgt', X(0), Y(120), 128, 8, '#a8a8a8');
      R('col', X(0), Y(127), 128, 1, 'rgba(0,0,0,.25)');
      const ww = type === 1 ? 46 : 42, wh = type === 1 ? 94 : 62, wx = 64 - ww / 2, wy = type === 1 ? 18 : 26;
      // marco y jamba
      R('col', X(wx - 6), Y(wy - 6), ww + 12, wh + 10, '#e4ddcd'); R('hgt', X(wx - 6), Y(wy - 6), ww + 12, wh + 10, '#b4b4b4');
      // cristal hundido y brillante
      R('col', X(wx), Y(wy), ww, wh, '#141b22'); R('hgt', X(wx), Y(wy), ww, wh, '#303030'); R('rough', X(wx), Y(wy), ww, wh, 'rgb(0,18,0)');
      R('col', X(wx + ww / 2 - 1.5), Y(wy), 3, wh, '#d9d2c4'); R('hgt', X(wx + ww / 2 - 1.5), Y(wy), 3, wh, '#7a7a7a'); R('rough', X(wx + ww / 2 - 1.5), Y(wy), 3, wh, 'rgb(0,200,0)');
      R('col', X(wx), Y(wy + wh * 0.4), ww, 3, '#d9d2c4'); R('hgt', X(wx), Y(wy + wh * 0.4), ww, 3, '#7a7a7a');
      // persiana enrollable o contraventanas
      const shut = hash2(i + j * 5, 41);
      if (shut > 0.45) {
        const sh = Math.min(wh, wh * (shut - 0.4) * 1.4);
        R('col', X(wx), Y(wy), ww, sh, type === 2 ? '#3f5a3a' : '#7a705f'); R('hgt', X(wx), Y(wy), ww, sh, '#5a5a5a'); R('rough', X(wx), Y(wy), ww, sh, 'rgb(0,190,0)');
        for (let q = 0; q < sh; q += 5) R('col', X(wx), Y(wy + q), ww, 1, 'rgba(0,0,0,.25)');
      }
      // alféizar
      R('col', X(wx - 8), Y(wy + wh + 2), ww + 16, 6, '#f3efe6'); R('hgt', X(wx - 8), Y(wy + wh + 2), ww + 16, 6, '#e6e6e6'); R('col', X(wx - 8), Y(wy + wh + 8), ww + 16, 4, 'rgba(0,0,0,.28)');
      if (type === 1) {
        // balcón con barandilla de hierro y su sombra
        R('col', X(wx - 16), Y(wy + wh - 2), ww + 32, 8, '#d8d0c0'); R('hgt', X(wx - 16), Y(wy + wh - 2), ww + 32, 8, '#ffffff');
        R('col', X(wx - 16), Y(wy + wh + 6), ww + 32, 8, 'rgba(0,0,0,.35)');
        R('col', X(wx - 16), Y(wy + wh - 40), ww + 32, 3, '#1d1d1f'); R('hgt', X(wx - 16), Y(wy + wh - 40), ww + 32, 3, '#e0e0e0'); R('rough', X(wx - 16), Y(wy + wh - 40), ww + 32, 3, 'rgb(0,120,0)');
        for (let q = 0; q <= ww + 32; q += 7) { R('col', X(wx - 16 + q), Y(wy + wh - 40), 2, 38, '#1d1d1f'); R('hgt', X(wx - 16 + q), Y(wy + wh - 40), 2, 38, '#d0d0d0'); }
      }
      // ventanas encendidas por la noche (más o menos tapadas por la persiana)
      if (r < 0.38) {
        const lit = ['#ffcf7a', '#ffe0a8', '#ffbd5c', '#d8e8ff', '#ffb066'][(r * 37 | 0) % 5];
        const sh = shut > 0.45 ? Math.min(wh, wh * (shut - 0.4) * 1.4) : 0;
        if (sh < wh - 6) R('em', X(wx), Y(wy + sh), ww, wh - sh, lit);
      }
    }
  });
  const map = texFrom(L.col, true), em = texFrom(L.em, true), rough = texFrom(L.rough), nrm = normalFromHeight(L.hgt, 5 * k);
  for (const t of [map, em, rough, nrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; }
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughnessMap: rough, roughness: 1, metalness: 0, normalMap: nrm, emissiveMap: em, emissive: new THREE.Color('#ffd49a'), emissiveIntensity: 0, envMapIntensity: 0.9 });
}
// Planta baja: 8 locales (escaparates, portales, cocheras) con rótulos y zócalo de piedra
function shopMaterial() {
  const S = LOWQ ? 64 : 128, k = S / 128;
  const L = layered(S * 8, S, (g) => {
    g.col.fillStyle = '#e6e0d2'; g.col.fillRect(0, 0, S * 8, S);
    g.hgt.fillStyle = '#8c8c8c'; g.hgt.fillRect(0, 0, S * 8, S);
    g.rough.fillStyle = 'rgb(0,220,0)'; g.rough.fillRect(0, 0, S * 8, S);
    const R = (c, x, y, w, h, col) => { g[c].fillStyle = col; g[c].fillRect(x * k, y * k, w * k, h * k); };
    const SIGN = ['#2f5d8a', '#9b2d2d', '#2f6f4f', '#c79a2b', '#5b3b72', '#1f1f1f', '#c4552c'];
    for (let i = 0; i < 8; i++) {
      const x = i * 128, type = [0, 1, 0, 2, 0, 3, 1, 0][i], r = hash2(i, 61);
      R('col', x, 112, 128, 16, '#9d968a'); R('hgt', x, 112, 128, 16, '#a0a0a0'); R('col', x, 111, 128, 1, 'rgba(0,0,0,.3)');
      R('col', x + 126, 0, 2, 128, 'rgba(0,0,0,.18)');
      if (type === 0) {
        // escaparate con rótulo
        const sc = SIGN[(r * SIGN.length) | 0];
        R('col', x + 8, 10, 112, 18, sc); R('hgt', x + 8, 10, 112, 18, '#c8c8c8');
        R('col', x + 18, 16, 92 * (0.4 + r * 0.5), 6, 'rgba(255,255,255,.85)');
        R('col', x + 10, 32, 108, 80, '#3a3f45'); R('hgt', x + 10, 32, 108, 80, '#b0b0b0');
        R('col', x + 14, 36, 100, 74, '#10161c'); R('hgt', x + 14, 36, 100, 74, '#2a2a2a'); R('rough', x + 14, 36, 100, 74, 'rgb(0,14,0)');
        R('col', x + 62, 36, 4, 74, '#3a3f45'); R('rough', x + 62, 36, 4, 74, 'rgb(0,90,0)');
        R('em', x + 14, 36, 100, 74, ['#ffe7b8', '#fff4dc', '#ffd9a0'][i % 3]); R('em', x + 8, 10, 112, 18, sc);
      } else if (type === 1) {
        // portal de madera
        R('col', x + 40, 22, 48, 90, '#e9e2d4'); R('hgt', x + 40, 22, 48, 90, '#b8b8b8');
        R('col', x + 46, 28, 36, 84, '#5a3a24'); R('hgt', x + 46, 28, 36, 84, '#4a4a4a'); R('rough', x + 46, 28, 36, 84, 'rgb(0,150,0)');
        R('col', x + 63, 28, 2, 84, '#3a2414');
        R('em', x + 50, 32, 28, 16, '#ffd08a');
      } else if (type === 2) {
        // cochera de chapa
        R('col', x + 14, 30, 100, 82, '#8d9196'); R('hgt', x + 14, 30, 100, 82, '#6a6a6a'); R('rough', x + 14, 30, 100, 82, 'rgb(0,120,0)');
        for (let q = 30; q < 112; q += 6) { R('col', x + 14, q, 100, 2, 'rgba(0,0,0,.22)'); R('hgt', x + 14, q, 100, 2, '#555'); }
      } else {
        // bar con toldo
        R('col', x + 6, 18, 116, 16, '#2f6f4f'); R('hgt', x + 6, 18, 116, 16, '#e0e0e0');
        for (let q = 6; q < 122; q += 12) R('col', x + q, 18, 6, 16, '#f0ece0');
        R('col', x + 6, 34, 116, 8, 'rgba(0,0,0,.35)');
        R('col', x + 12, 40, 104, 72, '#14191e'); R('rough', x + 12, 40, 104, 72, 'rgb(0,16,0)'); R('hgt', x + 12, 40, 104, 72, '#2a2a2a');
        R('em', x + 12, 40, 104, 72, '#ffc874');
      }
    }
  });
  const map = texFrom(L.col, true), em = texFrom(L.em, true), rough = texFrom(L.rough), nrm = normalFromHeight(L.hgt, 5 * k);
  for (const t of [map, em, rough, nrm]) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = maxAniso; }
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughnessMap: rough, roughness: 1, normalMap: nrm, emissiveMap: em, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, envMapIntensity: 0.9 });
}
function roofMaterials() {
  const S = LOWQ ? 128 : 256;
  // teja árabe: filas de canales con relieve
  const L = layered(S, S, (g) => {
    g.col.fillStyle = '#d9d4cc'; g.col.fillRect(0, 0, S, S);
    g.rough.fillStyle = 'rgb(0,210,0)'; g.rough.fillRect(0, 0, S, S);
    const rows = 8, cols = 10, rh = S / rows, cw = S / cols;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * cw, y = j * rh, v = 0.85 + hash2(i, j + 3) * 0.3;
      const gr = g.hgt.createLinearGradient(x, 0, x + cw, 0);
      gr.addColorStop(0, '#202020'); gr.addColorStop(0.5, '#f0f0f0'); gr.addColorStop(1, '#202020');
      g.hgt.fillStyle = gr; g.hgt.fillRect(x, y, cw, rh);
      g.col.fillStyle = 'rgb(' + Math.min(255, 255 * v | 0) + ',' + Math.min(255, 245 * v | 0) + ',' + Math.min(255, 235 * v | 0) + ')'; g.col.fillRect(x + 1, y, cw - 2, rh);
      g.col.fillStyle = 'rgba(0,0,0,.35)'; g.col.fillRect(x, y + rh - 3, cw, 3);
      g.col.fillStyle = 'rgba(40,40,30,' + hash2(j, i) * 0.25 + ')'; g.col.fillRect(x, y, cw, rh);
    }
  });
  const map = texFrom(L.col, true), nrm = normalFromHeight(L.hgt, 2.5);
  for (const t of [map, nrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; }
  roofTileMat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  const fm = new THREE.CanvasTexture(noiseCanvas(256, 1400, 11)); fm.wrapS = fm.wrapT = THREE.RepeatWrapping;
  roofFlatMat = new THREE.MeshStandardMaterial({ map: fm, vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 });
  trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.6 });
}
function bldHeight(b, i, cx, cy, area) {
  if (b.h) return b.h;
  const r = hash2(i, 11), d = dist(cx, cy, CITY.x, CITY.y) * M;
  switch (b.kind) {
    case 'church': return 15 + r * 8;
    case 'industrial': return 6 + r * 4;
    case 'hospital': return 16 + r * 8;
    case 'police': return 12 + r * 6;
    case 'school': return 8 + r * 5;
    case 'station': return 8 + r * 3;
    case 'sport': return 11 + r * 5;
    case 'bull': return 10;
    case 'public': return 10 + r * 9;
  }
  if (area < 45) return 4 + r * 3;
  if (d < 700) return SHOP_H + 2 * FLOOR + Math.floor(r * 3) * FLOOR + 0.6;
  if (d < 1500) return SHOP_H + FLOOR + Math.floor(r * 5) * FLOOR + 0.6;
  return 3.2 + Math.floor(r * 3) * 3;
}
function buildBuildings() {
  wallMat = facadeMaterial(); shopMat = shopMaterial(); roofMaterials();
  const BL = 512 * PXM, NBX = Math.ceil(WORLD_W / BL);
  const blocks = new Map();
  const newBuf = () => ({ p: [], n: [], u: [], c: [] });
  const blk = (k) => { let b = blocks.get(k); if (!b) { b = { wall: newBuf(), shop: newBuf(), tile: newBuf(), flat: newBuf(), trim: newBuf() }; blocks.set(k, b); } return b; };
  // añade un triángulo con normal plana, orientado según la normal deseada
  const tri = (B, a, b, c, col, want) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (want && nx * want[0] + ny * want[1] + nz * want[2] < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const q of [a, b, c]) { B.p.push(q[0], q[1], q[2]); B.n.push(nx / l, ny / l, nz / l); B.u.push(q[3] || 0, q[4] || 0); B.c.push(col.r, col.g, col.b); }
  };
  const quad = (B, a, b, c, d, col, want) => { tri(B, a, b, c, col, want); tri(B, a, c, d, col, want); };
  const items = IX.blds.items, up = [0, 1, 0], down = [0, -1, 0];
  const wc = new THREE.Color(), sc = new THREE.Color(), rc = new THREE.Color(), lc = new THREE.Color(), dc2 = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    const b = items[i], p = b.pts, n = p.length / 2;
    if (b.custom) continue; // monumento hecho a medida (src/monuments.js)
    let area = 0, cx = 0, cy = 0;
    for (let j = 0; j < n; j++) { const k = (j + 1) % n; area += p[j * 2] * p[k * 2 + 1] - p[k * 2] * p[j * 2 + 1]; cx += p[j * 2]; cy += p[j * 2 + 1]; }
    area /= 2; cx /= n; cy /= n;
    const am = Math.abs(area) * M * M, h = bldHeight(b, i, cx, cy, am), sgn = area > 0 ? 1 : -1;
    b.hm = h;
    const B = blk(Math.floor(cy / BL) * NBX + Math.floor(cx / BL));
    const dc = dist(cx, cy, CITY.x, CITY.y) * M, old = dc < 700;
    wc.set(KIND_COL[b.kind] || FACADE[(hash2(i, 5) * FACADE.length) | 0]);
    sc.copy(wc).lerp(CL.set('#ffffff'), 0.55);
    lc.copy(wc).lerp(CL.set('#ffffff'), 0.4);
    dc2.copy(lc).multiplyScalar(0.7);
    const plain = b.kind === 'church' || b.kind === 'bull' || b.kind === 'industrial' || b.kind === 'sport';
    const shops = !plain && (b.kind === 'house' || b.kind === 'public') && dc < 1300 && h > SHOP_H + FLOOR && am > 60;
    const g0 = shops ? SHOP_H : 0;
    const u0 = Math.floor(hash2(i, 9) * 8) / 8, su0 = Math.floor(hash2(i, 19) * 8) / 8, vy0 = Math.floor(hash2(i, 29) * 8) / 8;
    const tile = (!plain && h < 24 && am < 1600 && (old || (b.kind === 'house' && h < 9 && hash2(i, 77) < 0.7))) || b.kind === 'church';
    const pts = [], nrm = [];
    for (let j = 0; j < n; j++) pts.push([p[j * 2] * M, p[j * 2 + 1] * M]);
    // normales de cada lado y de cada vértice (inglete) para cornisas y aleros
    const en = [];
    for (let j = 0; j < n; j++) {
      const a = pts[j], c = pts[(j + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      en.push([(c[1] - a[1]) / l * sgn, -(c[0] - a[0]) / l * sgn]);
    }
    for (let j = 0; j < n; j++) {
      const e1 = en[(j + n - 1) % n], e2 = en[j];
      let vx = e1[0] + e2[0], vz = e1[1] + e2[1]; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
      const k = 1 / Math.max(0.45, vx * e2[0] + vz * e2[1]);
      nrm.push([vx * k, vz * k]);
    }
    const off = (j, d) => [pts[j][0] + nrm[j][0] * d, pts[j][1] + nrm[j][1] * d];
    // sobre el relieve: cada esquina arranca de su suelo (enterrada medio metro) y la cubierta queda horizontal
    const gy = pts.map((q) => groundM(q[0], q[1])), bot = gy.map((g) => g - 0.6);
    const gavg = gy.reduce((s, g) => s + g, 0) / n, gmax = Math.max(...gy);
    const T = Math.max(gavg + h, gmax + Math.min(h, 2.5));
    const vAt = (y, j) => vy0 + (y - gy[j] - g0) / FLOOR / 8;
    // fachadas
    let run = 0;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, a = pts[j], c = pts[k];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 0.05) continue;
      const want = [en[j][0], 0, en[j][1]];
      const ua = run, ub = run + len; run += len;
      if (plain) {
        // fábrica lisa con hiladas: sillares de la iglesia o paneles de la nave
        const bands = Math.max(1, Math.round((T - gavg) / 3));
        const ya = (q) => lerp(bot[j], T, q / bands), yc = (q) => lerp(bot[k], T, q / bands);
        for (let q = 0; q < bands; q++) { CL.copy(wc).multiplyScalar(q % 2 ? 0.93 : 1); quad(B.trim, [a[0], ya(q), a[1]], [c[0], yc(q), c[1]], [c[0], yc(q + 1), c[1]], [a[0], ya(q + 1), a[1]], CL, want); }
        continue;
      }
      if (g0) {
        const sa = ua / SHOP_BAY / 8 + su0, sb = ub / SHOP_BAY / 8 + su0;
        quad(B.shop, [a[0], bot[j], a[1], sa, 0], [c[0], bot[k], c[1], sb, 0], [c[0], gy[k] + g0, c[1], sb, 1], [a[0], gy[j] + g0, a[1], sa, 1], sc, want);
      }
      const wa = ua / BAY / 8 + u0, wb = ub / BAY / 8 + u0;
      const y0a = g0 ? gy[j] + g0 : bot[j], y0c = g0 ? gy[k] + g0 : bot[k];
      quad(B.wall, [a[0], y0a, a[1], wa, vAt(y0a, j)], [c[0], y0c, c[1], wb, vAt(y0c, k)], [c[0], T, c[1], wb, vAt(T, k)], [a[0], T, a[1], wa, vAt(T, j)], wc, want);
    }
    // cornisa saliente en lo alto (y una imposta sobre los bajos comerciales)
    if (!plain && h > 5) {
      const ledges = [[() => T - 0.35, () => T, 0.32]]; if (g0) ledges.push([(j) => gy[j] + g0 - 0.05, (j) => gy[j] + g0 + 0.2, 0.12]);
      for (const [f0, f1, d] of ledges) for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, A = off(j, d), C = off(k, d), want = [en[j][0], 0, en[j][1]];
        const a0 = f0(j), a1 = f1(j), c0 = f0(k), c1 = f1(k);
        quad(B.trim, [A[0], a0, A[1]], [C[0], c0, C[1]], [C[0], c1, C[1]], [A[0], a1, A[1]], lc, want);
        quad(B.trim, [pts[j][0], a0, pts[j][1]], [pts[k][0], c0, pts[k][1]], [C[0], c0, C[1]], [A[0], a0, A[1]], dc2, down);
        if (!tile) quad(B.trim, [pts[j][0], a1, pts[j][1]], [pts[k][0], c1, pts[k][1]], [C[0], c1, C[1]], [A[0], a1, A[1]], lc, up);
      }
    }
    // tejado
    const ctr = pts.map((q) => new THREE.Vector2(q[0], q[1]));
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(ctr, []); } catch (e) { tris = []; }
    if (tile) {
      // a cuatro aguas con alero: anillo exterior a la altura del muro y anillo interior (cumbrera) más alto
      rc.set(b.kind === 'church' ? '#9c5a3e' : TERRA[(hash2(i, 3) * TERRA.length) | 0]);
      const mx = cx * M, mz = cy * M, rad = Math.sqrt(am / Math.PI), rise = clamp(rad * 0.42, 1.2, 4.5), ins = 0.28;
      const outer = pts.map((_, j) => off(j, 0.45)), inner = pts.map((q) => [mx + (q[0] - mx) * ins, mz + (q[1] - mz) * ins]);
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, A = outer[j], C = outer[k], Ai = inner[j], Ci = inner[k];
        const ex = C[0] - A[0], ez = C[1] - A[1], el = Math.hypot(ex, ez) || 1, dx = ex / el, dz = ez / el;
        const uv = (q, y) => { const t = (q[0] - A[0]) * dx + (q[1] - A[1]) * dz; return [q[0], y, q[1], t / 2.2, Math.hypot(q[0] - A[0] - dx * t, q[1] - A[1] - dz * t, y - T) / 2.2]; };
        quad(B.tile, uv(A, T - 0.15), uv(C, T - 0.15), uv(Ci, T + rise), uv(Ai, T + rise), rc, [en[j][0], 1, en[j][1]]);
      }
      for (const t of tris) {
        const [a, bb, c] = t.map((id) => [inner[id][0], T + rise, inner[id][1], inner[id][0] / 2.2, inner[id][1] / 2.2]);
        tri(B.tile, a, bb, c, rc, up);
      }
    } else {
      rc.set(['#8e8a84', '#9d978e', '#7e7b78', '#a7a196', '#8f8778'][(hash2(i, 4) * 5) | 0]);
      const ft = h > 6 && !plain ? T - 0.2 : T;
      for (const t of tris) {
        const [a, bb, c] = t.map((id) => [pts[id][0], ft, pts[id][1], pts[id][0] / 6, pts[id][1] / 6]);
        tri(B.flat, a, bb, c, rc, up);
      }
      // pretil con su cara interior
      if (h > 6 && !plain) for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, a = pts[j], c = pts[k];
        quad(B.trim, [a[0], ft, a[1]], [c[0], ft, c[1]], [c[0], T + 0.9, c[1]], [a[0], T + 0.9, a[1]], CL.copy(wc).multiplyScalar(0.85), [-en[j][0], 0, -en[j][1]]);
        quad(B.trim, [a[0], T, a[1]], [c[0], T, c[1]], [c[0], T + 0.9, c[1]], [a[0], T + 0.9, a[1]], wc, [en[j][0], 0, en[j][1]]);
      }
    }
  }
  const mk = (buf, mat, c) => {
    if (!buf.p.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buf.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(buf.c, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.userData.c = c;
    scene.add(m); bldBlocks.push(m);
  };
  for (const [k, B] of blocks) {
    const c = [(k % NBX + 0.5) * 512, (Math.floor(k / NBX) + 0.5) * 512];
    mk(B.wall, wallMat, c); mk(B.shop, shopMat, c); mk(B.tile, roofTileMat, c); mk(B.flat, roofFlatMat, c); mk(B.trim, trimMat, c);
  }
  buildMonuments();
}
// Torre de la Catedral (unos 50 m, sobre el lado sur del templo)
// ---------------- Vallas, muros, muralla y setos ----------------
// Siguen el relieve: cada tramo se parte en trozos de 4 m apoyados en el suelo
function buildFences() {
  const BL = 512 * PXM, NBX = Math.ceil(WORLD_W / BL), blocks = new Map();
  const nb = () => ({ p: [], n: [], u: [], c: [] });
  const blk = (k) => { let b = blocks.get(k); if (!b) { b = { mesh: nb(), solid: nb() }; blocks.set(k, b); } return b; };
  const vtx = (B, q, n, col) => { B.p.push(q[0], q[1], q[2]); B.n.push(n[0], n[1], n[2]); B.u.push(q[3], q[4]); B.c.push(col.r, col.g, col.b); };
  const quad = (B, a, b, c, d, n, col) => { for (const q of [a, b, c, a, c, d]) vtx(B, q, n, col); };
  // caja orientada a lo largo de un tramo (de x0,z0 a x1,z1), de y0 a y1 en cada extremo
  const slab = (B, x0, z0, x1, z1, ya0, ya1, yb0, yb1, th, col, top, ends) => {
    const L = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = uz, nz = -ux, h = th / 2;
    const P = (x, y, z, s, u, v) => [x + nx * h * s, y, z + nz * h * s, u, v];
    for (const sd of [1, -1]) {
      const n = [nx * sd, 0, nz * sd];
      quad(B, P(x0, ya0, z0, sd, 0, ya0 / 3), P(x1, yb0, z1, sd, L / 3, yb0 / 3), P(x1, yb1, z1, sd, L / 3, yb1 / 3), P(x0, ya1, z0, sd, 0, ya1 / 3), n, col);
    }
    if (top) quad(B, P(x0, ya1, z0, -1, 0, 0), P(x1, yb1, z1, -1, L / 3, 0), P(x1, yb1, z1, 1, L / 3, th / 3), P(x0, ya1, z0, 1, 0, th / 3), [0, 1, 0], top);
    if (ends) for (const [x, z, y0, y1, s] of [[x0, z0, ya0, ya1, -1], [x1, z1, yb0, yb1, 1]]) quad(B, [x + nx * h, y0, z + nz * h, 0, 0], [x - nx * h, y0, z - nz * h, th / 3, 0], [x - nx * h, y1, z - nz * h, th / 3, 1], [x + nx * h, y1, z + nz * h, 0, 1], [ux * s, 0, uz * s], col);
  };
  const cP = new THREE.Color('#4e5852'), cTop = new THREE.Color(), cw = new THREE.Color(), cTmp = new THREE.Color();
  const WALLC = ['#c9bfae', '#b7ab98', '#d2c4a8', '#a99d8b', '#c2b39a'];
  fences.forEach((f, fi) => {
    const pts = [];
    for (let i = 0; i < f.pts.length; i += 2) pts.push([f.pts[i] * M, f.pts[i + 1] * M]);
    const t = f.type, mesh = t === 0 || t === 4;
    const H = t === 4 ? 2.4 : t === 0 ? 1.9 : t === 1 ? 2.1 : t === 2 ? 7.5 : 1.5, TH = t === 1 ? 0.3 : t === 2 ? 1.9 : t === 3 ? 1.0 : 0.06;
    if (t === 1) cw.set(WALLC[(hash2(fi, 3) * WALLC.length) | 0]); else if (t === 2) cw.set('#b59c74'); else if (t === 3) cw.set('#3a6627');
    cTop.copy(cw).multiplyScalar(t === 3 ? 1.15 : 0.9);
    let run = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 4));
      for (let k = 0; k < n; k++) {
        const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
        const g0 = groundM(x0, z0), g1 = groundM(x1, z1), l = L / n;
        const B = blk(Math.floor(z0 * PXM / BL) * NBX + Math.floor(x0 * PXM / BL));
        if (mesh) {
          // malla metálica de doble cara, con tubo superior y postes cada ~3 m
          const nx = (z1 - z0) / l, nz = -(x1 - x0) / l;
          quad(B.mesh, [x0, g0 - 0.1, z0, run, 0], [x1, g1 - 0.1, z1, run + l, 0], [x1, g1 + H, z1, run + l, H], [x0, g0 + H, z0, run, H], [nx, 0, nz], cP);
          slab(B.solid, x0, z0, x1, z1, g0 + H - 0.05, g0 + H + 0.03, g1 + H - 0.05, g1 + H + 0.03, 0.05, cP, cP, false);
          if (!LOWQ && (k % 1 === 0)) slab(B.solid, x0 - (x1 - x0) / l * 0.04, z0 - (z1 - z0) / l * 0.04, x0 + (x1 - x0) / l * 0.04, z0 + (z1 - z0) / l * 0.04, g0 - 0.2, g0 + H + 0.05, g0 - 0.2, g0 + H + 0.05, 0.08, cP, null, true);
        } else {
          CL.copy(cw).multiplyScalar(0.92 + hash2(fi + i, k) * 0.12);
          slab(B.solid, x0, z0, x1, z1, g0 - 0.4, g0 + H, g1 - 0.4, g1 + H, TH, CL, cTop, k === 0 && i === 0 || (k === n - 1 && i === pts.length - 2));
          if (t === 2) {
            // almenas de la muralla
            for (let m = 0.3; m < l - 0.9; m += 2.4) {
              const ta = m / l, tb = (m + 1.2) / l, xa = x0 + (x1 - x0) * ta, za = z0 + (z1 - z0) * ta, xb = x0 + (x1 - x0) * tb, zb = z0 + (z1 - z0) * tb;
              const ya = g0 + (g1 - g0) * ta + H, yb = g0 + (g1 - g0) * tb + H;
              slab(B.solid, xa, za, xb, zb, ya, ya + 1.1, yb, yb + 1.1, 0.8, CL, cTop, true);
            }
          }
          if (t === 1) slab(B.solid, x0, z0, x1, z1, g0 + H, g0 + H + 0.08, g1 + H, g1 + H + 0.08, TH + 0.08, cTmp.set('#d8d0c2'), cTmp, false);
        }
        run += l;
      }
    }
  });
  const meshTex = canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64); g.strokeStyle = '#ffffff'; g.lineWidth = 3;
    for (let o = -64; o < 128; o += 16) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 64, 64); g.stroke(); g.beginPath(); g.moveTo(o + 64, 0); g.lineTo(o, 64); g.stroke(); }
  });
  meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping; meshTex.repeat.set(1 / 0.6, 1 / 0.6);
  const meshMat = new THREE.MeshStandardMaterial({ map: meshTex, color: '#9aa39c', vertexColors: false, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 });
  const solidMat = roofFlatMat.clone(); solidMat.side = THREE.DoubleSide; solidMat.color.setRGB(1.75, 1.75, 1.75);
  for (const [k, B] of blocks) {
    const c = [(k % NBX + 0.5) * 512, (Math.floor(k / NBX) + 0.5) * 512];
    for (const [buf, mat, sh] of [[B.mesh, meshMat, false], [B.solid, solidMat, true]]) {
      if (!buf.p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(buf.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(buf.c, 3));
      const m = new THREE.Mesh(g, mat); m.castShadow = sh; m.receiveShadow = true; m.userData.c = c;
      scene.add(m); bldBlocks.push(m);
    }
  }
}

// ---------------- Rótulos de los negocios reales ----------------
// Se crean al acercarse (cada uno con su textura) y se liberan al alejarse
const BIZ_COL = { Bar: '#7a2e1f', Cafetería: '#5b3a24', Restaurante: '#2f3d2a', 'Comida rápida': '#c4302b', Heladería: '#e66a9a', Panadería: '#b5782b', Pastelería: '#b0587a',
  Farmacia: '#1f8a4c', Banco: '#1f4d8a', Moda: '#1d1d1f', Zapatería: '#3b2b4f', Peluquería: '#6b3a6b', Estética: '#b5718f', Supermercado: '#d0452f', Alimentación: '#2f7a3a',
  Frutería: '#4e8a2a', Carnicería: '#8a1f1f', Estanco: '#7a5b1f', Joyería: '#2b2b2b', Óptica: '#2a5d7a', Hotel: '#1f2f4f', Oficina: '#4a5560', Taller: '#4a4a4a', Concesionario: '#2a3a5a' };
const bizGrid = new Map(), bizObjs = new Map();
let bizT = 0;
function bizInit() {
  business.forEach((b, i) => { const k = Math.floor(b.x / 800) + ',' + Math.floor(b.y / 800); if (!bizGrid.has(k)) bizGrid.set(k, []); bizGrid.get(k).push(i); });
}
function bizSign(b) {
  const w = b.w, pxw = Math.min(1024, Math.round(w * 110)), col = BIZ_COL[b.cat] || '#34404a';
  const tex = canvasTex(pxw, 96, (g, W2, H2) => {
    g.fillStyle = col; g.fillRect(0, 0, W2, H2);
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, W2, 4); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, H2 - 5, W2, 5);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 52; g.font = '800 ' + fs + 'px Archivo, sans-serif';
    while (g.measureText(b.name).width > W2 - 20 && fs > 18) { fs -= 2; g.font = '800 ' + fs + 'px Archivo, sans-serif'; }
    g.fillText(b.name, W2 / 2, 42);
    g.font = '600 20px Archivo, sans-serif'; g.fillStyle = 'rgba(255,255,255,.78)'; g.fillText(b.cat.toUpperCase(), W2 / 2, 78);
  });
  tex.anisotropy = maxAniso;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: 0.55 });
  const grp = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.78, 0.1), [bizEdgeMat, bizEdgeMat, bizEdgeMat, bizEdgeMat, mat, bizEdgeMat]);
  board.castShadow = true; grp.add(board);
  if (b.cat === 'Farmacia') {
    // cruz verde luminosa en bandera, perpendicular a la fachada
    const cross = new THREE.Group();
    const cm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2bff6a').multiplyScalar(2.2) });
    cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.24), cm), new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.7), cm));
    cross.position.set(w / 2 + 0.2, 0.75, 0.55);
    grp.add(cross);
  }
  const gx = b.x * M, gz = b.y * M, cs = Math.cos(b.a), sn = Math.sin(b.a);
  grp.position.set(gx + cs * 0.1, groundPx(b.x, b.y) + SHOP_H - 0.6, gz + sn * 0.1);
  grp.rotation.y = Math.PI / 2 - b.a;
  scene.add(grp);
  return { grp, mat, tex };
}
const bizEdgeMat = new THREE.MeshStandardMaterial({ color: '#2a2c2e', roughness: 0.6, metalness: 0.3 });
function updateBiz(dt) {
  bizT -= dt;
  if (bizT > 0) return;
  bizT = 0.4;
  const cx = camera3.position.x * PXM, cz = camera3.position.z * PXM, R2 = (LOWQ ? 70 : 110) * PXM;
  const want = new Set();
  const k0 = Math.floor(cx / 800), k1 = Math.floor(cz / 800);
  for (let j = k1 - 2; j <= k1 + 2; j++) for (let i = k0 - 2; i <= k0 + 2; i++) for (const bi of bizGrid.get(i + ',' + j) || []) {
    const b = business[bi]; if (Math.abs(b.x - cx) < R2 && Math.abs(b.y - cz) < R2 && dist(b.x, b.y, cx, cz) < R2) want.add(bi);
  }
  for (const [bi, o] of bizObjs) if (!want.has(bi)) { scene.remove(o.grp); o.tex.dispose(); o.mat.dispose(); o.grp.traverse((m) => m.geometry && m.geometry.dispose()); bizObjs.delete(bi); }
  let made = 0;
  for (const bi of want) { if (bizObjs.has(bi)) continue; if (made++ > 12) break; bizObjs.set(bi, bizSign(business[bi])); }
  for (const o of bizObjs.values()) o.mat.emissiveIntensity = env3.night * 0.9;
}

// ---------------- Árboles, farolas y semáforos ----------------
const treeGroups = [];
function buildTrees() {
  const BL = 512 * PXM, NBX = Math.ceil(WORLD_W / BL), groups = new Map();
  for (const t of trees) { const k = Math.floor(t.y / BL) * NBX + Math.floor(t.x / BL); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  // copa de varias masas irregulares, más oscura por debajo
  const K = partsKit();
  const blobs = [[0, 0.1, 0, 1], [0.45, -0.15, 0.2, 0.72], [-0.4, -0.1, -0.25, 0.75], [0.05, 0.45, -0.1, 0.65]];
  for (const [x, y, z, r] of blobs) {
    const g = new THREE.IcosahedronGeometry(r, 1), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const v = V.fromBufferAttribute(a, i), s = 1 + (hash2(Math.round(v.x * 50), Math.round(v.y * 50 + v.z * 30)) - 0.5) * 0.35; a.setXYZ(i, v.x * s, v.y * s, v.z * s); }
    K.geo(g, '#ffffff', tr(x, y, z));
  }
  const crownG = mergeParts(K.P);
  const cc = crownG.attributes.color, cp = crownG.attributes.position;
  for (let i = 0; i < cc.count; i++) { const sh = 0.62 + clamp((cp.getY(i) + 0.8) / 1.6, 0, 1) * 0.45; cc.setXYZ(i, sh, sh, sh); }
  crownG.computeVertexNormals();
  const trunkG = new THREE.CylinderGeometry(0.11, 0.19, 1, 7); trunkG.translate(0, 0.5, 0);
  const crownM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.5 }), trunkM = new THREE.MeshStandardMaterial({ color: '#4f3b2b', roughness: 1 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const greens = ['#3d6f2a', '#4a7f33', '#567f34', '#36642a', '#64903a', '#45742f', '#6b8a3a'].map((c) => new THREE.Color(c));
  for (const [k, list] of groups) {
    const cx = (k % NBX + 0.5) * 512, cz = (Math.floor(k / NBX) + 0.5) * 512;
    const crown = new THREE.InstancedMesh(crownG, crownM, list.length), trunk = new THREE.InstancedMesh(trunkG, trunkM, list.length);
    list.forEach((t, i) => {
      const r = t.r * M * 0.9, th = 2 + r * 0.6, x = t.x * M - cx, z = t.y * M - cz;
      q.setFromAxisAngle(V.set(0, 1, 0), t.c * 6);
      const gy = groundM(t.x * M, t.y * M);
      m4.compose(ps.set(x, gy + th + r * 0.8, z), q, sc.set(r, r * 0.95, r)); crown.setMatrixAt(i, m4);
      m4.compose(ps.set(x, gy - 0.3, z), q, sc.set(1 + r * 0.08, th + r * 0.4, 1 + r * 0.08)); trunk.setMatrixAt(i, m4);
      crown.setColorAt(i, greens[(t.c * greens.length) | 0]);
    });
    for (const m of [crown, trunk]) {
      m.position.set(cx, 0, cz); m.castShadow = true; m.receiveShadow = m === crown;
      m.frustumCulled = false; m.userData.c = [cx, cz]; scene.add(m);
      treeGroups.push(m);
    }
  }
}
let lampHeads = null, lampPools = null, poolMat = null, beamMat = null, tlights = null, tlNodes = [];
function buildLamps() {
  const n = lamps.length, K = partsKit();
  K.cyl(0.09, 6, 0, 3, 0, '#2f3236', 8);
  K.cyl(0.16, 0.6, 0, 0.3, 0, '#2f3236', 8);
  K.box(1.2, 0.07, 0.07, 0.6, 6, 0, '#2f3236');
  const poleG = mergeParts(K.P);
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 }), n);
  lampHeads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: '#d8d6cc' }), n);
  const poolG = new THREE.PlaneGeometry(10, 10); poolG.rotateX(-Math.PI / 2);
  poolMat = new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(255,200,120,1)'], [0.35, 'rgba(255,170,80,.45)'], [1, 'rgba(255,150,60,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  lampPools = new THREE.InstancedMesh(poolG, poolMat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
  lamps.forEach((l, i) => {
    const a = hash2(Math.round(l.x), Math.round(l.y)) * TAU, x = l.x * M, z = l.y * M;
    q.setFromAxisAngle(V.set(0, 1, 0), a);
    const gy = groundM(x, z);
    m4.compose(ps.set(x, gy - 0.2, z), q, one); poles.setMatrixAt(i, m4);
    const hx = x + Math.cos(-a) * 1.15, hz = z + Math.sin(-a) * 1.15, hg = groundM(hx, hz);
    m4.compose(ps.set(hx, gy + 5.9, hz), q, one); lampHeads.setMatrixAt(i, m4);
    const dx = groundM(hx + 3, hz) - groundM(hx - 3, hz), dz = groundM(hx, hz + 3) - groundM(hx, hz - 3);
    tq.setFromUnitVectors(UP, V.set(-dx / 6, 1, -dz / 6).normalize());
    m4.compose(ps.set(hx, hg + 0.08, hz), tq, one); lampPools.setMatrixAt(i, m4);
  });
  for (const m of [poles, lampHeads, lampPools]) { m.frustumCulled = false; scene.add(m); }
  poles.castShadow = true;
  lampPools.renderOrder = 2;
  beamMat = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 256, (g) => { const gr = g.createLinearGradient(0, 256, 0, 0); gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(54, 256); g.lineTo(74, 256); g.lineTo(128, 0); g.lineTo(0, 0); g.closePath(); g.fill(); }),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2,
  });
  // Semáforos en los cruces de las calles principales
  const spots = [];
  nodes.forEach((nd, ni) => {
    const nb = new Set([...nd.out.map((k) => edges[k].b), ...nd.inn.map((k) => edges[k].a)]);
    if (nb.size < 3) return;
    const all = [...nd.out, ...nd.inn].map((k) => edges[k]);
    if (!all.some((e) => e.ci <= 4) || all.some((e) => e.ci === 0)) return;
    for (const e of nd.out) {
      if (spots.length > 600) break;
      const w = e.w * M;
      const x = nd.px * M + e.dx * (w / 2 + 3) - e.dy * (w / 2 + 1.2), z = nd.py * M + e.dy * (w / 2 + 3) + e.dx * (w / 2 + 1.2);
      if (SOLID(tileAtPx(x * PXM, z * PXM))) continue;
      spots.push({ x, z, a: Math.atan2(e.dy, e.dx), ni });
    }
  });
  tlNodes = spots;
  if (!spots.length) return;
  const TK = partsKit();
  TK.cyl(0.07, 3.2, 0, 1.6, 0, '#2a2c2f', 8);
  TK.box(0.3, 0.95, 0.32, 0, 3.4, 0, '#1c1d1f');
  const tpoles = new THREE.InstancedMesh(mergeParts(TK.P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), spots.length);
  tlights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), spots.length * 3);
  spots.forEach((s, i) => {
    q.setFromAxisAngle(V.set(0, 1, 0), -s.a + Math.PI);
    const gy = groundM(s.x, s.z);
    m4.compose(ps.set(s.x, gy - 0.2, s.z), q, one); tpoles.setMatrixAt(i, m4);
    // las luces miran hacia los coches que llegan
    for (let k = 0; k < 3; k++) { m4.compose(ps.set(s.x - Math.cos(s.a) * 0.17, gy + 3.72 - k * 0.3, s.z - Math.sin(s.a) * 0.17), q, one); tlights.setMatrixAt(i * 3 + k, m4); }
  });
  for (const m of [tpoles, tlights]) { m.frustumCulled = false; scene.add(m); }
  tpoles.castShadow = true;
  tlights.setColorAt(0, CL.set('#000'));
}
const TL_ON = [new THREE.Color('#ff2a1a').multiplyScalar(3), new THREE.Color('#ffb21a').multiplyScalar(3), new THREE.Color('#2aff7a').multiplyScalar(3)], TL_OFF = new THREE.Color('#1a1a1a');
let tlTick = -1;
function updateTrafficLights() {
  const t = Math.floor(game.time);
  if (t === tlTick || !tlights) return;
  tlTick = t;
  tlNodes.forEach((s, i) => {
    const ph = (game.time + (s.ni % 7) * 3 + (Math.abs(Math.cos(s.a)) > 0.7 ? 11 : 0)) % 22, st = ph < 10 ? 2 : ph < 12 ? 1 : 0;
    for (let k = 0; k < 3; k++) tlights.setColorAt(i * 3 + k, k === st ? TL_ON[st] : TL_OFF);
  });
  tlights.instanceColor.needsUpdate = true;
}

// ---------------- Zonas, marcadores y recogidas ----------------
function buildZones() {
  for (const z of ZONES) {
    const r = z.r * M;
    const tex = canvasTex(512, 512, (g) => {
      g.translate(256, 256);
      g.fillStyle = z.fill; g.globalAlpha = 0.8; g.beginPath(); g.arc(0, 0, 250, 0, TAU); g.fill();
      g.globalAlpha = 1; g.strokeStyle = z.stroke; g.lineWidth = 14; g.setLineDash([46, 30]); g.beginPath(); g.arc(0, 0, 240, 0, TAU); g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 56px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(z.short, 0, 0);
    });
    const geo = terrainGeo(z.x * M, z.y * M, r * 2, r * 2, 24, 24, -0.06);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.position.set(z.x * M, 0, z.y * M); m.receiveShadow = true;
    scene.add(m);
  }
}
let fx = null;
function buildFx() {
  const ring = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); ring.translate(0, 0.5, 0);
  const glowMat = (col) => new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color(col) }, t: { value: 0 } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 col; uniform float t; varying float vY; void main(){ float a = pow(1.0 - vY, 1.6) * (0.55 + 0.15 * sin(t * 4.0)); gl_FragColor = vec4(col * a * 1.6, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const chev = new THREE.OctahedronGeometry(0.6); chev.scale(1, 1.5, 1);
  const K1 = partsKit(); K1.box(0.6, 0.32, 0.36, 0, 0, 0, '#3f9c5a'); K1.box(0.62, 0.12, 0.38, 0, 0, 0, '#c9f0b4');
  const K2 = partsKit(); K2.box(0.55, 0.55, 0.55, 0, 0, 0, '#ffffff'); K2.box(0.57, 0.38, 0.12, 0, 0, 0, '#d62b2b'); K2.box(0.57, 0.12, 0.38, 0, 0, 0, '#d62b2b');
  const K3 = partsKit(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; K3.geo(new THREE.IcosahedronGeometry(0.22, 0), '#3aa64a', tr(Math.cos(a) * 0.2, 0.55 + (i % 2) * 0.1, Math.sin(a) * 0.2)); } K3.box(0.5, 0.4, 0.5, 0, 0.2, 0, '#8a5a33');
  // armas: en la mano (a lo largo de -y, el brazo) y en el suelo para recoger
  const hand = (fn) => { const K = partsKit(); fn(K); return mergeParts(K.P); };
  const wpnHand = {
    pistola: hand((K) => { K.box(0.04, 0.2, 0.035, 0, -0.07, 0, '#1b1c1e', 3); K.box(0.035, 0.06, 0.1, 0, 0.0, 0.0, '#1b1c1e', 3); }),
    escopeta: hand((K) => { K.cyl(0.022, 0.75, 0, -0.3, 0, '#2a2a2a', 8, null, 3); K.box(0.05, 0.32, 0.06, 0, 0.12, 0, '#6b4424', 0); }),
    bate: hand((K) => { const g = new THREE.CylinderGeometry(0.035, 0.018, 0.85, 10); K.geo(g, '#c99a5b', tr(0, -0.38, 0), 0); }),
    granada: hand((K) => { K.geo(new THREE.SphereGeometry(0.05, 10, 8), '#3d4a2a', tr(0, -0.02, 0), 0); K.box(0.02, 0.04, 0.02, 0, 0.04, 0, '#888', 3); }),
  };
  const flat = (g) => { const c = g.clone(); c.rotateX(Math.PI / 2); c.scale(1.6, 1.6, 1.6); return c; };
  const wpn = { pistola: hand((K) => { K.box(0.36, 0.2, 0.24, 0, 0, 0, '#6b5a2a'); K.box(0.37, 0.06, 0.25, 0, 0.05, 0, '#ffcf2e'); }), escopeta: flat(wpnHand.escopeta), bate: flat(wpnHand.bate), granada: hand((K) => { K.geo(new THREE.SphereGeometry(0.14, 12, 9), '#3d4a2a', tr(0, 0, 0)); K.box(0.06, 0.1, 0.06, 0, 0.14, 0, '#999'); }) };
  const nade = hand((K) => { K.geo(new THREE.SphereGeometry(0.06, 10, 8), '#3d4a2a', tr(0, 0, 0)); });
  const tracerG = new THREE.BufferGeometry(); tracerG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
  const tracers = new THREE.LineSegments(tracerG, new THREE.LineBasicMaterial({ color: new THREE.Color('#fff0a0').multiplyScalar(4), transparent: true, opacity: 0.9 }));
  tracers.frustumCulled = false; scene.add(tracers);
  const NP = 700, pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
  pg.setAttribute('size', new THREE.BufferAttribute(new Float32Array(NP), 1));
  pg.setAttribute('rgba', new THREE.BufferAttribute(new Float32Array(NP * 4), 4));
  const pmat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 500 } },
    vertexShader: 'attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; vC = rgba; }',
    fragmentShader: 'varying vec4 vC; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.15, r)); }',
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(pg, pmat); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
  fx = {
    wpnHand, wpn, nade, ring, glowMat, chev, money: mergeParts(K1.P), health: mergeParts(K2.P), herb: mergeParts(K3.P), tracers, points, pmat,
    pool: [], used: 0, pick: [], pickUsed: 0, mats: {},
    pickMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#222' }),
  };
}
function marker(x, y, r, col, h, chevron, chevY) {
  let o = fx.pool[fx.used];
  if (!o) {
    o = { cyl: new THREE.Mesh(fx.ring, null), chev: new THREE.Mesh(fx.chev, null) };
    o.cyl.renderOrder = 6; o.cyl.frustumCulled = false;
    scene.add(o.cyl, o.chev); fx.pool.push(o);
  }
  fx.used++;
  if (!fx.mats[col]) fx.mats[col] = { glow: fx.glowMat(col), solid: new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.6) }) };
  const m = fx.mats[col]; m.glow.uniforms.t.value = game.time;
  o.cyl.material = m.glow; o.chev.material = m.solid;
  const gy = groundPx(x, y);
  o.cyl.visible = r > 0; o.cyl.position.set(x * M, gy - 0.2, y * M); o.cyl.scale.set(r, h, r);
  o.chev.visible = !!chevron;
  o.chev.position.set(x * M, gy + (chevY || h + 1.2) + Math.sin(game.time * 3) * 0.25, y * M); o.chev.rotation.y = game.time * 2;
}
function pickMesh(geo, x, y, hgt, spin, still) {
  let o = fx.pick[fx.pickUsed];
  if (!o) { o = new THREE.Mesh(geo, fx.pickMat); o.castShadow = true; scene.add(o); fx.pick.push(o); }
  fx.pickUsed++;
  o.geometry = geo; o.visible = true;
  o.position.set(x * M, groundPx(x, y) + hgt + (still ? 0 : Math.sin(game.time * 3 + x) * 0.12), y * M); o.rotation.y = spin ? game.time * 2 + x : 0;
}

// ---------------- Coches ----------------
const paintMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const glassMat = new THREE.MeshStandardMaterial({ color: '#0c1218', roughness: 0.04, metalness: 0.85, envMapIntensity: 1.3 });
const rubberMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1, envMapIntensity: 0.6 });
const CAR_MATS = [paintMat, lightMat, glassMat, rubberMat];
const DEAD_MATS = [rubberMat, rubberMat, rubberMat, rubberMat];
const carGeoCache = new Map(), carObjs = new Map();
// Carrocería a partir del perfil lateral, con pasos de rueda
const SHAPES = {
  compacto: { hf: 0.22, tf: 0.03, rh: 1.47, bh: 0.92, gc: 0.2, wr: 0.31, wb: 0.68, hatch: true },
  berlina: { hf: 0.25, tf: 0.19, rh: 1.45, bh: 0.9, gc: 0.2, wr: 0.33, wb: 0.85 },
  taxi: { hf: 0.25, tf: 0.19, rh: 1.45, bh: 0.9, gc: 0.2, wr: 0.33, wb: 0.85 },
  policia: { hf: 0.25, tf: 0.17, rh: 1.48, bh: 0.92, gc: 0.2, wr: 0.33, wb: 0.85 },
  todoterreno: { hf: 0.2, tf: 0.05, rh: 1.74, bh: 1.08, gc: 0.33, wr: 0.38, wb: 0.8, hatch: true, suv: true },
  deportivo: { hf: 0.33, tf: 0.15, rh: 1.2, bh: 0.78, gc: 0.12, wr: 0.34, wb: 0.85 },
};
function wheelParts(K, x, z, r, w) {
  K.cyl(r, w, x, r, z, '#121212', 18, 'z', 3);
  K.cyl(r * 0.62, w + 0.015, x, r, z, '#b9bdc3', 12, 'z', 0);
  K.cyl(r * 0.22, w + 0.03, x, r, z, '#55595e', 8, 'z', 0);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; K.box(0.045, 0.045, w + 0.022, x + Math.cos(a) * r * 0.36, r + Math.sin(a) * r * 0.36, z, '#8d9196', 0); }
}
function sedanParts(K, L, Wd, s, body) {
  const { hf, tf, rh, bh, gc, wr, wb } = s;
  const arch = (xc, pts) => { const ar = wr + 0.08; for (let i = 0; i <= 8; i++) { const a = Math.PI - i / 8 * Math.PI; pts.push([xc + Math.cos(a) * ar, wr + 0.02 + Math.sin(a) * ar]); } };
  const xr = -L / 2 + wb, xf = L / 2 - wb, pts = [[-L / 2 + 0.06, gc + 0.05]];
  pts.push([xr - wr - 0.08, gc]); arch(xr, pts); pts.push([xr + wr + 0.08, gc]);
  pts.push([xf - wr - 0.08, gc]); arch(xf, pts); pts.push([xf + wr + 0.08, gc]);
  pts.push([L / 2 - 0.05, gc + 0.06], [L / 2, gc + 0.2], [L / 2, bh - 0.22], [L / 2 - 0.1, bh - 0.1], [L / 2 - L * hf * 0.5, bh - 0.03], [L / 2 - L * hf, bh]);
  pts.push([-L / 2 + L * tf, bh], [-L / 2 + 0.12, bh - 0.04], [-L / 2, bh - 0.18], [-L / 2, gc + 0.22]);
  K.prof(pts, Wd, 0, body, 0, 0.07);
  // habitáculo de cristal y techo
  const wsRun = (rh - bh) * 1.45, fr = L / 2 - L * hf - wsRun, rr2 = -L / 2 + L * tf + (s.hatch ? (rh - bh) * 0.3 : (rh - bh) * 1.25);
  K.prof([[-L / 2 + L * tf + 0.02, bh - 0.03], [L / 2 - L * hf, bh - 0.03], [fr, rh], [rr2, rh]], Wd * 0.84, 0, '#0c1218', 2, 0.04);
  K.prof([[rr2 + 0.05, rh - 0.03], [fr - 0.05, rh - 0.03], [fr - 0.12, rh + 0.05], [rr2 + 0.1, rh + 0.05]], Wd * 0.86, 0, body, 0, 0.03);
  K.box(0.12, rh - bh, Wd * 0.86, (fr + rr2) / 2 - 0.05, (rh + bh) / 2, 0, body, 0);
  // faros, pilotos, calandra, matrículas y retrovisores
  for (const sd of [-1, 1]) {
    K.box(0.08, 0.13, Wd * 0.22, L / 2 - 0.02, bh - 0.2, sd * Wd * 0.32, '#fff6dc', 1);
    K.box(0.08, 0.12, Wd * 0.2, -L / 2 + 0.01, bh - 0.17, sd * Wd * 0.34, '#ff1a14', 1);
    K.box(0.18, 0.1, 0.16, L / 2 - L * hf - 0.12, bh + 0.1, sd * (Wd / 2 + 0.07), body, 0);
  }
  K.box(0.05, 0.16, Wd * 0.42, L / 2 + 0.005, gc + 0.32, 0, '#17181a', 3);
  for (let i = 0; i < 3; i++) K.box(0.02, 0.018, Wd * 0.4, L / 2 + 0.03, gc + 0.27 + i * 0.05, 0, '#c9ccd0', 0); // lamas de la calandra
  // juntas de las puertas, tiradores, moldura de las ventanillas, antinieblas y escape
  const bp = (fr + rr2) / 2 - 0.05, dTop = bh - 0.04, dBot = gc + 0.12, dh = dTop - dBot;
  const doors = s.hatch && !s.suv && L < 4.3 ? [xf - wr - 0.12, bp + 0.9] : [xf - wr - 0.12, bp, xr + wr + 0.14];
  for (const sd of [-1, 1]) {
    const z = sd * (Wd / 2 + 0.004);
    for (const x of doors) K.box(0.014, dh, 0.012, x, dBot + dh / 2, z, '#101112', 3);
    K.box(0.014, dh * 0.3, 0.012, (doors[0] + doors[1]) / 2, dBot + 0.02, z, '#101112', 3);
    for (let i = 0; i + 1 < doors.length; i++) K.box(0.16, 0.03, 0.025, doors[i + 1] + 0.28, bh - 0.17, sd * (Wd / 2 + 0.012), '#a7abb0', 0);
    K.box(fr - rr2 + 0.1, 0.022, 0.015, (fr + rr2) / 2, bh + 0.01, sd * (Wd * 0.42 + 0.01), '#b9bdc3', 0);
    K.box(0.05, 0.06, 0.12, L / 2 - 0.01, gc + 0.18, sd * Wd * 0.36, '#fff6dc', 1);
  }
  K.cyl(0.035, 0.18, -L / 2 - 0.02, gc + 0.08, -Wd * 0.3, '#6a6e73', 8, 'x', 0);
  if (s.suv) {
    for (const sd of [-1, 1]) K.box(L * 0.5, 0.04, 0.04, -0.1, rh + 0.09, sd * Wd * 0.36, '#2a2b2d', 3); // barras de techo
    K.box(L * 0.98, 0.18, Wd + 0.03, 0, gc + 0.12, 0, '#2a2b2d', 3);
    K.cyl(0.36, 0.2, -L / 2 - 0.08, bh - 0.35, 0, '#1b1c1e', 14, 'x', 3); // rueda de repuesto
  }
  K.box(0.03, 0.11, 0.52, L / 2 + 0.02, gc + 0.16, 0, '#f2f2f2', 3);
  K.box(0.03, 0.11, 0.52, -L / 2 - 0.01, bh - 0.38, 0, '#f2f2f2', 3);
  K.box(L * 0.98, 0.1, Wd + 0.01, 0, gc + 0.05, 0, '#1b1c1e', 3);
  for (const x of [xr, xf]) for (const sd of [-1, 1]) wheelParts(K, x, sd * (Wd / 2 - 0.13), wr, s.suv ? 0.26 : 0.22);
}
function carGeo(type, col, dead) {
  const key = type + col + (dead ? 'x' : '');
  let g = carGeoCache.get(key); if (g) return g;
  const t = CAR_TYPES[type], L = t.w * M, Wd = t.h * M, K = partsKit();
  const body = dead ? '#2b2725' : col;
  if (SHAPES[type]) {
    sedanParts(K, L, Wd, SHAPES[type], body);
    if (type === 'policia' && !dead) for (const s of [-1, 1]) { K.box(L * 0.62, 0.14, 0.02, 0.05, 0.62, s * (Wd / 2 + 0.035), '#1d4fa0', 0); K.box(L * 0.62, 0.05, 0.02, 0.05, 0.74, s * (Wd / 2 + 0.035), '#f2c200', 0); }
    if (type === 'taxi' && !dead) { K.box(0.5, 0.16, 0.24, -0.2, SHAPES.taxi.rh + 0.14, 0, '#30d060', 1); for (const s of [-1, 1]) K.box(L * 0.55, 0.06, 0.02, 0.1, 0.64, s * (Wd / 2 + 0.035), '#c8202f', 0); }
    if (type === 'deportivo' && !dead) K.box(0.25, 0.05, Wd * 0.85, -L / 2 + 0.18, SHAPES.deportivo.bh + 0.18, 0, '#151515', 3);
  } else if (type === 'bus') {
    K.prof([[-L / 2, 0.35], [L / 2 - 0.1, 0.35], [L / 2, 0.5], [L / 2, 2.6], [L / 2 - 0.25, 3.05], [-L / 2 + 0.1, 3.05], [-L / 2, 2.9]], Wd, 0, body, 0, 0.06);
    K.box(L * 0.86, 1.05, Wd + 0.03, -L * 0.04, 2.05, 0, '#0c1218', 2);
    K.box(0.05, 1.7, Wd * 0.9, L / 2 + 0.01, 1.95, 0, '#0c1218', 2);
    K.box(L * 0.25, 0.28, Wd * 0.6, -L * 0.25, 3.2, 0, '#d8d8d8', 3);
    for (const x of [L * 0.3, -L * 0.28]) for (const s of [-1, 1]) wheelParts(K, x, s * (Wd / 2 - 0.2), 0.5, 0.32);
    for (const s of [-1, 1]) { K.box(0.06, 0.18, 0.35, L / 2 + 0.02, 0.75, s * Wd * 0.36, '#fff6dc', 1); K.box(0.06, 0.25, 0.2, -L / 2 - 0.02, 0.95, s * Wd * 0.4, '#ff1a14', 1); }
    K.box(0.04, 0.25, 1.4, L / 2 + 0.02, 2.75, 0, '#ffb21a', 1);
  } else if (type === 'furgoneta') {
    const bh = 1.0;
    K.prof([[-L / 2, 0.32], [L / 2 - 0.05, 0.32], [L / 2, 0.45], [L / 2, bh - 0.1], [L / 2 - 0.3, bh], [L / 2 - 0.55, bh + 0.1], [L / 2 - 1.3, 1.98], [-L / 2 + 0.05, 2.0], [-L / 2, 1.9]], Wd, 0, body, 0, 0.07);
    K.prof([[L / 2 - 0.6, bh + 0.14], [L / 2 - 1.25, 1.88], [L / 2 - 1.55, 1.88], [L / 2 - 1.55, bh + 0.14]], Wd + 0.02, 0, '#0c1218', 2, 0.02);
    for (const s of [-1, 1]) { K.box(0.08, 0.14, 0.32, L / 2 - 0.02, 0.8, s * Wd * 0.34, '#fff6dc', 1); K.box(0.06, 0.25, 0.14, -L / 2 - 0.01, 1.1, s * Wd * 0.42, '#ff1a14', 1); K.box(0.2, 0.16, 0.12, L / 2 - 1.3, 1.25, s * (Wd / 2 + 0.08), '#1b1c1e', 3); }
    K.box(L * 0.98, 0.12, Wd + 0.01, 0, 0.36, 0, '#1b1c1e', 3);
    for (const x of [L * 0.32, -L * 0.3]) for (const s of [-1, 1]) wheelParts(K, x, s * (Wd / 2 - 0.15), 0.36, 0.24);
  } else if (t.two) {
    twoWheelParts(K, type, L, body);
  } else if (t.air) {
    // helicóptero sanitario: cabina, cola, deriva, patines y franja roja
    const sc = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z);
    K.geo(new THREE.SphereGeometry(1, 20, 14).applyMatrix4(sc(2.5, 1.12, 1.18)), body, tr(1.6, 1.55, 0));
    K.geo(new THREE.SphereGeometry(1, 16, 10, 0, TAU, 0, Math.PI * 0.5).applyMatrix4(sc(1.5, 0.8, 1.05)), '#0c1218', tr(2.55, 1.6, 0), 2);
    K.geo(new THREE.SphereGeometry(1, 20, 3, 0, TAU, Math.PI * 0.5, Math.PI * 0.12).applyMatrix4(sc(2.52, 1.14, 1.2)), '#c8202f', tr(1.6, 1.55, 0));
    K.box(1.6, 0.5, 1.4, 0.6, 2.75, 0, body, 0);
    const boom = new THREE.CylinderGeometry(0.22, 0.42, 5.6, 10); boom.rotateZ(Math.PI / 2);
    K.geo(boom, body, tr(-2.9, 1.95, 0));
    K.prof([[-5.9, 1.7], [-5.3, 1.9], [-5.1, 3.4], [-5.6, 3.5]], 0.14, 0, '#c8202f', 0, 0.02);
    K.box(1.2, 0.08, 1.8, -5.0, 2.0, 0, body, 0);
    for (const sd of [-1, 1]) {
      s_skid(K, sd);
      K.box(0.08, 0.12, 0.1, 3.95, 1.25, sd * 0.4, '#fff6dc', 1);
    }
    K.box(0.4, 0.3, 0.4, 0.6, 3.1, 0, '#2b2b2b', 3);
  } else {
    // tractor
    K.box(L * 0.55, 0.75, Wd * 0.42, L * 0.2, 1.0, 0, body, 0);
    K.box(L * 0.38, 1.2, Wd * 0.62, -L * 0.17, 1.95, 0, '#0c1218', 2);
    K.box(L * 0.42, 0.12, Wd * 0.7, -L * 0.17, 2.6, 0, body, 0);
    K.box(L * 0.4, 0.5, Wd * 0.5, -L * 0.17, 1.15, 0, body, 0);
    K.cyl(0.07, 0.8, L * 0.33, 1.8, Wd * 0.12, '#222', 6, null, 3);
    for (const s of [-1, 1]) { wheelParts(K, -L * 0.22, s * (Wd / 2 - 0.25), 0.82, 0.5); wheelParts(K, L * 0.32, s * (Wd / 2 - 0.3), 0.46, 0.3); K.box(0.06, 0.14, 0.18, L * 0.48, 1.2, s * Wd * 0.15, '#fff6dc', 1); }
  }
  g = mergeParts(K.P); carGeoCache.set(key, g);
  return g;
}
function s_skid(K, sd) {
  const sk = new THREE.CylinderGeometry(0.06, 0.06, 4.6, 8); sk.rotateZ(Math.PI / 2);
  K.geo(sk, '#2b2b2b', tr(1.2, 0.08, sd * 1.15), 3);
  K.box(0.07, 0.75, 0.07, 2.3, 0.45, sd * 1.05, '#2b2b2b', 3); K.box(0.07, 0.75, 0.07, 0.1, 0.45, sd * 1.05, '#2b2b2b', 3);
}
// Motos, scooters y bicis (largo en x, el morro hacia +x)
function twoWheelParts(K, type, L, body) {
  const fat = (r, w, x) => { K.cyl(r, w, x, r, 0, '#121212', 18, 'z', 3); K.cyl(r * 0.55, w + 0.01, x, r, 0, '#9aa0a6', 10, 'z', 0); };
  const bar = (x1, y1, x2, y2, th, c) => { const l = Math.hypot(x2 - x1, y2 - y1), g = new THREE.BoxGeometry(l, th, th); g.rotateZ(Math.atan2(y2 - y1, x2 - x1)); K.geo(g, c, tr((x1 + x2) / 2, (y1 + y2) / 2, 0), 3); };
  if (type === 'bici') {
    const r = 0.34, xr = -0.52, xf = 0.55;
    for (const x of [xr, xf]) { K.geo(new THREE.TorusGeometry(r, 0.025, 6, 24), '#151515', tr(x, r, 0), 3); K.cyl(0.04, 0.06, x, r, 0, '#888', 8, 'z', 3); }
    bar(xr, r, -0.05, r, 0.035, body); bar(-0.05, r, -0.15, 0.9, 0.035, body); bar(-0.15, 0.9, 0.42, 0.88, 0.035, body);
    bar(-0.05, r, 0.42, 0.88, 0.04, body); bar(xr, r, -0.15, 0.9, 0.03, body); bar(0.42, 0.88, xf, r, 0.03, '#888');
    bar(0.42, 0.88, 0.38, 1.05, 0.03, '#888'); K.box(0.05, 0.03, 0.56, 0.38, 1.06, 0, '#151515', 3);
    K.box(0.26, 0.06, 0.12, -0.17, 0.96, 0, '#151515', 3);
    return;
  }
  const scoot = type === 'scooter', r = scoot ? 0.21 : 0.31, xr = scoot ? -0.62 : -0.68, xf = scoot ? 0.6 : 0.7;
  fat(r, scoot ? 0.11 : 0.14, xr); fat(r, scoot ? 0.11 : 0.12, xf);
  if (scoot) {
    K.prof([[-0.85, 0.3], [-0.2, 0.3], [0.2, 0.28], [0.45, 0.35], [0.52, 1.0], [0.38, 1.05], [0.2, 0.42], [-0.25, 0.48], [-0.6, 0.85], [-0.85, 0.75]], 0.48, 0, body, 0, 0.06);
    K.box(0.62, 0.1, 0.34, -0.45, 0.88, 0, '#1b1b1b', 3);
    K.box(0.06, 0.05, 0.62, 0.42, 1.12, 0, '#1b1b1b', 3);
    K.box(0.06, 0.1, 0.18, 0.56, 0.95, 0, '#fff6dc', 1); K.box(0.05, 0.06, 0.14, -0.86, 0.76, 0, '#ff1a14', 1);
    bar(xf, r, 0.48, 0.9, 0.05, '#555');
  } else {
    K.prof([[-0.35, 0.45], [0.35, 0.45], [0.48, 0.75], [0.25, 0.98], [-0.15, 0.95], [-0.35, 0.75]], 0.36, 0, body, 0, 0.05);
    K.box(0.7, 0.1, 0.28, -0.45, 0.9, 0, '#1b1b1b', 3);
    K.box(0.4, 0.12, 0.2, -0.85, 0.85, 0, body, 0);
    K.box(0.5, 0.3, 0.26, -0.05, 0.42, 0, '#3a3c40', 3);
    K.cyl(0.05, 0.75, -0.45, 0.35, 0.16, '#b9bdc3', 8, null, 3);
    bar(xf, r, 0.5, 1.0, 0.06, '#888'); K.box(0.06, 0.05, 0.7, 0.48, 1.05, 0, '#1b1b1b', 3);
    K.box(0.12, 0.14, 0.2, 0.58, 0.92, 0, '#fff6dc', 1); K.box(0.04, 0.06, 0.14, -1.05, 0.88, 0, '#ff1a14', 1);
    bar(xr, r, -0.3, 0.5, 0.06, '#555');
  }
}
// Conductor sentado en la moto o la bici
const riderCache = new Map();
function riderGeo(type, col, skin, hair, helmet) {
  const key = type + col + skin + hair + helmet;
  let g = riderCache.get(key); if (g) return g;
  const K = partsKit(), bici = type === 'bici', scoot = type === 'scooter';
  const seatX = bici ? -0.17 : scoot ? -0.45 : -0.42, seatY = bici ? 1.0 : 0.95, lean = bici ? 0.3 : scoot ? 0.12 : 0.5;
  const torso = caps(0.16, 0.36, 8); torso.applyMatrix4(new THREE.Matrix4().makeScale(0.7, 1, 1.1)); torso.rotateZ(-lean);
  const tx = seatX + Math.sin(lean) * 0.32, ty = seatY + Math.cos(lean) * 0.32 + 0.05;
  K.geo(torso, col, tr(tx, ty, 0));
  const hx = seatX + Math.sin(lean) * 0.68, hy = seatY + Math.cos(lean) * 0.68 + 0.08;
  K.geo(new THREE.SphereGeometry(bici ? 0.115 : 0.15, 12, 9), bici ? hair : helmet, tr(hx, hy, 0));
  if (!bici) K.box(0.06, 0.08, 0.2, hx + 0.12, hy - 0.01, 0, '#0c1218', 2); else K.box(0.03, 0.04, 0.05, hx + 0.11, hy, 0, skin);
  const barX = bici ? 0.38 : scoot ? 0.42 : 0.46, barY = bici ? 1.06 : scoot ? 1.12 : 1.05;
  for (const sd of [-1, 1]) {
    const shx = tx + Math.sin(lean) * 0.2, shy = ty + 0.18;
    const al = Math.hypot(barX - shx, barY - shy), arm = caps(0.05, al - 0.1, 6); arm.rotateZ(Math.PI / 2 + Math.atan2(barY - shy, barX - shx));
    K.geo(arm, col, tr((shx + barX) / 2, (shy + barY) / 2, sd * 0.2));
    const kx = seatX + (scoot ? 0.45 : 0.4), ky = scoot ? 0.6 : 0.78, fx2 = kx + (scoot ? 0.05 : -0.05), fy = scoot ? 0.36 : 0.42;
    const th = caps(0.07, Math.hypot(kx - seatX, ky - seatY) - 0.05, 6); th.rotateZ(Math.PI / 2 + Math.atan2(ky - seatY, kx - seatX));
    K.geo(th, '#2b3a55', tr((seatX + kx) / 2, (seatY + ky) / 2 - 0.04, sd * 0.13));
    const sh2 = caps(0.06, Math.hypot(fx2 - kx, fy - ky), 6); sh2.rotateZ(Math.PI / 2 + Math.atan2(fy - ky, fx2 - kx));
    K.geo(sh2, '#2b3a55', tr((kx + fx2) / 2, (ky + fy) / 2, sd * 0.15));
  }
  g = mergeParts(K.P); riderCache.set(key, g);
  return g;
}
let sirenGeo = null;
function makeCarObj(c) {
  const g = new THREE.Group(); g.rotation.order = 'YZX';
  const mesh = new THREE.Mesh(carGeo(c.type, c.col, c.dead), c.dead ? DEAD_MATS : CAR_MATS);
  mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh);
  const o = { g, col: c.col, dead: !!c.dead, pf: 0, roll: 0, pitch: 0 };
  if (c.t.air) {
    const K = partsKit();
    for (const a of [0, Math.PI / 2]) { const b = new THREE.BoxGeometry(10.8, 0.05, 0.28); b.rotateY(a); K.geo(b, '#2a2a2a', tr(0, 0, 0), 3); }
    o.rotor = new THREE.Mesh(mergeParts(K.P), CAR_MATS); o.rotor.position.set(0.6, 3.3, 0); g.add(o.rotor);
    const K2 = partsKit(); K2.box(0.12, 1.6, 0.04, 0, 0, 0, '#2a2a2a', 3); K2.box(1.6, 0.12, 0.04, 0, 0, 0, '#2a2a2a', 3);
    o.trot = new THREE.Mesh(mergeParts(K2.P), CAR_MATS); o.trot.position.set(-5.55, 2.6, 0.12); g.add(o.trot);
  }
  if (!c.dead && !c.t.air) {
    const L = c.t.w * M;
    const beamG = new THREE.PlaneGeometry(9, 18); beamG.rotateX(-Math.PI / 2); beamG.rotateY(-Math.PI / 2); beamG.translate(L / 2 + 9, 0.02, 0);
    o.beam = new THREE.Mesh(beamG, beamMat); o.beam.renderOrder = 3;
    g.add(o.beam);
    if (c.type === 'policia') {
      if (!sirenGeo) sirenGeo = new THREE.BoxGeometry(0.22, 0.12, 0.3);
      o.sb = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: '#16357a' }));
      o.sr = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: '#7a1010' }));
      const y = SHAPES.policia.rh + 0.13, x = -0.25;
      o.sb.position.set(x, y, -0.18); o.sr.position.set(x, y, 0.18);
      g.add(o.sb, o.sr);
    }
  }
  scene.add(g);
  return o;
}
function syncCars(dt) {
  const seen = new Set();
  for (const c of cars) {
    let o = carObjs.get(c.id);
    if (o && (o.col !== c.col || o.dead !== !!c.dead)) { scene.remove(o.g); o = null; }
    if (!o) { o = makeCarObj(c); carObjs.set(c.id, o); }
    seen.add(c.id);
    const cs = Math.cos(c.a), sn = Math.sin(c.a), lat = (-c.vx * sn + c.vy * cs) * M, acc = (c.fwd - o.pf) * M / Math.max(dt, 0.001);
    o.pf = c.fwd;
    o.roll = lerp(o.roll, clamp(-lat * 0.012, -0.07, 0.07), 1 - Math.exp(-6 * dt));
    o.pitch = lerp(o.pitch, clamp(-acc * 0.006, -0.045, 0.045), 1 - Math.exp(-5 * dt));
    // apoyado en el terreno: cabeceo y balanceo según la pendiente bajo las ruedas
    const hl = c.t.w * M * 0.4, hw = c.t.h * M * 0.45, x = c.x * M, z = c.y * M;
    const gf = groundM(x + cs * hl, z + sn * hl), gb = groundM(x - cs * hl, z - sn * hl);
    const gl = groundM(x + sn * hw, z - cs * hw), gr = groundM(x - sn * hw, z + cs * hw);
    if (c.t.air) {
      o.g.position.set(x, Math.max(c.h3, (gf + gb + gl + gr) / 4), z);
      o.g.rotation.set(c.bank, -c.a, -c.tilt);
      if (o.rotor) { o.rotor.rotation.y = c.spin; o.trot.rotation.z = c.spin * 2.3; }
    } else if (c.t.two) {
      // las motos se inclinan en las curvas; aparcadas, sobre la pata de cabra
      const v = Math.abs(c.fwd) * M, lean = c.driver ? clamp(c.wheel * Math.min(v / 6, 1) * 0.5, -0.45, 0.45) : -0.13;
      o.lean = lerp(o.lean || 0, lean, 1 - Math.exp(-6 * dt));
      o.g.position.set(x, (gf + gb) / 2, z);
      o.g.rotation.set(o.lean, -c.a, Math.atan2(gf - gb, hl * 2));
      const rk = c.dead ? '' : c.driver === 'player' ? 'P' + player.col + player.hair : c.driver && c.rider ? 'N' + c.rider.col : '';
      if (o.rk !== rk) {
        if (o.rider) { o.g.remove(o.rider); o.rider = null; }
        o.rk = rk;
        if (rk) {
          const r = rk[0] === 'P' ? { col: player.col, skin: player.skin, hair: player.hair, helmet: '#1d1d1f' } : c.rider;
          o.rider = new THREE.Mesh(riderGeo(c.type, r.col, r.skin, r.hair, r.helmet), pedMat); o.rider.castShadow = true; o.g.add(o.rider);
        }
      }
    } else {
      o.g.position.set(x, (gf + gb + gl + gr) / 4, z);
      o.g.rotation.set(o.roll + Math.atan2(gl - gr, hw * 2), -c.a, o.pitch + Math.atan2(gf - gb, hl * 2));
    }
    if (o.beam) o.beam.visible = env3.night > 0.05 && !!c.driver;
    if (o.sb) {
      const chase = (c.ai && c.ai.chase) || c.siren, on = chase && Math.floor(game.time * 8) % 2;
      o.sb.material.color.set(chase ? (on ? '#5a9bff' : '#0c1f55') : '#16357a');
      o.sr.material.color.set(chase ? (on ? '#3a0808' : '#ff3030') : '#7a1010');
      if (chase) { o.sb.material.color.multiplyScalar(on ? 4 : 1); o.sr.material.color.multiplyScalar(on ? 1 : 4); }
    }
  }
  for (const [id, o] of carObjs) if (!seen.has(id)) { scene.remove(o.g); carObjs.delete(id); }
}

// ---------------- Personas ----------------
const pedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.6 });
const pedGeoCache = new Map(), pedObjs = new Map(), limbCache = new Map();
const PANTS = ['#2b3a55', '#1d1f24', '#3d4a63', '#6b6353', '#2d2d2f', '#4e5a6a', '#8a7c63'];
const caps = (r, len, seg) => new THREE.CapsuleGeometry(r, len, 4, seg || 8);
const pantsOf = (p) => p.pants || (p.cop ? '#14213d' : PANTS[(p.hair.length + p.col.charCodeAt(3) + p.skin.charCodeAt(2)) % PANTS.length]);
// Aspecto de cada persona: complexión, peinado, ropa y complementos (fijo por persona)
const SKIRT = ['#2b3a55', '#7a2e3a', '#1d1f24', '#6b5a7a', '#3d5a4a'], JACKET = ['#2d2d2f', '#4a3a2a', '#1f2a3a', '#6b6353', '#7a2e2e', '#3c4a3c'];
const BAGS = ['#5a3a22', '#1a1a1a', '#8a2b2b', '#c9b48a'];
function pedStyle(p, isPlayer) {
  if (p.style) return p.style;
  if (isPlayer) return (p.style = { hair: 0, skirt: false, jacket: false, bag: -1, cap: false, glasses: false, hgt: 1, wide: 1, beard: false });
  let h = (p.id || 1) * 2654435761 >>> 0; const r = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const fem = !p.cop && r() < 0.5, old = r() < 0.18;
  return (p.style = {
    hair: fem ? (r() < 0.55 ? 1 : r() < 0.6 ? 2 : 3) : (old && r() < 0.6 ? 4 : r() < 0.15 ? 5 : 0),
    skirt: fem && !p.fiesta && r() < 0.45, skirtCol: SKIRT[(r() * SKIRT.length) | 0],
    jacket: !p.cop && !p.fiesta && r() < 0.35, jacketCol: JACKET[(r() * JACKET.length) | 0],
    bag: !p.cop && r() < 0.3 ? (r() * BAGS.length) | 0 : -1, cap: !fem && !p.cop && !old && r() < 0.12, capCol: SHIRT[(r() * SHIRT.length) | 0],
    glasses: r() < 0.18, beard: !fem && r() < 0.25, grey: old,
    hgt: (fem ? 0.94 : 1) * (0.95 + r() * 0.1), wide: 0.9 + r() * 0.22 + (old ? 0.06 : 0),
  });
}
function pedGeo(p, isPlayer) {
  const st = pedStyle(p, isPlayer);
  const key = p.col + p.skin + p.hair + (p.pants || '') + (p.cop ? 'c' : '') + (p.fiesta ? 'f' : '') + (isPlayer ? 'p' : '') + JSON.stringify(st);
  let g = pedGeoCache.get(key); if (g) return g;
  const K = partsKit(), sc = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z);
  const hairCol = p.cop ? '#14213d' : st.grey ? '#b8b4ae' : p.hair, w = st.wide;
  // tronco con pecho, hombros y cadera
  const torso = caps(0.17, 0.36, 12); torso.applyMatrix4(sc(0.66, 1, 1.1 * w));
  K.geo(torso, st.jacket ? st.jacketCol : p.col, tr(0, 1.27, 0));
  for (const z of [-1, 1]) K.geo(new THREE.SphereGeometry(0.085, 10, 8), st.jacket ? st.jacketCol : p.col, tr(0, 1.47, z * 0.17 * w));
  if (st.jacket) { K.box(0.02, 0.5, 0.1, 0.115, 1.25, 0, p.col); K.box(0.03, 0.08, 0.26 * w, 0.1, 1.5, 0, st.jacketCol); }
  else if (!p.fiesta) K.box(0.06, 0.05, 0.16, 0.09, 1.5, 0, p.col); // cuello de la camisa
  if (st.skirt) {
    const sk = new THREE.CylinderGeometry(0.15 * w, 0.24 * w, 0.42, 14, 1, true); K.geo(sk, st.skirtCol, tr(0, 0.84, 0));
    K.geo(caps(0.14, 0.1, 8).applyMatrix4(sc(0.75, 1, 1.15 * w)), st.skirtCol, tr(0, 1.0, 0));
  } else {
    K.geo(caps(0.14, 0.12, 8).applyMatrix4(sc(0.75, 1, 1.15 * w)), pantsOf(p), tr(0, 0.98, 0));
    K.box(0.21, 0.04, 0.3 * w, 0, 1.06, 0, '#2a2018'); // cinturón
  }
  if (p.fiesta) { K.box(0.25, 0.08, 0.4, 0, 1.0, 0, '#1f9a4a'); K.geo(new THREE.TorusGeometry(0.1, 0.03, 6, 10), '#d02a2a', tr(0.11, 1.5, 0)); }
  if (p.cop) { K.box(0.03, 0.08, 0.08, 0.12, 1.38, -0.08, '#e0c040'); K.box(0.21, 0.06, 0.32, 0, 1.06, 0, '#111'); }
  if (isPlayer) K.box(0.05, 0.42, 0.3, -0.1, 1.28, 0, '#2b2b33');
  if (st.bag >= 0) { K.box(0.2, 0.22, 0.07, 0, 1.0, 0.24 * w, BAGS[st.bag]); K.box(0.02, 0.48, 0.02, 0, 1.3, 0.2 * w, BAGS[st.bag]); }
  // cuello, cabeza y cara (mirando a +x)
  K.cyl(0.055, 0.1, 0, 1.58, 0, p.skin, 8);
  K.geo(new THREE.SphereGeometry(0.115, 16, 12).applyMatrix4(sc(1, 1.12, 0.92)), p.skin, tr(0.01, 1.7, 0));
  K.box(0.04, 0.045, 0.035, 0.12, 1.69, 0, p.skin); // nariz
  for (const z of [-1, 1]) {
    K.geo(new THREE.SphereGeometry(0.017, 6, 5), '#f4f4f0', tr(0.105, 1.725, z * 0.043));
    K.geo(new THREE.SphereGeometry(0.011, 6, 5), '#1d1712', tr(0.118, 1.725, z * 0.043));
    K.box(0.015, 0.012, 0.045, 0.118, 1.757, z * 0.045, hairCol); // ceja
    K.geo(new THREE.SphereGeometry(0.028, 6, 5).applyMatrix4(sc(0.5, 1, 0.7)), p.skin, tr(0.0, 1.7, z * 0.105)); // oreja
  }
  K.box(0.012, 0.012, 0.05, 0.112, 1.64, 0, '#8a4a40'); // boca
  if (st.glasses) for (const z of [-1, 1]) K.geo(new THREE.TorusGeometry(0.022, 0.005, 4, 10).rotateY(Math.PI / 2), '#1a1a1a', tr(0.122, 1.725, z * 0.043));
  if (st.beard) { const bd = new THREE.SphereGeometry(0.118, 12, 8, 0, TAU, Math.PI * 0.55, Math.PI * 0.3); bd.applyMatrix4(sc(1.02, 1.1, 0.95)); K.geo(bd, hairCol, tr(0.012, 1.7, 0)); }
  // pelo: 0 corto, 1 media melena, 2 coleta, 3 moño, 4 calvo con laterales, 5 rapado
  const cap = (th) => { const g2 = new THREE.SphereGeometry(0.122, 14, 8, 0, TAU, 0, Math.PI * th); g2.applyMatrix4(sc(1.02, 1.1, 0.96)); return g2; };
  if (st.hair === 4) { const g2 = new THREE.SphereGeometry(0.121, 14, 6, 0, TAU, Math.PI * 0.32, Math.PI * 0.2); g2.applyMatrix4(sc(1.02, 1.1, 0.96)); K.geo(g2, hairCol, tr(-0.01, 1.71, 0)); }
  else if (st.hair !== 5 || p.cop) K.geo(cap(0.55), hairCol, tr(-0.005, 1.72, 0));
  else K.geo(cap(0.42), hairCol, tr(-0.005, 1.715, 0));
  if (st.hair === 1) K.geo(caps(0.11, 0.14, 10).applyMatrix4(sc(0.75, 1, 1.12)), hairCol, tr(-0.045, 1.63, 0));
  if (st.hair === 2) { K.geo(caps(0.04, 0.16, 6), hairCol, tr(-0.13, 1.6, 0)); K.geo(new THREE.SphereGeometry(0.035, 6, 5), hairCol, tr(-0.115, 1.73, 0)); }
  if (st.hair === 3) K.geo(new THREE.SphereGeometry(0.065, 10, 8), hairCol, tr(-0.1, 1.8, 0));
  if (st.cap && !p.cop) { K.geo(cap(0.5).applyMatrix4(sc(1.03, 0.9, 1.03)), st.capCol, tr(-0.005, 1.74, 0)); K.box(0.11, 0.015, 0.17, 0.12, 1.78, 0, st.capCol); }
  if (p.cop) { K.cyl(0.13, 0.06, 0, 1.82, 0, '#14213d', 12); K.box(0.12, 0.02, 0.2, 0.1, 1.8, 0, '#14213d'); }
  g = mergeParts(K.P); pedGeoCache.set(key, g);
  return g;
}
// Extremidades en dos piezas: muslo/pierna y brazo/antebrazo
function limbGeo(kind, col, skin) {
  const key = kind + col + skin;
  let g = limbCache.get(key); if (g) return g;
  const K = partsKit();
  if (kind === 'thigh') K.geo(caps(0.08, 0.34, 8), col, tr(0, -0.22, 0));
  else if (kind === 'shin') { K.geo(caps(0.065, 0.34, 8), col, tr(0, -0.21, 0)); K.geo(caps(0.05, 0.16, 6).rotateZ(Math.PI / 2), '#1a1a1a', tr(0.05, -0.42, 0)); }
  else if (kind === 'upper') K.geo(caps(0.052, 0.2, 6), col, tr(0, -0.14, 0));
  else { K.geo(caps(0.045, 0.2, 6), col, tr(0, -0.13, 0)); K.geo(new THREE.SphereGeometry(0.05, 8, 6).applyMatrix4(new THREE.Matrix4().makeScale(0.8, 1.1, 0.6)), skin, tr(0, -0.29, 0)); }
  g = mergeParts(K.P); limbCache.set(key, g);
  return g;
}
function makePedObj(p, isPlayer) {
  const st = pedStyle(p, isPlayer);
  const root = new THREE.Group(), body = new THREE.Group();
  const torso = new THREE.Mesh(pedGeo(p, isPlayer), pedMat); torso.castShadow = true;
  const legCol = st.skirt ? p.skin : pantsOf(p), armCol = st.jacket ? st.jacketCol : p.col;
  const limb = (kind, col, x, y, z) => { const grp = new THREE.Group(), m = new THREE.Mesh(limbGeo(kind, col, p.skin), pedMat); m.castShadow = true; grp.add(m); grp.position.set(x, y, z); return grp; };
  const l1 = limb('thigh', legCol, 0, 0.92, -0.09 * st.wide), l2 = limb('thigh', legCol, 0, 0.92, 0.09 * st.wide);
  const k1 = limb('shin', legCol, 0, -0.44, 0), k2 = limb('shin', legCol, 0, -0.44, 0); l1.add(k1); l2.add(k2);
  const a1 = limb('upper', armCol, 0, 1.5, -0.23 * st.wide), a2 = limb('upper', armCol, 0, 1.5, 0.23 * st.wide);
  const f1 = limb('fore', armCol, 0, -0.28, 0), f2 = limb('fore', armCol, 0, -0.28, 0); a1.add(f1); a2.add(f2);
  for (const m of [l1, l2, a1, a2]) body.add(m);
  body.add(torso); root.add(body); root.scale.set(1, st.hgt, 1); scene.add(root);
  return { root, body, l1, l2, a1, a2, k1, k2, f1, f2 };
}
function placePed(o, p, moving, run, aim) {
  o.root.position.set(p.x * M, groundPx(p.x, p.y) + (p.z || 0), p.y * M);
  o.root.rotation.y = -p.a;
  if (p.state === 'down') { o.body.rotation.z = Math.PI / 2; o.body.position.y = 0.16; o.l1.rotation.z = o.l2.rotation.z = o.a1.rotation.z = o.a2.rotation.z = o.k1.rotation.z = o.k2.rotation.z = o.f1.rotation.z = o.f2.rotation.z = 0; return; }
  o.body.rotation.z = run ? -0.12 : 0;
  const f = run ? 10 : 6.5, ph = p.anim * f, amp = run ? 0.7 : 0.42, s = moving ? Math.sin(ph) * amp : 0, c = moving ? Math.cos(ph) : 0;
  o.l1.rotation.z = s; o.l2.rotation.z = -s;
  // la rodilla se dobla mientras la pierna avanza
  o.k1.rotation.z = -Math.max(0, c) * amp * 1.6 - 0.04; o.k2.rotation.z = -Math.max(0, -c) * amp * 1.6 - 0.04;
  o.a1.rotation.z = -s * 0.8; o.a2.rotation.z = aim ? Math.PI / 2 : s * 0.8;
  o.f1.rotation.z = 0.18 + (run ? 0.9 : 0) + Math.max(0, -s) * 0.4; o.f2.rotation.z = aim ? 0 : 0.18 + (run ? 0.9 : 0) + Math.max(0, s) * 0.4;
  o.a1.rotation.x = 0.08; o.a2.rotation.x = aim ? 0 : -0.08;
  o.body.position.y = moving ? Math.abs(Math.cos(ph)) * (run ? 0.06 : 0.03) : 0;
}
let playerObj = null;
function syncPeds() {
  const seen = new Set();
  const P = player.car || player;
  for (const p of peds) {
    if (Math.abs(p.x - P.x) > 1200 || Math.abs(p.y - P.y) > 1200) continue;
    let o = pedObjs.get(p.id);
    if (!o) { o = makePedObj(p, false); pedObjs.set(p.id, o); }
    seen.add(p.id);
    const near = Math.abs(p.x - P.x) < 360 && Math.abs(p.y - P.y) < 360;
    if (o.near !== near) { o.near = near; o.root.traverse((m) => { if (m.isMesh) m.castShadow = near; }); }
    const sp = Math.hypot(p.vx, p.vy);
    placePed(o, p, sp > 3, sp > 35, false);
  }
  for (const [id, o] of pedObjs) if (!seen.has(id)) { scene.remove(o.root); pedObjs.delete(id); }
  if (!playerObj) playerObj = makePedObj(player, true);
  playerObj.root.visible = player.onFoot && !player.car && !(cam3.footView && !player.dead);
  if (playerObj.root.visible) {
    const sp = Math.hypot(player.vx, player.vy), w = weapon();
    placePed(playerObj, player.dead ? { ...player, state: 'down' } : player, sp > 3 && player.z <= 0, sp > 45, !w.melee && !w.throw && (player.aimT > 0 || player.aiming));
    if (player.swingT > 0 && !player.dead) { const k = player.swingT / 0.32; playerObj.a2.rotation.z = w.id === 'bate' ? 0.4 + k * 2.2 : Math.PI / 2 * Math.sin(k * Math.PI); playerObj.f2.rotation.z = 0.1; }
    if (player.z > 0.05) { playerObj.l1.rotation.z = 0.5; playerObj.l2.rotation.z = -0.2; playerObj.k1.rotation.z = -0.9; playerObj.k2.rotation.z = -0.4; }
    if (playerObj.wid !== w.id) {
      if (playerObj.wm) playerObj.f2.remove(playerObj.wm);
      playerObj.wid = w.id; playerObj.wm = fx.wpnHand[w.id] ? new THREE.Mesh(fx.wpnHand[w.id], CAR_MATS) : null;
      if (playerObj.wm) { playerObj.wm.position.set(0, -0.3, 0); playerObj.wm.castShadow = true; playerObj.f2.add(playerObj.wm); }
    }
  }
}

// ---------------- Efectos por fotograma ----------------
function syncFx() {
  fx.used = 0; fx.pickUsed = 0;
  if (game.state === 'play') {
    if (!mission) { const d = MISSIONS[story.next]; if (d) marker(d.at.x, d.at.y, 3.4, '#ffcf2e', 3, true); }
    else for (const t of mission.targets) {
      if (t.done) continue;
      if (t.herb) { marker(t.x, t.y, 1.3, '#5fd46a', 2.2, false); pickMesh(fx.herb, t.x, t.y, 0.05, false); }
      else if (t.car) marker(t.x, t.y, 0, '#ffcf2e', 0, true, 3.2);
      else marker(t.x, t.y, t.r * 0.8 * M, '#ffcf2e', 3.2, true);
    }
  }
  const P = player.car || player;
  for (const p of pickups) {
    if (p.wait > 0 || Math.abs(p.x - P.x) > 1200 || Math.abs(p.y - P.y) > 1200) continue;
    pickMesh(p.type === 'money' ? fx.money : p.type === 'health' ? fx.health : p.type === 'ammo' ? fx.wpn.pistola : fx.wpn[p.w], p.x, p.y, 0.7, true);
  }
  for (const b of bombs) pickMesh(fx.nade, b.x, b.y, b.z - groundPx(b.x, b.y), true, true);
  for (let i = fx.used; i < fx.pool.length; i++) { fx.pool[i].cyl.visible = false; fx.pool[i].chev.visible = false; }
  for (let i = fx.pickUsed; i < fx.pick.length; i++) fx.pick[i].visible = false;
  const tp = fx.tracers.geometry.attributes.position, ta = tp.array;
  let n = 0;
  for (const b of bullets) {
    if (n >= 64) break;
    const l = Math.hypot(b.vx, b.vy) || 1;
    const bx = b.x - b.vx / l * 24, by = b.y - b.vy / l * 24;
    ta.set([b.x * M, groundPx(b.x, b.y) + 1.35, b.y * M, bx * M, groundPx(bx, by) + 1.35, by * M], n * 6); n++;
  }
  fx.tracers.geometry.setDrawRange(0, n * 2); tp.needsUpdate = true;
  const g = fx.points.geometry, pa = g.attributes.position.array, sa = g.attributes.size.array, ca = g.attributes.rgba.array;
  let k = 0;
  for (const p of parts) {
    if (k >= 700) break;
    const life = clamp(p.life / p.max, 0, 1);
    let h = 1, size = p.size * M * 2, a = life, glow = 3;
    if (p.grow) { h = 0.6 + (1 - life) * 3.5; size = p.size * M * 2 * (1.6 - life) * 1.6; a = life * 0.55; glow = 1; }
    else if (p.drag === 1) { h = 0.8 + (1 - life) * 2.2; size *= 1.4; glow = 4; }
    else if (p.drag === 0) { h = 1.3; size *= 1.5; glow = 6; }
    pa[k * 3] = p.x * M; pa[k * 3 + 1] = groundPx(p.x, p.y) + h; pa[k * 3 + 2] = p.y * M;
    sa[k] = size;
    CL.set(p.col); ca[k * 4] = CL.r * glow; ca[k * 4 + 1] = CL.g * glow; ca[k * 4 + 2] = CL.b * glow; ca[k * 4 + 3] = a;
    k++;
  }
  g.setDrawRange(0, k);
  g.attributes.position.needsUpdate = g.attributes.size.needsUpdate = g.attributes.rgba.needsUpdate = true;
  fx.pmat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera3.fov * Math.PI / 360));
}

// ---------------- Cámara ----------------
function updateCam3(dt) {
  if (game.state === 'menu') {
    cam3.menuA += dt * 0.04;
    const c = PLACES.catedral, a = cam3.menuA;
    const g0 = groundM(c.x * M, c.y * M + 40);
    camera3.position.set(c.x * M + Math.cos(a) * 230, g0 + 95, c.y * M + 40 + Math.sin(a) * 230);
    camera3.lookAt(c.x * M, g0 + 18, c.y * M + 40);
    cam.x = (camera3.position.x + c.x * M) / 2 * PXM; cam.y = (camera3.position.z + c.y * M) / 2 * PXM;
    return;
  }
  const P = player.car || player, car = !!player.car;
  const head = car ? player.car.a : player.a;
  const sp = car ? Math.abs(player.car.fwd) * M : 0;
  const k = car ? (sp > 2 ? 3.2 : 1.2) : 9;
  cam3.yaw += angDiff(cam3.yaw, head) * (1 - Math.exp(-k * dt));
  cam3.lookT -= dt;
  if (cam3.lookT < 0) cam3.look *= Math.exp(-3 * dt);
  if (!car) cam3.look = 0;
  const yaw = cam3.yaw + cam3.look;
  const L = car ? player.car.t.w * M : 0, pc = player.car;
  const tall = H > W ? 1.4 : 1;
  const aimFoot = !car && player.aiming && !player.dead;
  const view = car ? cam3.carView || 0 : 0;
  const want = (car ? (3.2 + L * (pc.t.two ? 1.6 : 0.95) + sp * 0.03) * (view === 1 ? 1.7 : 1) * (cam3.zoom || 1) : aimFoot ? 1.9 : 3.3) * tall;
  const hgt = car ? (pc.t.two ? 1.5 : 1.1 + L * 0.06) : 1.55 + (player.z || 0);
  const tx = P.x * M, tz = P.y * M, gTrue = car && pc.t.air ? Math.max(pc.h3, groundM(tx, tz)) : groundM(tx, tz);
  const gP = cam3.gy = lerp(cam3.gy ?? gTrue, gTrue, 1 - Math.exp(-12 * dt));
  // primera persona a pie y vista desde el capó
  if ((!car && cam3.footView && !player.dead) || view === 2) {
    const fwdO = car ? L * (pc.t.two ? 0.05 : pc.t.air ? 0.32 : 0.12) : 0.18;
    const eye = car ? (pc.t.air ? 1.9 : pc.t.two ? 1.65 : pc.type === 'bus' ? 2.6 : pc.type === 'tractor' ? 2.3 : 1.2) : 1.62 + (player.z || 0);
    const pitch = car ? 0.05 : cam3.pitch - 0.2;
    camera3.position.set(tx + Math.cos(yaw) * fwdO, gP + eye, tz + Math.sin(yaw) * fwdO);
    V.set(tx + Math.cos(yaw) * 30, gP + eye - pitch * 30, tz + Math.sin(yaw) * 30);
    camera3.lookAt(V);
    const fov1 = (H > W ? 72 : 64) + (car ? clamp(sp - 15, 0, 45) * 0.3 : 0);
    if (Math.abs(camera3.fov - fov1) > 0.05) { camera3.fov = lerp(camera3.fov, fov1, 1 - Math.exp(-6 * dt)); camera3.updateProjectionMatrix(); }
    cam.x = P.x; cam.y = P.y;
    return;
  }
  let allowed = want;
  for (let d = 0.6; d <= want; d += 0.3) {
    if (solidPx((tx - Math.cos(yaw) * d) * PXM, (tz - Math.sin(yaw) * d) * PXM)) { allowed = Math.max(1, d - 0.4); break; }
  }
  cam3.dist = allowed < cam3.dist ? allowed : lerp(cam3.dist, allowed, 1 - Math.exp(-2 * dt));
  const pitch = clamp(cam3.pitch + (car ? 0.04 : 0), -0.25, 0.9);
  const cd = cam3.dist * Math.cos(pitch), ch = hgt + cam3.dist * Math.sin(pitch) + (car ? 0.75 : 0.2);
  const sh = game.shake * 0.02;
  camera3.position.set(tx - Math.cos(yaw) * cd + (R() - 0.5) * sh, gP + ch + (R() - 0.5) * sh, tz - Math.sin(yaw) * cd + (R() - 0.5) * sh);
  const side = car ? 0 : aimFoot ? 0.7 : 0.45;
  camera3.position.x += -Math.sin(yaw) * side; camera3.position.z += Math.cos(yaw) * side;
  // que la cámara no se meta bajo la ladera
  camera3.position.y = Math.max(camera3.position.y, groundM(camera3.position.x, camera3.position.z) + 0.6);
  V.set(tx + Math.cos(yaw) * (car ? 6 : 8) - Math.sin(yaw) * side, gP + hgt + (car ? 0.35 : 0.15) - pitch * 2, tz + Math.sin(yaw) * (car ? 6 : 8) + Math.cos(yaw) * side);
  camera3.lookAt(V);
  const fov = (H > W ? 66 : 56) + clamp(sp - 15, 0, 45) * 0.3 - (aimFoot ? 12 : 0);
  if (Math.abs(camera3.fov - fov) > 0.05) { camera3.fov = lerp(camera3.fov, fov, 1 - Math.exp(-3 * dt)); camera3.updateProjectionMatrix(); }
  cam.x = P.x; cam.y = P.y;
}

// ¿Se ve este punto del mundo (en píxeles 2D) desde la cámara?
function inView(x, y, pad) {
  if (!renderer) return false;
  V2.set(x * M, groundPx(x, y) + 1, y * M);
  const d = V2.distanceTo(camera3.position);
  if (d > 260) return false;
  V2.project(camera3);
  const m = 1 + (pad || 0) * M / Math.max(d, 1);
  return V2.z < 1 && Math.abs(V2.x) < m && Math.abs(V2.y) < m;
}
// Proyección a pantalla para etiquetas del HUD
function toScreen(x, y, h) {
  V2.set(x * M, groundPx(x, y) + h, y * M).project(camera3);
  if (V2.z > 1 || V2.z < -1) return null;
  return { x: (V2.x + 1) / 2 * W, y: (1 - V2.y) / 2 * H, z: V2.z };
}

// ---------------- Dibujo ----------------
function render3d(dt) {
  updateCam3(dt);
  const ld = updateSky();
  const nt = env3.night;
  const fxz = game.state === 'menu' ? PLACES.catedral : (player.car || player);
  const fx0 = fxz.x * M, fz0 = fxz.y * M;
  updateChunks(fx0, fz0);
  // sombra centrada en el jugador y ajustada a texeles para que no tiemble
  const S = sun.shadow.camera.right * 2 / sun.shadow.mapSize.x;
  const sx = Math.round(fx0 / S) * S, sz = Math.round(fz0 / S) * S;
  const sg = groundM(fx0, fz0);
  sun.target.position.set(sx, sg, sz);
  sun.position.set(sx + ld.x * 200, sg + ld.y * 200, sz + ld.z * 200);
  wallMat.emissiveIntensity = nt * 1.6;
  shopMat.emissiveIntensity = nt * 0.75;
  poolMat.opacity = nt * 0.16;
  beamMat.opacity = nt * 0.5;
  lampHeads.material.color.set(nt > 0.1 ? '#ffe0a0' : '#d8d6cc'); if (nt > 0.1) lampHeads.material.color.multiplyScalar(4);
  updateTrafficLights();
  updateBiz(dt);
  updateMonuments();
  if (player.car && !player.car.dead && nt > 0.02) {
    const c = player.car, cs = Math.cos(c.a), sn = Math.sin(c.a), L = c.t.w * M / 2;
    headSpot.intensity = 1.6 * nt;
    const hx = c.x * M + cs * L, hz = c.y * M + sn * L, tx = c.x * M + cs * (L + 14), tz = c.y * M + sn * (L + 14);
    headSpot.position.set(hx, groundM(hx, hz) + 0.8, hz);
    headSpot.target.position.set(tx, groundM(tx, tz), tz);
  } else headSpot.intensity = 0;
  const cx = camera3.position.x, cz = camera3.position.z, TR = LOWQ ? 380 : 560;
  for (const m of treeGroups) m.visible = Math.hypot(m.userData.c[0] - cx, m.userData.c[1] - cz) < TR + 362;
  for (const m of bldBlocks) m.visible = Math.hypot(m.userData.c[0] - cx, m.userData.c[1] - cz) < (LOWQ ? 900 : 1400) + 362;
  syncCars(dt);
  syncPeds();
  syncFx();
  scene.getObjectByName('sky').position.copy(camera3.position);
  mountains.position.set(camera3.position.x, 30, camera3.position.z);
  renderFrame();
}
