// Monumentos de Huesca hechos a medida: sustituyen al edificio genérico de OpenStreetMap
// y se ajustan a su planta real (rectángulo orientado que la envuelve).
// Ejes locales del modelo: +x hacia la fachada principal, z a lo ancho, y hacia arriba (metros).
const MONUMENTS = [];
let monStone = null, monGlow = null;

// ---------------- Planta real ----------------
function polyContains(p, x, y) {
  let ins = false;
  for (let i = 0, n = p.length / 2, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function bldAt(x, y, maxD) {
  let best = null, bd = (maxD || 20) * PXM;
  for (const b of IX.blds.items) {
    if (x < b.bb[0] || x > b.bb[2] || y < b.bb[1] || y > b.bb[3]) continue;
    if (polyContains(b.pts, x, y)) return b;
  }
  for (const b of IX.blds.items) {
    const cx = (b.bb[0] + b.bb[2]) / 2, cy = (b.bb[1] + b.bb[3]) / 2, d = dist(cx, cy, x, y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
// rectángulo de área mínima que envuelve la planta (en metros)
function obb(p) {
  const n = p.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ex = p[j * 2] - p[i * 2], ey = p[j * 2 + 1] - p[i * 2 + 1], l = Math.hypot(ex, ey);
    if (l < 1) continue;
    const ux = ex / l, uy = ey / l;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < n; k++) { const x = p[k * 2], y = p[k * 2 + 1], a = x * ux + y * uy, b = -x * uy + y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uy, a: (a0 + a1) / 2, b: (b0 + b1) / 2, hu: (a1 - a0) / 2, hv: (b1 - b0) / 2 };
  }
  const o = best;
  return { cx: (o.a * o.ux - o.b * o.uy) * M, cz: (o.a * o.uy + o.b * o.ux) * M, ux: o.ux, uy: o.uy, hu: o.hu * M, hv: o.hv * M };
}
// orienta el modelo: +x hacia el punto `face` (plaza o calle de la fachada principal)
function monFrame(b, face) {
  const o = obb(b.pts), fx = face.x * M - o.cx, fz = face.y * M - o.cz;
  const du = fx * o.ux + fz * o.uy, dv = -fx * o.uy + fz * o.ux;
  let ax, ay, D, S;
  if (Math.abs(du) / o.hu > Math.abs(dv) / o.hv) { const s = Math.sign(du) || 1; ax = o.ux * s; ay = o.uy * s; D = o.hu * 2; S = o.hv * 2; }
  else { const s = Math.sign(dv) || 1; ax = -o.uy * s; ay = o.ux * s; D = o.hv * 2; S = o.hu * 2; }
  // suelo: el punto más bajo de la planta, para que no quede flotando en la ladera
  let g = 1e9; const p = b.pts;
  for (let k = 0; k < p.length; k += 2) g = Math.min(g, groundM(p[k] * M, p[k + 1] * M));
  g = Math.min(g, groundM(o.cx, o.cz));
  return { x: o.cx, z: o.cz, a: Math.atan2(ay, ax), D, S, g };
}

// ---------------- Piezas ----------------
// prisma con perfil (z, y) extruido a lo largo de x: tejados a dos aguas, frontones…
function prismX(K, pts, len, x, y, z, c, mat) {
  const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2);
  K.geo(g, c, tr(x, y, z), mat);
}
// perfil (x, y) extruido a lo ancho (z)
function prismZ(K, pts, wid, x, y, z, c, mat) {
  const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: wid, bevelEnabled: false });
  g.translate(0, 0, -wid / 2);
  K.geo(g, c, tr(x, y, z), mat);
}
const gable = (K, len, wid, h, x, y, z, c) => prismX(K, [[-wid / 2 - 0.4, 0], [wid / 2 + 0.4, 0], [0, h]], len, x, y, z, c);
function hipRoof(K, D, S, h, x, y, z, c) {
  const g = new THREE.ConeGeometry(1, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(D / Math.SQRT2 * 1.06, h, S / Math.SQRT2 * 1.06); g.translate(0, h / 2, 0);
  K.geo(g, c, tr(x, y, z));
}
// arco de medio punto o apuntado mirando a +x (para portadas y soportales)
function archFront(K, x, y, z, w, h, c, mat) {
  K.box(0.06, h - w / 2, w, x, y + (h - w / 2) / 2, z, c, mat);
  const g = new THREE.CircleGeometry(w / 2, 14, 0, Math.PI); g.rotateY(Math.PI / 2);
  K.geo(g, c, tr(x + 0.03, y + h - w / 2, z), mat);
}
// hileras de ventanas en una fachada que mira a +x (o a -x con dir = -1), o a ±z
function windowsX(K, x, z0, z1, ys, w, h, step, c, mat, dir) {
  for (const y of ys) for (let z = z0 + step / 2; z <= z1 - step / 2 + 0.01; z += step) K.box(0.12, h, w, x + 0.05 * (dir || 1), y, z, c, mat);
}
function windowsZ(K, z, x0, x1, ys, w, h, step, c, mat, dir) {
  for (const y of ys) for (let x = x0 + step / 2; x <= x1 - step / 2 + 0.01; x += step) K.box(w, h, 0.12, x, y, z + 0.05 * (dir || 1), c, mat);
}

// ---------------- Modelos ----------------
const MON_BUILD = {
  // Catedral de la Transfiguración: gótica, con la portada de arquivoltas bajo el alero de madera,
  // rosetón, contrafuertes con pináculos y la torre campanario
  catedral(K, D, S) {
    const st = '#cfab78', st2 = '#b8935f', roof = '#8c5a3c';
    const side = 15, nave = 23, nw = S * 0.42;
    K.box(D, side, S, 0, side / 2, 0, st);
    K.box(D * 0.96, nave, nw, -D * 0.02, nave / 2, 0, st);
    gable(K, D * 0.96, nw, 5, -D * 0.02, nave, 0, roof);
    for (const s of [-1, 1]) {
      prismX(K, [[0, 0], [s * (S / 2 - nw / 2), 0], [0, 4.5]].map(([a, b]) => [a, b]), D * 0.98, 0, side, s * nw / 2, roof);
      for (let x = -D / 2 + 4; x < D / 2 - 4; x += 6.5) {
        K.box(1.4, side + 3, 1.6, x, (side + 3) / 2, s * (S / 2 + 0.6), st2);
        const pin = new THREE.ConeGeometry(0.6, 2.6, 4); K.geo(pin, st2, tr(x, side + 4.3, s * (S / 2 + 0.6)));
        K.box(2.2, 6, 0.1, x + 3.2, side - 6, s * (S / 2 + 0.05), '#3a3028', 1);
      }
      windowsZ(K, s * (nw / 2 + 0.02), -D / 2 + 5, D / 2 - 5, [nave - 5], 1.6, 4.5, 6.5, '#3a3028', 1, s);
    }
    // fachada principal
    const fx = D / 2;
    K.box(1.6, 27, nw + 6, fx, 13.5, 0, st);
    prismZ(K, [[-0.8, 0], [0.8, 0], [0.8, 0.1]], 0.1, fx, 27, 0, st);
    prismX(K, [[-(nw + 6) / 2, 0], [(nw + 6) / 2, 0], [0, 6]], 1.6, fx, 27, 0, st);
    // arquivoltas
    for (let i = 0; i < 6; i++) {
      const r = 4.2 - i * 0.45, tor = new THREE.TorusGeometry(r, 0.22, 6, 18, Math.PI); tor.rotateY(Math.PI / 2);
      K.geo(tor, i % 2 ? st2 : '#d9bb8c', tr(fx + 0.85 - i * 0.12, 7.5, 0));
      for (const s of [-1, 1]) K.box(0.4, 7.5, 0.4, fx + 0.85 - i * 0.12, 3.75, s * r, i % 2 ? st2 : '#d9bb8c');
    }
    K.box(0.2, 7, 4.6, fx + 0.1, 3.5, 0, '#3b2a1c');
    const tym = new THREE.CircleGeometry(2.2, 14, 0, Math.PI); tym.rotateY(Math.PI / 2); K.geo(tym, '#a88a5c', tr(fx + 0.15, 7.5, 0));
    // alero mudéjar de madera sobre la portada
    K.box(3.2, 0.35, 12, fx + 1.4, 13.2, 0, '#5a3a22');
    for (let z = -5.5; z <= 5.5; z += 1.1) K.box(2.6, 0.35, 0.25, fx + 1.1, 12.8, z, '#4a2f1b');
    // rosetón
    const ros = new THREE.CylinderGeometry(2.6, 2.6, 0.2, 24); ros.rotateZ(Math.PI / 2); K.geo(ros, '#e8a548', tr(fx + 0.85, 20, 0), 1);
    const rr2 = new THREE.TorusGeometry(2.7, 0.3, 6, 24); rr2.rotateY(Math.PI / 2); K.geo(rr2, st2, tr(fx + 0.9, 20, 0));
    // torre campanario en la esquina norte
    const tz = -(S / 2 - 4.5), tx = -D / 2 + 6;
    K.box(9, 36, 9, tx, 18, tz, st);
    for (let y = 8; y < 36; y += 7) K.box(9.3, 0.35, 9.3, tx, y, tz, st2);
    K.box(9.6, 1, 9.6, tx, 36.5, tz, st2);
    const oct = new THREE.CylinderGeometry(4, 4.2, 9, 8); K.geo(oct, st, tr(tx, 41.5, tz));
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; K.box(0.3, 4.5, 1.6, tx + Math.cos(a) * 4.05, 41.5, tz + Math.sin(a) * 4.05, '#2a2118'); }
    K.box(9.2, 0.6, 9.2, tx, 46.3, tz, st2);
    const cap = new THREE.ConeGeometry(4.6, 6, 8); K.geo(cap, '#7d6a52', tr(tx, 49.6, tz));
    K.box(0.2, 2.2, 0.2, tx, 53.6, tz, '#3a3a3a'); K.box(0.2, 0.2, 1.2, tx, 54.2, tz, '#3a3a3a');
    return 55;
  },
  // Ayuntamiento: palacio renacentista con dos torreones, galería de arquillos y gran alero
  ayuntamiento(K, D, S) {
    const w = '#d1b085', d2 = '#a8865c', roof = '#9a5a3a', win = '#2e2a26';
    K.box(D, 15, S, 0, 7.5, 0, w);
    K.box(D + 0.4, 0.6, S + 0.4, 0, 5, 0, d2);
    windowsX(K, D / 2, -S / 2 + 2, S / 2 - 2, [8.5], 1.4, 2.6, 3.4, win, 2);
    for (let z = -S / 2 + 4; z <= S / 2 - 4; z += 3.4) K.box(0.6, 0.15, 2, D / 2 + 0.3, 7.1, z, '#2b2b2b');
    for (let z = -S / 2 + 2.2; z <= S / 2 - 2.2; z += 1.6) archFront(K, D / 2 + 0.02, 12, z, 1, 2, win, 0);
    for (let z = -4; z <= 4; z += 4) archFront(K, D / 2 + 0.02, 0, z, 2.4, 4, '#3a2a1c', 0);
    K.box(2.4, 0.6, S + 2.4, D / 2 - 0.2, 15.1, 0, '#5a3a22');
    hipRoof(K, D + 1.4, S + 1.4, 3.5, 0, 15.3, 0, roof);
    for (const s of [-1, 1]) {
      const z = s * (S / 2 - 3);
      K.box(6.2, 21, 6.2, D / 2 - 3, 10.5, z, w);
      windowsX(K, D / 2, z - 1, z + 1, [9, 13, 17.5], 1.3, 2.2, 2, win, 2);
      K.box(6.8, 0.5, 6.8, D / 2 - 3, 21, z, '#5a3a22');
      hipRoof(K, 6.8, 6.8, 3, D / 2 - 3, 21.2, z, roof);
    }
    return 25;
  },
  // San Pedro el Viejo: románico, ábsides semicirculares, torre octogonal
  sanpedro(K, D, S) {
    const st = '#c9a374', roof = '#9c5c3b';
    const nw = Math.min(S, 14);
    K.box(D * 0.8, 12, nw, D * 0.1, 6, 0, st);
    gable(K, D * 0.8, nw, 4, D * 0.1, 12, 0, roof);
    for (const z of [-nw * 0.3, 0, nw * 0.3]) {
      const r = z ? 2.4 : 3.6, ap = new THREE.CylinderGeometry(r, r, z ? 7 : 10, 16, 1, false, 0, Math.PI); ap.rotateY(Math.PI);
      K.geo(ap, st, tr(-D * 0.3, z ? 3.5 : 5, z));
      const ac = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI, 0, Math.PI / 2); ac.rotateY(Math.PI); K.geo(ac, roof, tr(-D * 0.3, z ? 7 : 10, z));
    }
    archFront(K, D / 2 + 0.02, 0, 0, 3, 5, '#3a2a1c', 0);
    for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(1.6 + i * 0.3, 0.16, 5, 14, Math.PI); t.rotateY(Math.PI / 2); K.geo(t, '#b8935f', tr(D / 2 + 0.1, 3.5, 0)); }
    windowsZ(K, nw / 2 + 0.02, -D * 0.25, D * 0.45, [8.5], 0.6, 1.8, 4, '#2a2118', 1, 1);
    // claustro (patio porticado)
    if (S > nw + 6) {
      const cz = nw / 2 + (S - nw) / 2, cw = S - nw - 1;
      for (const [x0, z0, along] of [[-D * 0.35, cz - cw / 2, 1], [-D * 0.35, cz + cw / 2, 1]]) for (let x = x0; x < D * 0.35; x += 2) K.box(0.35, 2.4, 0.35, x, 1.2, z0, '#d6b98c');
      K.box(D * 0.7, 0.5, cw, 0, 2.6, cz, '#a65a3a');
    }
    const tw = new THREE.CylinderGeometry(3, 3.2, 24, 8); K.geo(tw, st, tr(-D * 0.1, 12, -nw / 2 - 1));
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; K.box(0.25, 2.4, 1.1, -D * 0.1 + Math.cos(a) * 3.02, 20, -nw / 2 - 1 + Math.sin(a) * 3.02, '#2a2118'); }
    const cap = new THREE.ConeGeometry(3.4, 4, 8); K.geo(cap, roof, tr(-D * 0.1, 26, -nw / 2 - 1));
    return 28;
  },
  // Basílica de San Lorenzo: barroca, de ladrillo, con su alta torre
  sanlorenzo(K, D, S) {
    const br = '#b8744e', br2 = '#9c5c3b', roof = '#8a4e34';
    K.box(D, 18, S, 0, 9, 0, br);
    gable(K, D, S * 0.6, 5, 0, 18, 0, roof);
    for (const s of [-1, 1]) prismX(K, [[0, 0], [s * S * 0.2, 0], [0, 2.5]], D, 0, 18, s * S * 0.3, roof);
    const cup = new THREE.SphereGeometry(5, 16, 8, 0, TAU, 0, Math.PI / 2); K.geo(cup, '#7d6a52', tr(-D * 0.15, 23, 0));
    K.cyl(5.1, 3, -D * 0.15, 21.5, 0, br, 16);
    // fachada con portada de piedra y hornacina
    K.box(0.8, 22, S, D / 2, 11, 0, br);
    prismX(K, [[-S / 2, 0], [S / 2, 0], [0, 5]], 0.8, D / 2, 22, 0, br);
    K.box(0.4, 9, 6, D / 2 + 0.5, 4.5, 0, '#d9c29a');
    archFront(K, D / 2 + 0.75, 0, 0, 3, 5.5, '#3a2a1c', 0);
    K.box(0.4, 2.6, 1.6, D / 2 + 0.7, 7.8, 0, '#6d5a44');
    windowsZ(K, S / 2 + 0.02, -D / 2 + 3, D / 2 - 3, [13], 1.4, 3, 5, '#2a2118', 1, 1);
    windowsZ(K, -S / 2 - 0.02, -D / 2 + 3, D / 2 - 3, [13], 1.4, 3, 5, '#2a2118', 1, -1);
    // torre de ladrillo por cuerpos
    const tx = D / 2 - 4, tz = S / 2 + 3.5;
    K.box(7, 30, 7, tx, 15, tz, br);
    for (let y = 6; y < 30; y += 6) K.box(7.4, 0.4, 7.4, tx, y, tz, br2);
    K.box(6, 7, 6, tx, 33.5, tz, br);
    for (const [x, z] of [[3.02, 0], [-3.02, 0], [0, 3.02], [0, -3.02]]) K.box(x ? 0.1 : 1.8, 4, x ? 1.8 : 0.1, tx + x, 33.5, tz + z, '#2a2118');
    const c1 = new THREE.SphereGeometry(3, 12, 6, 0, TAU, 0, Math.PI / 2); K.geo(c1, '#6e5a45', tr(tx, 37, tz));
    K.cyl(0.7, 2.5, tx, 40.5, tz, br, 8); const c2 = new THREE.ConeGeometry(0.9, 2, 8); K.geo(c2, '#6e5a45', tr(tx, 42.6, tz));
    return 44;
  },
  // Círculo Oscense: palacete modernista con torreón coronado por cúpula
  circulo(K, D, S) {
    const w = '#eadfc4', d2 = '#c8b48c', win = '#2e3236';
    K.box(D, 14, S, 0, 7, 0, w);
    for (const y of [0.6, 5, 9.5]) K.box(D + 0.3, 0.4, S + 0.3, 0, y, 0, d2);
    windowsX(K, D / 2, -S / 2 + 1.5, S / 2 - 1.5, [7.2, 11.6], 1.3, 2.6, 2.6, win, 2);
    for (let z = -S / 2 + 2.8; z <= S / 2 - 2.8; z += 2.6) archFront(K, D / 2 + 0.02, 0.6, z, 1.6, 3.6, win, 2);
    windowsZ(K, S / 2 + 0.02, -D / 2 + 1.5, D / 2 - 1.5, [7.2, 11.6], 1.3, 2.6, 2.6, win, 2, 1);
    windowsZ(K, -S / 2 - 0.02, -D / 2 + 1.5, D / 2 - 1.5, [7.2, 11.6], 1.3, 2.6, 2.6, win, 2, -1);
    for (let z = -S / 2 + 0.5; z <= S / 2 - 0.5; z += 1) K.box(0.25, 1, 0.25, D / 2 - 0.2, 14.5, z, d2);
    K.box(D + 0.6, 0.5, S + 0.6, 0, 14.1, 0, d2);
    const tz = S / 2 - 3.5, tx = D / 2 - 3.5;
    K.box(7, 19, 7, tx, 9.5, tz, w);
    windowsX(K, D / 2, tz - 1, tz + 1, [7.2, 11.6, 16], 1.4, 2.4, 2, win, 2);
    K.cyl(3.4, 2, tx, 20, tz, d2, 16);
    const dome = new THREE.SphereGeometry(3.3, 16, 8, 0, TAU, 0, Math.PI / 2); dome.scale(1, 1.25, 1); K.geo(dome, '#5f7a7f', tr(tx, 21, tz));
    K.cyl(0.4, 2, tx, 26, tz, d2, 8);
    K.box(1.2, 1.2, 8, D / 2 + 1.6, 0.6, 0, '#bfae8a');
    return 27;
  },
  // Teatro Olimpia: fachada clara con marquesina y rótulo luminoso
  olimpia(K, D, S) {
    const w = '#e6d8bb', d2 = '#c2ab80';
    K.box(D, 16, S, 0, 8, 0, w);
    K.box(1, 19, S, D / 2, 9.5, 0, w);
    prismX(K, [[-S / 2, 0], [S / 2, 0], [S / 2 - 2, 2.5], [-S / 2 + 2, 2.5]], 1, D / 2, 19, 0, d2);
    for (let z = -S / 2 + 2; z <= S / 2 - 2; z += 3) archFront(K, D / 2 + 0.52, 7, z, 1.6, 6, '#2e3236', 2);
    K.box(2.6, 0.4, S * 0.8, D / 2 + 1.6, 4.6, 0, '#2a2a2e');
    K.box(0.2, 0.9, S * 0.8, D / 2 + 2.9, 5.2, 0, '#ffd36b', 1);
    for (let z = -S / 2 + 2; z <= S / 2 - 2; z += 2.2) K.box(0.1, 3.6, 1.6, D / 2 + 0.55, 1.8, z, '#4a3a2a');
    return 22;
  },
  // Torreón del Amparo: torre de la muralla, de piedra, con almenas
  torreon(K, D, S) {
    const st = '#b59a74', s2 = '#9c8160';
    K.box(D, 13, S, 0, 6.5, 0, st);
    for (let y = 2; y < 13; y += 0.9) K.box(D + 0.04, 0.05, S + 0.04, 0, y, 0, s2);
    for (const [ax, len, isX] of [[D / 2, S, 1], [-D / 2, S, 1], [S / 2, D, 0], [-S / 2, D, 0]]) for (let t = -len / 2 + 0.6; t < len / 2; t += 1.6) {
      if (isX) K.box(0.8, 1.2, 0.8, ax - Math.sign(ax) * 0.4, 13.6, t, st); else K.box(0.8, 1.2, 0.8, t, 13.6, ax - Math.sign(ax) * 0.4, st);
    }
    K.box(0.12, 1.6, 0.6, D / 2 + 0.05, 8, 0, '#2a2118');
    return 15;
  },
};

