// Huesca en 3D con Three.js: terreno, edificios, árboles, farolas, coches, peatones, cielo y luz
// Unidades: 1 = 1 metro. x = este, z = sur (la y de los datos 2D), y = arriba.
const M = 1 / PXM;
THREE.ColorManagement.legacyMode = false;
const LOWQ = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
let renderer = null, scene, camera3, sun, hemi, skyMat, mountains, headSpot;
const cam3 = { yaw: 0, look: 0, lookT: 0, pitch: 0.22, dist: 5, menuA: 0 };
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), CL = new THREE.Color(), CL2 = new THREE.Color();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const tr = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const env3 = { night: 0, day: 1, gold: 0, sunDir: new THREE.Vector3(0.4, 0.8, 0.4) };

// ---------------- Utilidades de geometría ----------------
// Une piezas {g, c, m, lit} en una geometría con colores por vértice; las piezas "lit" van al grupo 1
function mergeParts(list) {
  list.sort((a, b) => (a.lit ? 1 : 0) - (b.lit ? 1 : 0));
  const geos = list.map((p) => { const g = p.g.index ? p.g.toNonIndexed() : p.g.clone(); p.g.dispose(); if (p.m) g.applyMatrix4(p.m); return { g, c: CL.set(p.c).clone(), lit: p.lit }; });
  let n = 0, nb = 0;
  for (const q of geos) { n += q.g.attributes.position.count; if (!q.lit) nb += q.g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const q of geos) {
    const P = q.g.attributes.position.array, N = q.g.attributes.normal.array, k = P.length / 3;
    pos.set(P, o * 3); nor.set(N, o * 3);
    for (let i = 0; i < k; i++) { col[(o + i) * 3] = q.c.r; col[(o + i) * 3 + 1] = q.c.g; col[(o + i) * 3 + 2] = q.c.b; }
    o += k; q.g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.addGroup(0, nb, 0); if (n > nb) g.addGroup(nb, n - nb, 1);
  g.computeBoundingSphere();
  return g;
}
function partsKit() {
  const P = [];
  return {
    P,
    box(w, h, d, x, y, z, c, lit) { P.push({ g: new THREE.BoxGeometry(w, h, d), c, lit, m: tr(x, y, z) }); },
    cyl(r, h, x, y, z, c, seg, axis) { const g = new THREE.CylinderGeometry(r, r, h, seg || 10); if (axis === 'z') g.rotateX(Math.PI / 2); P.push({ g, c, m: tr(x, y, z) }); },
    geo(g, c, m, lit) { P.push({ g, c, m, lit }); },
    // caja con la cara de arriba más estrecha (parabrisas inclinados)
    taper(w, h, d, x, y, z, c, kx, kz, back) {
      const g = new THREE.BoxGeometry(w, h, d), a = g.attributes.position;
      for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * kx - (back || 0)); a.setZ(i, a.getZ(i) * kz); }
      g.computeVertexNormals();
      P.push({ g, c, m: tr(x, y, z) });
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

// ---------------- Arranque de la escena ----------------
function init3d() {
  const cvs = document.getElementById('view');
  renderer = new THREE.WebGLRenderer({ canvas: cvs, antialias: !LOWQ, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOWQ ? 1.25 : 1.5));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xcfdbe6, 0.0026);
  camera3 = new THREE.PerspectiveCamera(60, 1, 0.3, 2400);
  camera3.position.set(PLACES.catedral.x * M, 120, PLACES.catedral.y * M + 200);
  hemi = new THREE.HemisphereLight(0xbcd4f0, 0x7a6a52, 0.8);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  sun.castShadow = true;
  const S = LOWQ ? 45 : 70;
  sun.shadow.mapSize.set(LOWQ ? 1024 : 2048, LOWQ ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 500 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  headSpot = new THREE.SpotLight(0xfff2d0, 0, 70, 0.55, 0.55, 1.2);
  scene.add(headSpot, headSpot.target);
  buildSky();
  buildGroundBase();
  buildBuildings();
  buildTrees();
  buildLamps();
  buildZones();
  buildFx();
  resize3d();
}
function resize3d() {
  if (!renderer) return;
  renderer.setSize(W, H, false);
  camera3.aspect = W / Math.max(1, H); camera3.updateProjectionMatrix();
}

// ---------------- Cielo, montañas y luz ----------------
function buildSky() {
  skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunC; uniform vec3 sunD; uniform float night; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.5));
        col = mix(col, hor * 0.8, clamp(-h * 5.0, 0.0, 1.0));
        float s = max(dot(d, normalize(sunD)), 0.0);
        col += sunC * (pow(s, 1500.0) * 30.0 + pow(s, 60.0) * 0.6 + pow(s, 6.0) * 0.25);
        if (night > 0.01 && h > 0.02) { vec3 q = floor(d * 380.0); float n = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); col += vec3(step(0.9975, n)) * night * 1.4 * h; }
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
}

const SKY = {
  top: [C3('#3b78c9'), C3('#40619a'), C3('#050a1a')],
  hor: [C3('#cfe0ef'), C3('#f4a868'), C3('#18213a')],
};
function C3(h) { return new THREE.Color(h); }
function updateSky() {
  const h = game.hour, f = (h - 6.4) / 14.2, el = Math.sin(Math.PI * clamp(f, -0.15, 1.15));
  const day = smooth(-0.08, 0.2, el), gold = 1 - smooth(0.05, 0.5, el);
  env3.day = day; env3.gold = gold * day; env3.night = darkness(h) / 0.66;
  const sd = env3.sunDir.set(Math.cos(Math.PI * f), Math.max(el, 0.04) * 1.15, 0.5 + 0.25 * el).normalize();
  // colores del cielo: día → atardecer → noche
  const top = CL.copy(SKY.top[0]).lerp(SKY.top[1], gold).lerp(SKY.top[2], 1 - day);
  const hor = CL2.copy(SKY.hor[0]).lerp(SKY.hor[1], gold).lerp(SKY.hor[2], 1 - day);
  skyMat.uniforms.top.value.copy(top); skyMat.uniforms.hor.value.copy(hor);
  skyMat.uniforms.sunD.value.copy(sd);
  skyMat.uniforms.sunC.value.setRGB(1, 0.75 - gold * 0.3, 0.5 - gold * 0.3).multiplyScalar(day);
  skyMat.uniforms.night.value = 1 - day;
  scene.fog.color.copy(hor);
  scene.fog.density = 0.0024 + (1 - day) * 0.0008;
  mountains.material.color.copy(hor).multiplyScalar(0.92).lerp(top, 0.15);
  // Sol (o luna)
  if (day > 0.02) {
    sun.intensity = 1.55 * day;
    sun.color.setRGB(1, 0.93 - gold * 0.3, 0.82 - gold * 0.45);
    V.copy(sd);
  } else {
    sun.intensity = 0.32; sun.color.set('#8ea7e0'); V.set(-0.35, 0.85, -0.4).normalize();
  }
  hemi.color.copy(top).lerp(CL.set('#ffffff'), 0.35);
  hemi.groundColor.set('#6e5c44').multiplyScalar(0.4 + 0.6 * day);
  hemi.intensity = 0.32 + 0.3 * day;
  renderer.toneMappingExposure = 0.95 + (1 - day) * 0.3;
  return V;
}

// ---------------- Terreno ----------------
const CHM = 256, CHP = CHM * PXM, CHNX = Math.ceil(WORLD_W / CHP), CHNY = Math.ceil(WORLD_H / CHP);
const CHRES = LOWQ ? 512 : 1024, CH_RAD = LOWQ ? 220 : 330, CH_MAX = LOWQ ? 14 : 26;
const chunks = new Map();
let chunkGeo = null, maxAniso = 1;
function buildGroundBase() {
  maxAniso = renderer.capabilities.getMaxAnisotropy();
  chunkGeo = new THREE.PlaneGeometry(CHM, CHM); chunkGeo.rotateX(-Math.PI / 2);
  // Todo el mapa en una textura de baja resolución para lo lejano
  const BW = LOWQ ? 2048 : 4096, k = BW / WORLD_W, BH = Math.round(WORLD_H * k);
  const tex = canvasTex(BW, BH, (g) => { g.setTransform(k, 0, 0, k, 0, 0); paintGround(g, { l: 0, t: 0, r: WORLD_W, b: WORLD_H }, false); });
  tex.anisotropy = maxAniso;
  const geo = new THREE.PlaneGeometry(WORLD_W * M, WORLD_H * M); geo.rotateX(-Math.PI / 2);
  const base = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  base.position.set(WORLD_W * M / 2, 0, WORLD_H * M / 2); base.receiveShadow = true;
  scene.add(base);
  // Campos alrededor del mapa
  const outGeo = new THREE.PlaneGeometry(12000, 12000); outGeo.rotateX(-Math.PI / 2);
  const out = new THREE.Mesh(outGeo, new THREE.MeshLambertMaterial({ color: '#b9ab72' }));
  out.position.set(WORLD_W * M / 2, -0.3, WORLD_H * M / 2);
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
    const mesh = new THREE.Mesh(chunkGeo, new THREE.MeshLambertMaterial({ map: tex }));
    mesh.position.set((cx + 0.5) * CHM, 0, (cz + 0.5) * CHM); mesh.receiveShadow = true;
    scene.add(mesh);
    chunks.set(best, { mesh, d: bd });
  }
  if (chunks.size > CH_MAX) {
    let far = -1, fd = -1;
    for (const [k, c] of chunks) if (c.d > fd) { fd = c.d; far = k; }
    const c = chunks.get(far);
    if (c.d > CH_RAD) { scene.remove(c.mesh); c.mesh.material.map.dispose(); c.mesh.material.dispose(); chunks.delete(far); }
  }
}