// Lugares: nombre del punto de interés, modelo y hacia dónde mira la fachada principal
const MON_LIST = [
  ['Iglesia Catedral de la Transfiguración del Señor', 'catedral', 'Plaza de la Catedral'],
  ['Ayuntamiento de Huesca', 'ayuntamiento', 'Plaza de la Catedral'],
  ['Iglesia de San Pedro el Viejo', 'sanpedro', 'Plaza de San Pedro'],
  ['Basílica Real y Parroquial de San Lorenzo', 'sanlorenzo', 'Plaza de San Lorenzo'],
  ['Edificio del Círculo Oscense', 'circulo', 'Plaza de Navarra'],
  ['Teatro Olimpia', 'olimpia', null],
  ['Torreón del Amparo', 'torreon', null],
];
function claimMonuments() {
  for (const [poi, kind, faceName] of MON_LIST) {
    const p = poiPos(poi), b = bldAt(p.x, p.y, 25);
    if (!b || b.custom) continue;
    // fachada: hacia la plaza indicada, o hacia la calle más cercana
    let face = faceName ? poiPos(faceName) : null;
    if (!face || dist(face.x, face.y, p.x, p.y) > 250 * PXM) face = nearOpen(p.x, p.y, [ROAD, PLAZA, WALK]);
    b.custom = kind;
    MONUMENTS.push({ b, kind, face, name: poi });
  }
}
function buildMonuments() {
  monStone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.5 });
  monGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mats = [monStone, monGlow, glassMat, monStone];
  for (const m of MONUMENTS) {
    const f = monFrame(m.b, m.face), K = partsKit();
    // zócalo que baja hasta el suelo en las laderas
    K.box(f.D, 6, f.S, 0, -3, 0, '#9c8a6c');
    m.h = MON_BUILD[m.kind](K, f.D, f.S);
    m.b.hm = m.h;
    const mesh = new THREE.Mesh(mergeParts(K.P), mats);
    mesh.position.set(f.x, f.g - 0.15, f.z); mesh.rotation.y = -f.a;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh); m.mesh = mesh;
  }
  buildPorticoes();
  buildPajaritas();
  buildFountain();
}
function updateMonuments() {
  if (!monGlow) return;
  const nt = env3.night;
  monGlow.color.setScalar(0.22 + nt * 1.5);
}

// Soportales de la Plaza de López Allué: arcos en los bajos de las casas que dan a la plaza
function buildPorticoes() {
  const c = poiPos('Plaza de López Allué'), K = partsKit(), R2 = 45 * PXM;
  for (const b of IX.blds.items) {
    if (b.custom || dist((b.bb[0] + b.bb[2]) / 2, (b.bb[1] + b.bb[3]) / 2, c.x, c.y) > R2 + 30 * PXM) continue;
    const p = b.pts, n = p.length / 2;
    let area = 0; for (let j = 0; j < n; j++) { const k = (j + 1) % n; area += p[j * 2] * p[k * 2 + 1] - p[k * 2] * p[j * 2 + 1]; }
    const sg = area > 0 ? 1 : -1;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, x0 = p[j * 2], y0 = p[j * 2 + 1], x1 = p[k * 2], y1 = p[k * 2 + 1], L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 4 * PXM) continue;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (dist(mx, my, c.x, c.y) > R2) continue;
      // normal hacia fuera del edificio
      const nx = sg * (y1 - y0) / L, ny = -sg * (x1 - x0) / L;
      const tt = tileAtPx(mx + nx * 2 * PXM, my + ny * 2 * PXM);
      if (tt !== PLAZA && tt !== WALK) continue;
      const Lm = L * M, cnt = Math.max(1, Math.round(Lm / 3.4)), step = Lm / cnt;
      const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      for (let i = 0; i <= cnt; i++) {
        const px = (x0 + ux * (i * step) / M + nx * 0.25 / M) * M, pz = (y0 + uy * (i * step) / M + ny * 0.25 / M) * M;
        const g = groundM(px, pz);
        K.box(0.5, 3.6, 0.5, px, g + 1.8, pz, '#d8c39c');
        if (i < cnt) {
          const ax = px + ux * step / 2, az = pz + uy * step / 2, ang = Math.atan2(uy, ux);
          const arch = new THREE.TorusGeometry(step / 2 - 0.25, 0.22, 5, 12, Math.PI);
          arch.rotateY(-ang);
          K.geo(arch, '#d8c39c', tr(ax, g + 3.4, az));
          const back = new THREE.BoxGeometry(step - 0.4, 3.9, 0.08); back.rotateY(-ang);
          K.geo(back, '#2f2a25', tr(ax - nx * 0.2, g + 1.95, az - ny * 0.2));
          const beam = new THREE.BoxGeometry(step, 0.5, 0.7); beam.rotateY(-ang);
          K.geo(beam, '#cbb48a', tr(ax, g + 4.75, az));
        }
      }
    }
  }
  if (!K.P.length) return;
  const m = new THREE.Mesh(mergeParts(K.P), [monStone, monGlow, glassMat, monStone]); m.castShadow = m.receiveShadow = true; scene.add(m);
}