// ---------------- Edificios ----------------
const FACADE = ['#e8dcc2', '#d9c6a0', '#cfae84', '#e6d2b3', '#c98f6a', '#b8836a', '#efe6d6', '#d8b58e', '#bfa384', '#a9745a', '#e2c9a6', '#c4b6a0', '#d7cfc4', '#b9a58c'];
const KIND_COL = { church: '#cfa66b', hospital: '#e4e7ea', police: '#8d9caa', industrial: '#b4b8bb', station: '#a5b4bf', sport: '#c3c9cf', bull: '#d9bb8c', school: '#c98f6a' };
const TERRA = ['#a8573c', '#b4623f', '#9b4c33', '#bf6d48', '#a3603f'];
let wallMat = null;
const bldBlocks = [];
function facadeTextures() {
  const S = 64, N = 8;
  const draw = (lit) => (g) => {
    g.fillStyle = lit ? '#000' : '#f4f1ea'; g.fillRect(0, 0, S * N, S * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * S, y = j * S, r = hash2(i * 7 + 3, j * 13 + 1);
      if (lit) {
        if (r < 0.36) { g.fillStyle = ['#ffd27a', '#ffe2a8', '#ffc260', '#cfe3ff', '#ffb35c'][(r * 37 | 0) % 5]; g.fillRect(x + 17, y + 13, 30, 38); }
        continue;
      }
      if (!lit) { g.fillStyle = 'rgba(0,0,0,' + (0.03 + r * 0.05) + ')'; g.fillRect(x, y, S, S); }
      g.fillStyle = '#d9d2c4'; g.fillRect(x + 14, y + 10, 36, 44);
      g.fillStyle = r < 0.5 ? '#2f3b46' : '#3a4651'; g.fillRect(x + 17, y + 13, 30, 38);
      g.fillStyle = 'rgba(190,215,235,.35)'; g.fillRect(x + 17, y + 13, 30, 10);
      g.fillStyle = '#e9e4d8'; g.fillRect(x + 12, y + 52, 40, 4);
      if (r > 0.55) { g.fillStyle = r > 0.8 ? '#6d4a33' : '#4f5a3f'; g.fillRect(x + 17, y + 13, 30, 38 * (r - 0.4)); } // persianas
    }
  };
  const map = canvasTex(S * N, S * N, draw(false));
  const em = canvasTex(S * N, S * N, draw(true));
  for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; }
  return { map, em };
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
  if (d < 700) return 11 + Math.floor(r * 4) * 3.1;
  if (d < 1500) return 7 + Math.floor(r * 5) * 3.1;
  return 4.5 + Math.floor(r * 3) * 3;
}
function buildBuildings() {
  const tx = facadeTextures();
  wallMat = new THREE.MeshStandardMaterial({ map: tx.map, vertexColors: true, roughness: 0.92, metalness: 0, emissiveMap: tx.em, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0 });
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const BL = 512 * PXM, NBX = Math.ceil(WORLD_W / BL);
  const blocks = new Map();
  const blk = (k) => { let b = blocks.get(k); if (!b) { b = { wp: [], wn: [], wu: [], wc: [], rp: [], rc: [] }; blocks.set(k, b); } return b; };
  const items = IX.blds.items;
  for (let i = 0; i < items.length; i++) {
    const b = items[i], p = b.pts, n = p.length / 2;
    let area = 0, cx = 0, cy = 0;
    for (let j = 0; j < n; j++) { const k = (j + 1) % n; area += p[j * 2] * p[k * 2 + 1] - p[k * 2] * p[j * 2 + 1]; cx += p[j * 2]; cy += p[j * 2 + 1]; }
    area /= 2; cx /= n; cy /= n;
    const am = Math.abs(area) * M * M, h = bldHeight(b, i, cx, cy, am);
    b.hm = h;
    const B = blk(Math.floor(cy / BL) * NBX + Math.floor(cx / BL));
    const old = dist(cx, cy, CITY.x, CITY.y) * M < 650;
    const wc = CL.set(KIND_COL[b.kind] || FACADE[(hash2(i, 5) * FACADE.length) | 0]);
    const plain = b.kind === 'church' || b.kind === 'bull' || b.kind === 'industrial' || b.kind === 'sport';
    const u0 = Math.floor(hash2(i, 9) * 8) / 8, sgn = area > 0 ? 1 : -1;
    let run = 0;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const x0 = p[j * 2] * M, z0 = p[j * 2 + 1] * M, x1 = p[k * 2] * M, z1 = p[k * 2 + 1] * M;
      const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.05) continue;
      // normal hacia fuera
      const nx = (z1 - z0) / len * sgn, nz = -(x1 - x0) / len * sgn;
      const ua = run / 3.6 / 8 + u0, ub = (run + len) / 3.6 / 8 + u0, vt = h / 3.15 / 8;
      run += len;
      let quad = [[x0, 0, z0, ua, 0], [x1, 0, z1, ub, 0], [x1, h, z1, ub, vt], [x0, 0, z0, ua, 0], [x1, h, z1, ub, vt], [x0, h, z0, ua, vt]];
      // orden de vértices según la normal
      const ex = x1 - x0, ez = z1 - z0, cxn = -ez * h, czn = ex * h; // cruz de (a1-a0) y (b1-a0) en el plano
      if (cxn * nx + czn * nz < 0) quad = [quad[0], quad[2], quad[1], quad[3], quad[5], quad[4]];
      for (const q of quad) {
        B.wp.push(q[0], q[1], q[2]); B.wn.push(nx, 0, nz);
        if (plain) B.wu.push(0.005, 0.005); else B.wu.push(q[3], q[4]);
        const sh = q[1] > 0 ? 1 : 0.8; B.wc.push(wc.r * sh, wc.g * sh, wc.b * sh);
      }
    }
    // tejado
    const ctr = []; for (let j = 0; j < n; j++) ctr.push(new THREE.Vector2(p[j * 2] * M, p[j * 2 + 1] * M));
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(ctr, []); } catch (e) { tris = []; }
    const rcol = CL2.set(b.kind === 'church' ? '#9c5a3e' : old && h < 22 && am < 1500 ? TERRA[(hash2(i, 3) * TERRA.length) | 0] : ['#8e8a84', '#9d978e', '#7e7b78', '#a7a196'][(hash2(i, 4) * 4) | 0]);
    for (const t of tris) {
      let [a, bb, c] = t;
      const A = ctr[a], Bv = ctr[bb], Cv = ctr[c];
      const ny = (Bv.y - A.y) * (Cv.x - A.x) - (Bv.x - A.x) * (Cv.y - A.y);
      if (ny < 0) { const tmp = bb; bb = c; c = tmp; }
      for (const id of [a, bb, c]) { B.rp.push(ctr[id].x, h, ctr[id].y); B.rc.push(rcol.r, rcol.g, rcol.b); }
    }
  }
  for (const [k, B] of blocks) {
    const c = [(k % NBX + 0.5) * 512, (Math.floor(k / NBX) + 0.5) * 512];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.wp, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.wn, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.wu, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.wc, 3));
    const w = new THREE.Mesh(g, wallMat); w.castShadow = w.receiveShadow = true; scene.add(w);
    w.userData.c = c; bldBlocks.push(w);
    if (B.rp.length) {
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(B.rp, 3));
      rg.setAttribute('color', new THREE.Float32BufferAttribute(B.rc, 3));
      rg.computeVertexNormals();
      const r = new THREE.Mesh(rg, roofMat); r.castShadow = r.receiveShadow = true; scene.add(r);
      r.userData.c = c; bldBlocks.push(r);
    }
  }
  buildLandmarks();
}
// Torre de la Catedral (unos 50 m, sobre el lado sur del templo)
function buildLandmarks() {
  const c = PLACES.catedral, K = partsKit();
  const stone = '#cda775', dark = '#8a6a44';
  K.box(9, 34, 9, 0, 17, 0, stone);
  K.box(9.6, 1, 9.6, 0, 34.5, 0, dark);
  K.box(7.6, 9, 7.6, 0, 39.5, 0, stone);
  for (const [x, z] of [[0, 3.85], [0, -3.85], [3.85, 0], [-3.85, 0]]) K.box(x ? 0.3 : 2.4, 4.5, x ? 2.4 : 0.3, x, 39.5, z, '#3a2d20');
  K.box(8.2, 0.8, 8.2, 0, 44.4, 0, dark);
  const cone = new THREE.ConeGeometry(4.3, 7, 4); cone.rotateY(Math.PI / 4);
  K.geo(cone, '#7d6a52', tr(0, 48.3, 0));
  const m = new THREE.Mesh(mergeParts(K.P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  // la torre está al sur-oeste del centro del templo
  m.position.set(c.x * M - 6, 0, c.y * M + 26); m.castShadow = m.receiveShadow = true;
  scene.add(m);
}

// ---------------- Árboles y farolas ----------------
function buildTrees() {
  const BL = 512 * PXM, NBX = Math.ceil(WORLD_W / BL), groups = new Map();
  for (const t of trees) { const k = Math.floor(t.y / BL) * NBX + Math.floor(t.x / BL); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const crownG = new THREE.IcosahedronGeometry(1, 0), trunkG = new THREE.CylinderGeometry(0.13, 0.2, 1, 6);
  trunkG.translate(0, 0.5, 0);
  const crownM = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), trunkM = new THREE.MeshStandardMaterial({ color: '#5a4330', roughness: 1 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const greens = ['#3f7a2e', '#4d8a37', '#5b8f3a', '#3a6d2c', '#6a9a3f', '#477d34'].map((c) => new THREE.Color(c));
  for (const [k, list] of groups) {
    const cx = (k % NBX + 0.5) * 512, cz = (Math.floor(k / NBX) + 0.5) * 512;
    const crown = new THREE.InstancedMesh(crownG, crownM, list.length), trunk = new THREE.InstancedMesh(trunkG, trunkM, list.length);
    list.forEach((t, i) => {
      const r = t.r * M * 0.95, th = 1.6 + r * 0.7, x = t.x * M - cx, z = t.y * M - cz;
      q.setFromAxisAngle(V.set(0, 1, 0), t.c * 6);
      m4.compose(ps.set(x, th + r * 0.85, z), q, sc.set(r, r * 1.05, r)); crown.setMatrixAt(i, m4);
      m4.compose(ps.set(x, 0, z), q, sc.set(1 + r * 0.1, th + r * 0.5, 1 + r * 0.1)); trunk.setMatrixAt(i, m4);
      crown.setColorAt(i, greens[(t.c * greens.length) | 0]);
    });
    for (const m of [crown, trunk]) {
      m.position.set(cx, 0, cz); m.castShadow = true; m.receiveShadow = m === crown;
      m.frustumCulled = false; scene.add(m);
    }
    crown.userData.c = trunk.userData.c = [cx, cz];
    treeGroups.push(crown, trunk);
  }
}
const treeGroups = [];
let lampHeads = null, lampPools = null, poolMat = null, beamMat = null;
function buildLamps() {
  const n = lamps.length, K = partsKit();
  K.cyl(0.09, 6, 0, 3, 0, '#3c3f44', 6);
  K.box(1.2, 0.08, 0.08, 0.6, 6, 0, '#3c3f44');
  const poleG = mergeParts(K.P);
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), n);
  const headG = new THREE.BoxGeometry(0.55, 0.14, 0.3);
  lampHeads = new THREE.InstancedMesh(headG, new THREE.MeshBasicMaterial({ color: '#d8d6cc' }), n);
  const poolG = new THREE.PlaneGeometry(11, 11); poolG.rotateX(-Math.PI / 2);
  poolMat = new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(255,200,120,1)'], [0.4, 'rgba(255,170,80,.45)'], [1, 'rgba(255,150,60,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  lampPools = new THREE.InstancedMesh(poolG, poolMat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
  lamps.forEach((l, i) => {
    const a = hash2(Math.round(l.x), Math.round(l.y)) * TAU, x = l.x * M, z = l.y * M;
    q.setFromAxisAngle(V.set(0, 1, 0), a);
    m4.compose(ps.set(x, 0, z), q, one); poles.setMatrixAt(i, m4);
    const hx = x + Math.cos(-a) * 1.15, hz = z + Math.sin(-a) * 1.15;
    m4.compose(ps.set(hx, 5.9, hz), q, one); lampHeads.setMatrixAt(i, m4);
    m4.compose(ps.set(hx, 0.06, hz), q, one); lampPools.setMatrixAt(i, m4);
  });
  for (const m of [poles, lampHeads, lampPools]) { m.frustumCulled = false; scene.add(m); }
  poles.castShadow = true;
  lampPools.renderOrder = 2;
  beamMat = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 256, (g) => { const gr = g.createLinearGradient(0, 256, 0, 0); gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(54, 256); g.lineTo(74, 256); g.lineTo(128, 0); g.lineTo(0, 0); g.closePath(); g.fill(); }),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2,
  });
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
    const geo = new THREE.PlaneGeometry(r * 2, r * 2); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.position.set(z.x * M, 0.05, z.y * M); m.receiveShadow = true;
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
  const tracerG = new THREE.BufferGeometry(); tracerG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
  const tracers = new THREE.LineSegments(tracerG, new THREE.LineBasicMaterial({ color: '#fff0a0', transparent: true, opacity: 0.9 }));
  tracers.frustumCulled = false; scene.add(tracers);
  // Partículas (humo, fuego, chispas)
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
    ring, glowMat, chev, money: mergeParts(K1.P), health: mergeParts(K2.P), herb: mergeParts(K3.P), tracers, points, pmat,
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
  if (!fx.mats[col]) fx.mats[col] = { glow: fx.glowMat(col), solid: new THREE.MeshBasicMaterial({ color: col }) };
  const m = fx.mats[col]; m.glow.uniforms.t.value = game.time;
  o.cyl.material = m.glow; o.chev.material = m.solid;
  o.cyl.visible = r > 0; o.cyl.position.set(x * M, 0, y * M); o.cyl.scale.set(r, h, r);
  o.chev.visible = !!chevron;
  o.chev.position.set(x * M, (chevY || h + 1.2) + Math.sin(game.time * 3) * 0.25, y * M); o.chev.rotation.y = game.time * 2;
}
function pickMesh(geo, x, y, hgt, spin) {
  let o = fx.pick[fx.pickUsed];
  if (!o) { o = new THREE.Mesh(geo, [fx.pickMat]); o.castShadow = true; scene.add(o); fx.pick.push(o); }
  fx.pickUsed++;
  o.geometry = geo; o.visible = true;
  o.position.set(x * M, hgt + Math.sin(game.time * 3 + x) * 0.12, y * M); o.rotation.y = spin ? game.time * 2 + x : 0;
}

// ---------------- Coches ----------------
const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 });
const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const carGeoCache = new Map(), carObjs = new Map();
function carGeo(type, col, dead) {
  const key = type + col + (dead ? 'x' : '');
  let g = carGeoCache.get(key); if (g) return g;
  const t = CAR_TYPES[type], L = t.w * M, Wd = t.h * M, K = partsKit();
  const body = dead ? '#2b2725' : col, dark = '#1b1c1f', glass = dead ? '#0e0e0e' : '#1f2a33', tire = '#141414', rim = dead ? '#333' : '#9aa0a8';
  const wheel = (x, z, r, w) => { K.cyl(r, w, x, r, z, tire, 14, 'z'); K.cyl(r * 0.6, w + 0.02, x, r, z, rim, 8, 'z'); };
  const lights = (y, hw, front) => {
    if (dead) return;
    for (const s of [-1, 1]) {
      K.box(0.06, 0.16, hw, L / 2 + 0.02, y, s * Wd * 0.33, '#fff7d6', true);
      K.box(0.06, 0.16, hw, -L / 2 - 0.02, y + (front ? 0 : 0.05), s * Wd * 0.34, '#ff1e1e', true);
    }
  };
  if (type === 'bus') {
    K.box(L, 2.5, Wd, 0, 1.6, 0, body);
    K.box(L * 0.9, 0.95, Wd + 0.04, -L * 0.03, 2.15, 0, glass);
    K.box(0.06, 1.5, Wd * 0.9, L / 2 + 0.01, 1.95, 0, glass);
    K.box(L * 0.98, 0.14, Wd * 0.92, 0, 2.92, 0, '#e9e9e9');
    K.box(L * 0.3, 0.3, Wd * 0.6, -L * 0.2, 3.1, 0, '#d8d8d8');
    for (const x of [L * 0.33, -L * 0.3]) for (const s of [-1, 1]) wheel(x, s * (Wd / 2 - 0.2), 0.5, 0.35);
    lights(0.8, 0.35);
  } else if (type === 'furgoneta') {
    K.box(L, 0.7, Wd, 0, 0.7, 0, body);
    K.box(L * 0.72, 1.35, Wd, -L * 0.14, 1.72, 0, body);
    K.box(L * 0.24, 0.62, Wd * 0.9, L * 0.32, 1.35, 0, glass);
    K.box(L * 0.24, 0.1, Wd * 0.92, L * 0.31, 1.71, 0, body);
    K.box(0.14, 0.26, Wd * 0.98, L / 2, 0.45, 0, dark); K.box(0.14, 0.26, Wd * 0.98, -L / 2, 0.45, 0, dark);
    for (const x of [L * 0.32, -L * 0.3]) for (const s of [-1, 1]) wheel(x, s * (Wd / 2 - 0.15), 0.38, 0.28);
    lights(0.78, 0.3);
  } else if (type === 'tractor') {
    K.box(L * 0.55, 0.75, Wd * 0.42, L * 0.2, 1.0, 0, body);
    K.box(L * 0.38, 1.2, Wd * 0.62, -L * 0.17, 1.95, 0, glass);
    K.box(L * 0.42, 0.12, Wd * 0.7, -L * 0.17, 2.6, 0, body);
    K.box(L * 0.4, 0.5, Wd * 0.5, -L * 0.17, 1.15, 0, body);
    K.cyl(0.07, 0.8, L * 0.33, 1.8, Wd * 0.12, '#222', 6);
    for (const s of [-1, 1]) { wheel(-L * 0.22, s * (Wd / 2 - 0.25), 0.85, 0.5); wheel(L * 0.32, s * (Wd / 2 - 0.3), 0.48, 0.32); }
    lights(1.2, 0.18, true);
  } else {
    const sport = type === 'deportivo', y0 = sport ? 0.25 : 0.3, ch = sport ? 0.5 : 0.62;
    K.box(L, ch, Wd, 0, y0 + ch / 2, 0, body);
    K.box(L * 0.3, 0.08, Wd * 0.96, L * 0.32, y0 + ch + 0.02, 0, body); // capó
    const cl = sport ? 0.4 : 0.5, cw = L * (sport ? 0.42 : 0.5), cx = sport ? -L * 0.08 : -L * 0.05;
    K.taper(cw, cl, Wd * 0.86, cx, y0 + ch + cl / 2, 0, glass, sport ? 0.55 : 0.66, 0.9, cw * 0.04);
    K.taper(cw * 0.7, 0.07, Wd * 0.8, cx - cw * 0.04, y0 + ch + cl + 0.02, 0, body, 0.97, 0.98);
    K.box(cw * 0.05, cl * 0.92, Wd * 0.87, cx - cw * 0.06, y0 + ch + cl / 2 - 0.02, 0, body); // pilar central
    K.box(0.14, 0.24, Wd * 0.98, L / 2, y0 + 0.14, 0, dark); K.box(0.14, 0.24, Wd * 0.98, -L / 2, y0 + 0.14, 0, dark);
    K.box(L * 0.98, 0.16, Wd + 0.02, 0, y0 + 0.08, 0, dark); // faldón
    for (const x of [L * 0.31, -L * 0.31]) for (const s of [-1, 1]) wheel(x, s * (Wd / 2 - 0.13), sport ? 0.34 : 0.35, 0.27);
    if (type === 'policia' && !dead) { for (const s of [-1, 1]) K.box(L * 0.92, 0.14, 0.02, 0, y0 + ch * 0.6, s * (Wd / 2 + 0.01), '#1d4fa0'); K.box(0.6, 0.1, 0.25, cx, y0 + ch + cl + 0.12, 0, '#222'); }
    if (type === 'taxi' && !dead) { K.box(0.5, 0.16, 0.24, cx, y0 + ch + cl + 0.15, 0, '#21a24b'); for (const s of [-1, 1]) K.box(L * 0.8, 0.08, 0.02, 0, y0 + ch * 0.55, s * (Wd / 2 + 0.01), '#c8202f'); }
    if (sport && !dead) K.box(0.25, 0.06, Wd * 0.9, -L / 2 + 0.15, y0 + ch + 0.25, 0, dark);
    lights(y0 + ch * 0.62, Wd * 0.2);
  }
  g = mergeParts(K.P); carGeoCache.set(key, g);
  return g;
}
let sirenGeo = null;
function makeCarObj(c) {
  const g = new THREE.Group(); g.rotation.order = 'YZX';
  const mesh = new THREE.Mesh(carGeo(c.type, c.col, c.dead), [carMat, lightMat]);
  mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh);
  const o = { g, col: c.col, dead: !!c.dead, pf: 0, roll: 0, pitch: 0 };
  if (!c.dead) {
    const L = c.t.w * M;
    const beamG = new THREE.PlaneGeometry(9, 18); beamG.rotateX(-Math.PI / 2); beamG.rotateY(-Math.PI / 2); beamG.translate(L / 2 + 9, 0, 0);
    o.beam = new THREE.Mesh(beamG, beamMat); o.beam.position.y = -0.0; o.beam.renderOrder = 3;
    g.add(o.beam);
    if (c.type === 'policia') {
      if (!sirenGeo) sirenGeo = new THREE.BoxGeometry(0.2, 0.14, 0.22);
      o.sb = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: '#16357a' }));
      o.sr = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: '#7a1010' }));
      const y = 0.3 + 0.62 + 0.5 + 0.2, x = -c.t.w * M * 0.05;
      o.sb.position.set(x, y, -0.14); o.sr.position.set(x, y, 0.14);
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
    o.roll = lerp(o.roll, clamp(-lat * 0.012, -0.08, 0.08), 1 - Math.exp(-6 * dt));
    o.pitch = lerp(o.pitch, clamp(-acc * 0.003, -0.05, 0.05), 1 - Math.exp(-5 * dt));
    o.g.position.set(c.x * M, 0, c.y * M);
    o.g.rotation.set(o.roll, -c.a, o.pitch);
    if (o.beam) o.beam.visible = env3.night > 0.05 && !!c.driver;
    if (o.sb) {
      const on = c.ai && c.ai.chase && Math.floor(game.time * 8) % 2;
      o.sb.material.color.set(c.ai && c.ai.chase ? (on ? '#4a8bff' : '#0c1f55') : '#16357a');
      o.sr.material.color.set(c.ai && c.ai.chase ? (on ? '#3a0808' : '#ff3030') : '#7a1010');
    }
  }
  for (const [id, o] of carObjs) if (!seen.has(id)) { scene.remove(o.g); carObjs.delete(id); }
}