// Monumento a las Pajaritas (Parque Miguel Servet): la gran pajarita de papel de hormigón
function buildPajaritas() {
  const p = poiPos('Monumento a Las Pajaritas'), K = partsKit(), white = '#f1efe8';
  const tri = (a, b, c, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3)); g.computeVertexNormals(); K.geo(g, col); };
  // cuerpo (rombo plegado), cabeza y cola levantadas
  const H = 1.2;
  tri([0, H, 0], [2.2, H + 1.2, 0.9], [-2.2, H + 1.2, 0.9], white);
  tri([0, H, 0], [2.2, H + 1.2, -0.9], [-2.2, H + 1.2, -0.9], '#e2dfd6');
  tri([2.2, H + 1.2, 0.9], [2.2, H + 1.2, -0.9], [0, H, 0], '#ebe8df');
  tri([-2.2, H + 1.2, 0.9], [-2.2, H + 1.2, -0.9], [0, H, 0], '#ebe8df');
  tri([1.6, H + 1, 0], [3.0, H + 4.2, 0.12], [2.4, H + 1.6, 0.6], white);
  tri([1.6, H + 1, 0], [3.0, H + 4.2, -0.12], [2.4, H + 1.6, -0.6], '#e2dfd6');
  tri([3.0, H + 4.2, 0], [3.8, H + 3.7, 0], [3.0, H + 3.4, 0.1], white);
  tri([-1.6, H + 1, 0], [-3.4, H + 3.2, 0.12], [-2.4, H + 1.6, 0.7], white);
  tri([-1.6, H + 1, 0], [-3.4, H + 3.2, -0.12], [-2.4, H + 1.6, -0.7], '#e2dfd6');
  K.box(2.4, 1.2, 1.4, 0, 0.6, 0, '#9e9a90');
  const m = new THREE.Mesh(mergeParts(K.P), [new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })]);
  m.position.set(p.x * M, groundM(p.x * M, p.y * M), p.y * M); m.rotation.y = 0.6; m.castShadow = true; scene.add(m);
}

// Fuente de la Plaza de Navarra: pilón redondo, pedestal y surtidores
let fountainJets = null;
function buildFountain() {
  const c = MON_FOUNTAIN; if (!c) return;
  const K = partsKit(), x = c.x * M, z = c.y * M, g = groundM(x, z);
  const ring = new THREE.TorusGeometry(5.2, 0.35, 8, 40); ring.rotateX(Math.PI / 2); K.geo(ring, '#d6c8aa', tr(0, 0.5, 0));
  K.cyl(5.2, 0.3, 0, 0.15, 0, '#bfb193', 40);
  K.cyl(1.4, 1.2, 0, 0.6, 0, '#cbbd9e', 16);
  K.cyl(0.6, 2.4, 0, 2.4, 0, '#d6c8aa', 12);
  K.cyl(1.6, 0.3, 0, 3.6, 0, '#cbbd9e', 16);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; K.box(0.5, 1.6, 0.5, Math.cos(a) * 1.0, 2.0, Math.sin(a) * 1.0, '#7d8a86'); K.geo(new THREE.SphereGeometry(0.22, 8, 6), '#7d8a86', tr(Math.cos(a) * 1.0, 3.0, Math.sin(a) * 1.0)); }
  const m = new THREE.Mesh(mergeParts(K.P), [monStone]); m.position.set(x, g, z); m.castShadow = m.receiveShadow = true; scene.add(m);
  const wg = new THREE.CircleGeometry(5, 40); wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: '#3b7f93', roughness: 0.08, metalness: 0.2, envMapIntensity: 1.4, transparent: true, opacity: 0.85 }));
  water.position.set(x, g + 0.55, z); scene.add(water);
  const jg = new THREE.CylinderGeometry(0.05, 0.25, 2.4, 8, 1, true);
  fountainJets = new THREE.Group();
  const jm = new THREE.MeshBasicMaterial({ color: '#dff3ff', transparent: true, opacity: 0.45, depthWrite: false });
  const top = new THREE.Mesh(jg, jm); top.position.set(0, 4.9, 0); fountainJets.add(top);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, j = new THREE.Mesh(jg, jm); j.scale.set(0.6, 0.7, 0.6); j.position.set(Math.cos(a) * 3.4, 1.3, Math.sin(a) * 3.4); j.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); fountainJets.add(j); }
  fountainJets.position.set(x, g, z); scene.add(fountainJets);
}
// La fuente ocupa sitio en el mapa: se marca como obstáculo y se apartan los puntos del juego que caigan dentro
let MON_FOUNTAIN = null;
function claimFountain() {
  const p = poiPos('Plaza de Navarra');
  const q = nearOpen(p.x, p.y, [PLAZA]);
  if (!q || dist(q.x, q.y, p.x, p.y) > 25 * PXM) return;
  const r = 6 * PXM, tx = Math.floor(q.x / T), ty = Math.floor(q.y / T), rt = Math.ceil(r / T);
  // solo si hay sitio de plaza alrededor (no en mitad de una calle)
  let plaza = 0, tot = 0;
  for (let y = ty - rt - 2; y <= ty + rt + 2; y++) for (let x = tx - rt - 2; x <= tx + rt + 2; x++) { tot++; if (tileAt(x, y) === PLAZA || tileAt(x, y) === WALK) plaza++; }
  if (plaza / tot < 0.75) return;
  MON_FOUNTAIN = q;
  for (let y = ty - rt; y <= ty + rt; y++) for (let x = tx - rt; x <= tx + rt; x++) if (Math.hypot((x + 0.5) * T - q.x, (y + 0.5) * T - q.y) < r - 2) tiles[y * MW + x] = BLD;
  const fix = (o) => { if (o && o.x !== undefined && dist(o.x, o.y, q.x, q.y) < r + 3 * PXM) { const n = nearOpen(o.x + (o.x - q.x) * 0.2 + 10 * PXM, o.y, [PLAZA, WALK, ROAD]); o.x = n.x; o.y = n.y; } };
  for (const k in PLACES) { const v = PLACES[k]; if (Array.isArray(v)) v.forEach(fix); else fix(v); }
  ZONES.forEach(fix);
}