// ---------------- Personas ----------------
const pedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const pedGeoCache = new Map(), pedObjs = new Map();
let legGeo = null;
function pedGeo(p, isPlayer) {
  const key = p.col + p.skin + p.hair + (p.cop ? 'c' : '') + (p.fiesta ? 'f' : '') + (isPlayer ? 'p' : '');
  let g = pedGeoCache.get(key); if (g) return g;
  const K = partsKit();
  K.box(0.26, 0.62, 0.44, 0, 1.22, 0, p.col);
  if (p.fiesta) { K.box(0.27, 0.1, 0.45, 0, 0.98, 0, '#1f9a4a'); K.box(0.27, 0.1, 0.1, 0, 1.46, 0, '#1f9a4a'); }
  if (isPlayer) K.box(0.27, 0.4, 0.06, 0.0, 1.25, 0, '#2b2b33');
  for (const s of [-1, 1]) { K.box(0.13, 0.56, 0.12, 0, 1.2, s * 0.29, p.col); K.box(0.12, 0.12, 0.11, 0, 0.88, s * 0.29, p.skin); }
  K.box(0.24, 0.26, 0.22, 0.01, 1.67, 0, p.skin);
  K.box(0.26, 0.1, 0.24, -0.01, 1.82, 0, p.cop ? '#14213d' : p.hair);
  K.box(0.08, 0.16, 0.24, -0.1, 1.72, 0, p.cop ? '#14213d' : p.hair);
  if (p.cop) K.box(0.36, 0.04, 0.3, 0.04, 1.86, 0, '#14213d');
  K.box(0.24, 0.1, 0.4, 0, 0.92, 0, '#2b2b33');
  g = mergeParts(K.P); pedGeoCache.set(key, g);
  return g;
}
function makePedObj(p, isPlayer) {
  if (!legGeo) { const K = partsKit(); K.box(0.18, 0.86, 0.17, 0, -0.43, 0, '#2b2d36'); K.box(0.26, 0.1, 0.17, 0.04, -0.82, 0, '#1a1a1a'); legGeo = mergeParts(K.P); }
  const root = new THREE.Group(), body = new THREE.Group();
  const torso = new THREE.Mesh(pedGeo(p, isPlayer), pedMat); torso.castShadow = true;
  const l1 = new THREE.Mesh(legGeo, pedMat), l2 = new THREE.Mesh(legGeo, pedMat);
  l1.position.set(0, 0.88, -0.11); l2.position.set(0, 0.88, 0.11); l1.castShadow = l2.castShadow = true;
  body.add(torso, l1, l2); root.add(body); scene.add(root);
  return { root, body, l1, l2, key: p };
}
function placePed(o, p, moving, run) {
  o.root.position.set(p.x * M, 0, p.y * M);
  o.root.rotation.y = -p.a;
  if (p.state === 'down') { o.body.rotation.z = Math.PI / 2; o.body.position.y = 0.16; o.l1.rotation.z = o.l2.rotation.z = 0; return; }
  o.body.rotation.z = 0; o.body.position.y = 0;
  const s = moving ? Math.sin(p.anim * (run ? 11 : 7)) * (run ? 0.75 : 0.45) : 0;
  o.l1.rotation.z = s; o.l2.rotation.z = -s;
  o.body.position.y = moving ? Math.abs(Math.cos(p.anim * (run ? 11 : 7))) * 0.05 : 0;
}
let playerObj = null;
function syncPeds() {
  const seen = new Set();
  const P = player.car || player;
  for (const p of peds) {
    if (Math.abs(p.x - P.x) > 1600 || Math.abs(p.y - P.y) > 1600) continue;
    let o = pedObjs.get(p.id);
    if (!o) { o = makePedObj(p, false); pedObjs.set(p.id, o); }
    seen.add(p.id);
    const sp = Math.hypot(p.vx, p.vy);
    placePed(o, p, sp > 3, sp > 35);
  }
  for (const [id, o] of pedObjs) if (!seen.has(id)) { scene.remove(o.root); pedObjs.delete(id); }
  if (!playerObj) playerObj = makePedObj(player, true);
  playerObj.root.visible = player.onFoot && !player.car;
  if (playerObj.root.visible) {
    const sp = Math.hypot(player.vx, player.vy);
    placePed(playerObj, player.dead ? { ...player, state: 'down' } : player, sp > 3, sp > 50);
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
    pickMesh(p.type === 'money' ? fx.money : fx.health, p.x, p.y, 0.7, true);
  }
  for (let i = fx.used; i < fx.pool.length; i++) { fx.pool[i].cyl.visible = false; fx.pool[i].chev.visible = false; }
  for (let i = fx.pickUsed; i < fx.pick.length; i++) fx.pick[i].visible = false;
  // trazadoras
  const tp = fx.tracers.geometry.attributes.position, ta = tp.array;
  let n = 0;
  for (const b of bullets) {
    if (n >= 64) break;
    const l = Math.hypot(b.vx, b.vy) || 1;
    ta.set([b.x * M, 1.3, b.y * M, (b.x - b.vx / l * 24) * M, 1.3, (b.y - b.vy / l * 24) * M], n * 6); n++;
  }
  fx.tracers.geometry.setDrawRange(0, n * 2); tp.needsUpdate = true;
  // partículas
  const g = fx.points.geometry, pa = g.attributes.position.array, sa = g.attributes.size.array, ca = g.attributes.rgba.array;
  let k = 0;
  for (const p of parts) {
    if (k >= 700) break;
    const life = clamp(p.life / p.max, 0, 1);
    let h = 1, size = p.size * M * 2, a = life;
    if (p.grow) { h = 0.6 + (1 - life) * 3.5; size = p.size * M * 2 * (1.6 - life) * 1.6; a = life * 0.55; }
    else if (p.drag === 1) { h = 0.8 + (1 - life) * 2.2; size *= 1.4; }
    else if (p.drag === 0) { h = 1.3; size *= 1.5; }
    pa[k * 3] = p.x * M; pa[k * 3 + 1] = h; pa[k * 3 + 2] = p.y * M;
    sa[k] = size;
    CL.set(p.col); ca[k * 4] = CL.r; ca[k * 4 + 1] = CL.g; ca[k * 4 + 2] = CL.b; ca[k * 4 + 3] = a;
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
    camera3.position.set(c.x * M + Math.cos(a) * 230, 95, c.y * M + 40 + Math.sin(a) * 230);
    camera3.lookAt(c.x * M, 18, c.y * M + 40);
    cam.x = (camera3.position.x + c.x * M) / 2 * PXM; cam.y = (camera3.position.z + c.y * M) / 2 * PXM;
    return;
  }
  const P = player.car || player, car = !!player.car;
  const head = car ? player.car.a : player.a;
  const sp = car ? Math.abs(player.car.fwd) * M : 0;
  // el coche: la cámara sigue el rumbo con retraso
  const k = car ? (sp > 2 ? 3.2 : 1.2) : 9;
  cam3.yaw += angDiff(cam3.yaw, head) * (1 - Math.exp(-k * dt));
  cam3.lookT -= dt;
  if (cam3.lookT < 0) cam3.look *= Math.exp(-3 * dt);
  if (!car) cam3.look = 0;
  const yaw = cam3.yaw + cam3.look;
  const L = car ? player.car.t.w * M : 0;
  const tall = H > W ? 1.45 : 1;
  const want = (car ? 4.5 + L * 0.85 + sp * 0.035 : 4.2) * tall;
  const hgt = car ? 1.2 + L * 0.12 : 1.55;
  const tx = P.x * M, tz = P.y * M;
  // la cámara no atraviesa edificios
  let allowed = want;
  for (let d = 0.8; d <= want; d += 0.4) {
    if (solidPx((tx - Math.cos(yaw) * d) * PXM, (tz - Math.sin(yaw) * d) * PXM)) { allowed = Math.max(1.2, d - 0.5); break; }
  }
  cam3.dist = allowed < cam3.dist ? allowed : lerp(cam3.dist, allowed, 1 - Math.exp(-2 * dt));
  const pitch = clamp(cam3.pitch + (car ? 0.06 : 0), -0.25, 0.9);
  const cd = cam3.dist * Math.cos(pitch), ch = hgt + cam3.dist * Math.sin(pitch) + (car ? 0.9 : 0.35);
  const sh = game.shake * 0.02;
  camera3.position.set(tx - Math.cos(yaw) * cd + (R() - 0.5) * sh, ch + (R() - 0.5) * sh, tz - Math.sin(yaw) * cd + (R() - 0.5) * sh);
  // en a pie, el personaje queda algo a la izquierda (al hombro) para ver por dónde se apunta
  const side = car ? 0 : 0.4;
  camera3.position.x += -Math.sin(yaw) * side; camera3.position.z += Math.cos(yaw) * side;
  V.set(tx + Math.cos(yaw) * (car ? 6 : 8) - Math.sin(yaw) * side, hgt + (car ? 0.4 : 0.2) - pitch * 2, tz + Math.sin(yaw) * (car ? 6 : 8) + Math.cos(yaw) * side);
  camera3.lookAt(V);
  const fov = (H > W ? 70 : 62) + clamp(sp - 15, 0, 45) * 0.28;
  if (Math.abs(camera3.fov - fov) > 0.05) { camera3.fov = lerp(camera3.fov, fov, 1 - Math.exp(-3 * dt)); camera3.updateProjectionMatrix(); }
  cam.x = P.x; cam.y = P.y;
}

// ¿Se ve este punto del mundo (en píxeles 2D) desde la cámara?
function inView(x, y, pad) {
  if (!renderer) return false;
  V2.set(x * M, 1, y * M);
  const d = V2.distanceTo(camera3.position);
  if (d > 260) return false;
  V2.project(camera3);
  const m = 1 + (pad || 0) * M / Math.max(d, 1);
  return V2.z < 1 && Math.abs(V2.x) < m && Math.abs(V2.y) < m;
}
// Proyección a pantalla para etiquetas del HUD
function toScreen(x, y, h) {
  V2.set(x * M, h, y * M).project(camera3);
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
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx + ld.x * 200, ld.y * 200, sz + ld.z * 200);
  wallMat.emissiveIntensity = nt * 1.6;
  poolMat.opacity = nt * 0.65;
  beamMat.opacity = nt * 0.55;
  lampHeads.material.color.set(nt > 0.1 ? '#ffe0a0' : '#d8d6cc');
  // Faros del jugador
  if (player.car && !player.car.dead && nt > 0.02) {
    const c = player.car, cs = Math.cos(c.a), sn = Math.sin(c.a), L = c.t.w * M / 2;
    headSpot.intensity = 3.2 * nt;
    headSpot.position.set(c.x * M + cs * L, 1.0, c.y * M + sn * L);
    headSpot.target.position.set(c.x * M + cs * (L + 25), 0, c.y * M + sn * (L + 25));
  } else headSpot.intensity = 0;
  const cx = camera3.position.x, cz = camera3.position.z, TR = LOWQ ? 380 : 560;
  for (const m of treeGroups) m.visible = Math.hypot(m.userData.c[0] - cx, m.userData.c[1] - cz) < TR + 362;
  for (const m of bldBlocks) m.visible = Math.hypot(m.userData.c[0] - cx, m.userData.c[1] - cz) < (LOWQ ? 900 : 1400) + 362;
  syncCars(dt);
  syncPeds();
  syncFx();
  scene.getObjectByName('sky').position.copy(camera3.position);
  mountains.position.set(camera3.position.x, 0, camera3.position.z);
  renderer.render(scene, camera3);
}
