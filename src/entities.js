// Vehículos, peatones, policía, balas y partículas
let uid = 0;
const cars = [], peds = [], bullets = [], parts = [], pickups = [], bombs = [];

// Medidas reales en píxeles (8 px = 1 m): w = largo, h = ancho. max en px/s (km/h = max / 8 * 3.6),
// acc en px/s², r = radio de giro mínimo en metros
const CAR_TYPES = {
  compacto: { w: 33, h: 14.4, max: 335, acc: 62, r: 5.1, hp: 100, m: 1, cols: ['#c9c9c6', '#1f1f22', '#e9e7e1', '#8a1c1c', '#2b4f8a', '#6d7378', '#3d5b3b', '#b23a24', '#d7d3c7'] },
  berlina: { w: 38, h: 14.8, max: 390, acc: 70, r: 5.6, hp: 120, m: 1.2, cols: ['#1c2330', '#7c8187', '#c8cacc', '#5a1518', '#0f3d44', '#efeeea', '#2a2a2c'] },
  todoterreno: { w: 36.8, h: 15.2, max: 360, acc: 64, r: 5.7, hp: 140, m: 1.5, cols: ['#2a2a2c', '#e9e7e1', '#6d7378', '#3d4a3b', '#1c2a44', '#7a5a3a'] },
  deportivo: { w: 36, h: 15.6, max: 530, acc: 105, r: 5.4, hp: 90, m: 1, cols: ['#f2c200', '#c8161a', '#ff6a00', '#1f7ad0', '#e8e8e8'] },
  furgoneta: { w: 41, h: 16, max: 310, acc: 50, r: 6, hp: 160, m: 1.6, cols: ['#f2f2f0', '#d9d4c8', '#3f5f8f', '#2f4f35'] },
  taxi: { w: 38, h: 14.8, max: 380, acc: 66, r: 5.6, hp: 110, m: 1.2, cols: ['#f4f4f1'] },
  bus: { w: 96, h: 20.4, max: 215, acc: 30, r: 10.5, hp: 300, m: 4, cols: ['#c8202f'] },
  tractor: { w: 35, h: 19, max: 95, acc: 32, r: 5, hp: 220, m: 2, cols: ['#2e7d34', '#c62f1c'] },
  policia: { w: 38.5, h: 14.8, max: 450, acc: 88, r: 5.6, hp: 160, m: 1.4, cols: ['#f2f4f8'] },
  // dos ruedas: moto de 2,1 m, scooter de 1,9 m y bici de 1,75 m
  moto: { w: 17, h: 6.4, max: 470, acc: 115, r: 3.2, hp: 60, m: 0.45, two: true, cols: ['#c8161a', '#1f1f22', '#f2f2f0', '#1f5fd0', '#2f8a3a', '#f2a200'] },
  scooter: { w: 15, h: 6, max: 250, acc: 75, r: 2.6, hp: 45, m: 0.35, two: true, cols: ['#e9e4d6', '#8fc6c0', '#c4302b', '#2b2b2b', '#f2c200'] },
  bici: { w: 14, h: 4.8, max: 120, acc: 42, r: 2.2, hp: 30, m: 0.25, two: true, pedal: true, cols: ['#1f6fd0', '#c4302b', '#2b2b2b', '#e8e8e8', '#2f8a3a'] },
  // helicóptero sanitario de 11,5 m (solo en el helipuerto del Hospital San Jorge)
  heli: { w: 92, h: 22, max: 420, acc: 95, r: 4, hp: 240, m: 3, air: true, cols: ['#eef0f2'] },
};
const TRAFFIC_MIX = [['compacto', 24], ['berlina', 18], ['todoterreno', 8], ['furgoneta', 11], ['taxi', 8], ['deportivo', 5], ['bus', 4], ['tractor', 4], ['policia', 4], ['moto', 6], ['scooter', 5], ['bici', 3]];
function pickType() {
  let s = R() * 100;
  for (const [t, w] of TRAFFIC_MIX) { s -= w; if (s <= 0) return t; }
  return 'compacto';
}

function makeCar(type, x, y, a, col) {
  const t = CAR_TYPES[type];
  const c = { kind: 'car', type, t, x, y, a, vx: 0, vy: 0, fwd: 0, col: col || pick(t.cols), hp: t.hp, driver: null, ai: null, dead: false, burn: 0, id: ++uid, stuck: 0, rev: 0, keep: false, copCd: 0, wheel: 0 };
  if (t.two) c.rider = { col: pick(SHIRT), skin: pick(SKIN), hair: pick(HAIR), helmet: pick(['#1d1d1f', '#e8e8e8', '#c4302b', '#1f5fd0', '#f2c200']) };
  if (t.air) { c.h3 = groundPx(x, y); c.rotor = 0; c.vz = 0; c.tilt = 0; c.bank = 0; c.spin = 0; }
  cars.push(c);
  return c;
}

const SKIN = ['#f1c9a5', '#e0ac7e', '#c68a5b', '#8d5a3b', '#f6d7bd'];
const HAIR = ['#2b1d14', '#5a3a22', '#a0703c', '#d9c08a', '#1a1a1a', '#8a8a8a'];
const SHIRT = ['#3e7cb1', '#c0392b', '#27ae60', '#8e44ad', '#e67e22', '#34495e', '#16a085', '#d35400', '#7f8c8d', '#f1c40f'];
function makePed(x, y, cop) {
  const fiesta = !cop && R() < 0.15; // traje de San Lorenzo: blanco y verde
  const p = { kind: 'ped', x, y, a: R() * TAU, vx: 0, vy: 0, state: cop ? 'cop' : 'walk', dir: pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), t: rr(1, 4), anim: R() * 10, col: cop ? '#22427a' : fiesta ? '#f7f7f2' : pick(SHIRT), skin: pick(SKIN), hair: pick(HAIR), fiesta, cop: !!cop, hp: cop ? 40 : 25, flee: 0, tx: 0, ty: 0, cd: rr(0.5, 1.5), touch: 0, id: ++uid };
  peds.push(p);
  return p;
}

// ---------------- Física de coches ----------------
function surfaceAt(x, y) {
  const t = tileAtPx(x, y);
  return t === ROAD || t === WALK || t === PLAZA || t === PARKING || t === GROUND ? 1 : t === TRACK ? 0.85 : t === FIELD ? 0.55 : 0.65;
}

function carPhysics(c, thr, steer, hb, dt) {
  const t = c.t, cs = Math.cos(c.a), sn = Math.sin(c.a);
  let fwd = c.vx * cs + c.vy * sn, lat = -c.vx * sn + c.vy * cs;
  const surf = surfaceAt(c.x, c.y), maxF = t.max * surf * (c.hp < 30 ? 0.7 : 1);
  if (thr > 0) fwd += t.acc * thr * dt * (fwd < 0 ? 2.2 : 1);
  else if (thr < 0) {
    if (fwd > 20) fwd += t.acc * 1.7 * thr * dt;
    else fwd += t.acc * 0.6 * thr * dt;
  }
  // la gravedad empuja cuesta abajo (cuando el coche está en marcha)
  if (thr || Math.abs(fwd) > 4) fwd -= 9.8 * PXM * 0.75 * slopeAt(c.x, c.y, cs, sn) * dt;
  if (fwd > maxF) fwd = lerp(fwd, maxF, 1 - Math.exp(-3 * dt));
  if (fwd < -maxF * 0.35) fwd = -maxF * 0.35;
  fwd *= Math.exp(-(thr === 0 ? 0.16 : 0.03) * dt);
  if (thr === 0 && Math.abs(fwd) < 30) fwd *= Math.exp(-5 * dt);
  if (hb) fwd *= Math.exp(-1.6 * dt);
  lat *= Math.exp(-(hb ? 1.4 : 9) * dt);
  c.wheel = lerp(c.wheel, steer, 1 - Math.exp(-10 * dt));
  // giro limitado por el radio mínimo (despacio) y por el agarre lateral (deprisa)
  const v = Math.abs(fwd), yaw = Math.min(v / (t.r * PXM), 100 * surf / Math.max(v, 1));
  c.a += c.wheel * yaw * Math.sign(fwd) * (hb ? 1.6 : 1) * dt;
  const nc = Math.cos(c.a), ns = Math.sin(c.a);
  c.vx = fwd * nc - lat * ns;
  c.vy = fwd * ns + lat * nc;
  c.fwd = fwd;
  c.x += c.vx * dt; c.y += c.vy * dt;
  if (hb && Math.abs(lat) > 120 && R() < 0.5) puff(c.x - nc * t.w / 2, c.y - ns * t.w / 2, '#2a2a2a', 0.5, 4);
}

// Helicóptero: thr adelante/atrás, yaw girar, lift subir (+1) o bajar (-1)
const airborne = (c) => c.t.air && c.h3 - groundPx(c.x, c.y) > 0.4;
function heliPhysics(c, thr, yaw, lift, dt) {
  const t = c.t, g = groundPx(c.x, c.y);
  c.rotor = lerp(c.rotor, c.driver && !c.dead ? 1 : 0, 1 - Math.exp(-0.7 * dt));
  c.spin += c.rotor * 28 * dt;
  const power = c.rotor > 0.8, air = c.h3 - g > 0.4;
  c.vz = lerp(c.vz, power ? lift * 7 : (air ? -4 : 0), 1 - Math.exp(-2.2 * dt));
  c.h3 += c.vz * dt;
  if (c.h3 < g) { if (c.vz < -9) damageCar(c, (-c.vz - 9) * 12); c.h3 = g; c.vz = 0; }
  c.h3 = Math.min(c.h3, g + 160);
  const cs = Math.cos(c.a), sn = Math.sin(c.a);
  let fwd = c.vx * cs + c.vy * sn, lat = -c.vx * sn + c.vy * cs;
  if (air && power) { fwd += thr * t.acc * dt; c.a += yaw * 1.4 * dt; }
  fwd *= Math.exp(-(air ? 0.45 : 6) * dt); lat *= Math.exp(-(air ? 1.6 : 6) * dt);
  fwd = clamp(fwd, -t.max * 0.3, t.max);
  c.tilt = lerp(c.tilt, air ? thr * 0.2 : 0, 1 - Math.exp(-3 * dt));
  c.bank = lerp(c.bank, air ? yaw * 0.22 : 0, 1 - Math.exp(-3 * dt));
  const nc = Math.cos(c.a), ns = Math.sin(c.a);
  c.vx = fwd * nc - lat * ns; c.vy = fwd * ns + lat * nc; c.fwd = fwd;
  c.x += c.vx * dt; c.y += c.vy * dt;
  c.x = clamp(c.x, 40, WORLD_W - 40); c.y = clamp(c.y, 40, WORLD_H - 40);
}

// ---------------- Granadas ----------------
function throwGrenade(x, y, a, h0) {
  const sp = 15 * PXM;
  bombs.push({ x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, z: h0 + 1.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 6, t: 2.4 });
}
function explodeAt(x, y, owner) {
  Sfx.boom(); shake(10);
  for (let i = 0; i < 30; i++) { const a = R() * TAU, s = rr(40, 240); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rr(0.3, 1), max: 1, size: rr(5, 12), col: pick(['#ffcc33', '#ff7b1c', '#e03b12', '#555']), drag: 2.5 }); }
  for (let i = 0; i < 10; i++) puff(x + rr(-16, 16), y + rr(-16, 16), '#3a3a3a', 2, 16);
  for (const o of cars) if (!airborne(o) && dist(o.x, o.y, x, y) < 90) { damageCar(o, 90 - dist(o.x, o.y, x, y) * 0.5); o.lastHit = owner; const a = Math.atan2(o.y - y, o.x - x); o.vx += Math.cos(a) * 160; o.vy += Math.sin(a) * 160; }
  for (const p of peds) if (dist(p.x, p.y, x, y) < 80) { knockPed(p, Math.atan2(p.y - y, p.x - x), 220); if (owner === 'player') crime(p.cop ? 4 : 2, p.x, p.y, p.cop); }
  if (player.onFoot && dist(player.x, player.y, x, y) < 80) { player.hp -= 60 - dist(player.x, player.y, x, y) * 0.5; flash(0.6); }
  if (owner === 'player') crime(2, x, y);
}
function updateBombs(dt) {
  for (const b of bombs) {
    b.t -= dt;
    b.vz -= 9.8 * dt;
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    if (solidPx(nx, ny)) { b.vx *= -0.4; b.vy *= -0.4; } else { b.x = nx; b.y = ny; }
    b.z += b.vz * dt;
    const g = groundPx(b.x, b.y);
    if (b.z < g + 0.08) { b.z = g + 0.08; b.vz = Math.abs(b.vz) > 1.5 ? -b.vz * 0.35 : 0; b.vx *= 0.6; b.vy *= 0.6; }
    if (b.t <= 0) explodeAt(b.x, b.y, 'player');
  }
  for (let i = bombs.length - 1; i >= 0; i--) if (bombs[i].t <= 0) bombs.splice(i, 1);
}

function circleVsWorld(x, y, r) {
  let px = 0, py = 0, hit = false;
  const tx0 = Math.floor((x - r) / T), tx1 = Math.floor((x + r) / T), ty0 = Math.floor((y - r) / T), ty1 = Math.floor((y + r) / T);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (!SOLID(tileAt(tx, ty))) continue;
    const cx0 = x + px, cy0 = y + py, rx = tx * T, ry = ty * T;
    const qx = clamp(cx0, rx, rx + T), qy = clamp(cy0, ry, ry + T);
    let dx = cx0 - qx, dy = cy0 - qy, d = Math.hypot(dx, dy);
    if (d === 0) {
      const l = cx0 - rx, rt = rx + T - cx0, u = cy0 - ry, dn = ry + T - cy0, m = Math.min(l, rt, u, dn);
      if (m === l) { px -= l + r; } else if (m === rt) { px += rt + r; } else if (m === u) { py -= u + r; } else { py += dn + r; }
      hit = true;
    } else if (d < r) {
      px += (dx / d) * (r - d); py += (dy / d) * (r - d); hit = true;
    }
  }
  return hit ? { dx: px, dy: py } : null;
}

function carCircles(c) {
  const n = Math.max(2, Math.round(c.t.w / c.t.h)), r = c.t.h / 2;
  const cs = Math.cos(c.a), sn = Math.sin(c.a), out = [];
  for (let i = 0; i < n; i++) {
    const off = -c.t.w / 2 + r + (i * (c.t.w - 2 * r)) / (n - 1);
    out.push({ x: c.x + cs * off, y: c.y + sn * off, r });
  }
  return out;
}

function carWorld(c) {
  if (c.t.air && c.h3 - groundPx(c.x, c.y) > 18) return; // el helicóptero vuela por encima de casi todo
  let tx = 0, ty = 0, hit = false;
  for (const ci of carCircles(c)) {
    const res = circleVsWorld(ci.x + tx, ci.y + ty, ci.r);
    if (res) { tx += res.dx; ty += res.dy; hit = true; }
  }
  if (!hit) return;
  c.x += tx; c.y += ty;
  const L = Math.hypot(tx, ty) || 1, nx = tx / L, ny = ty / L, vn = c.vx * nx + c.vy * ny;
  if (vn < 0) {
    c.vx -= vn * nx * 1.3; c.vy -= vn * ny * 1.3;
    c.vx *= 0.85; c.vy *= 0.85;
    const imp = -vn;
    if (imp > 140) {
      damageCar(c, (imp - 140) * 0.12);
      if (c.driver === 'player') { Sfx.crash(imp / 600); shake(imp / 120); if (imp > 380) player.hp -= (imp - 380) * 0.05; }
      for (let i = 0; i < 4; i++) spark(c.x - nx * c.t.h / 2, c.y - ny * c.t.h / 2);
    }
  }
}

function carCar(a, b) {
  if (Math.abs(a.x - b.x) > 110 || Math.abs(a.y - b.y) > 110) return;
  if ((a.t.air && airborne(a)) || (b.t.air && airborne(b))) return;
  const ca = carCircles(a), cb = carCircles(b);
  for (const p of ca) for (const q of cb) {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), rs = p.r + q.r;
    if (d >= rs || d === 0) continue;
    const nx = dx / d, ny = dy / d, ov = rs - d, ma = a.dead ? a.t.m * 2 : a.t.m, mb = b.dead ? b.t.m * 2 : b.t.m;
    a.x -= nx * ov * mb / (ma + mb); a.y -= ny * ov * mb / (ma + mb);
    b.x += nx * ov * ma / (ma + mb); b.y += ny * ov * ma / (ma + mb);
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel < 0) {
      const j = (-1.25 * rel) / (1 / ma + 1 / mb);
      a.vx -= (j / ma) * nx; a.vy -= (j / ma) * ny;
      b.vx += (j / mb) * nx; b.vy += (j / mb) * ny;
      const imp = -rel;
      if (imp > 120) {
        damageCar(a, (imp - 120) * 0.08); damageCar(b, (imp - 120) * 0.08);
        spark((p.x + q.x) / 2, (p.y + q.y) / 2);
        if (a.driver === 'player' || b.driver === 'player') {
          Sfx.crash(imp / 500); shake(imp / 150);
          const other = a.driver === 'player' ? b : a;
          if (other.driver === 'cop' && imp > 200) crime(3, other.x, other.y, true);
          else if (other.driver === 'npc' && imp > 250 && R() < 0.4) Sfx.horn();
        }
      }
    }
    return;
  }
}

function damageCar(c, d) {
  if (c.dead || d <= 0) return;
  c.hp -= d;
  if (c.hp <= 0 && !c.burn) { c.hp = 0; c.burn = 2.5; }
}

function explodeCar(c) {
  c.dead = true; c.burn = 0; c.col = '#2c2a28';
  Sfx.boom(); shake(14);
  for (let i = 0; i < 40; i++) {
    const a = R() * TAU, s = rr(40, 260);
    parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rr(0.4, 1.2), max: 1.2, size: rr(5, 14), col: pick(['#ffcc33', '#ff7b1c', '#e03b12', '#555']), drag: 2.5 });
  }
  for (let i = 0; i < 14; i++) puff(c.x + rr(-20, 20), c.y + rr(-20, 20), '#333', 2.2, 18);
  if (c.driver === 'npc' || c.driver === 'cop') { c.driver = null; c.ai = null; }
  if (c.driver === 'player') { player.hp -= 100; }
  for (const o of cars) if (o !== c && dist(o.x, o.y, c.x, c.y) < 110) { damageCar(o, 45); const a = Math.atan2(o.y - c.y, o.x - c.x); o.vx += Math.cos(a) * 200; o.vy += Math.sin(a) * 200; }
  for (const p of peds) if (dist(p.x, p.y, c.x, c.y) < 100) knockPed(p, Math.atan2(p.y - c.y, p.x - c.x), 250);
  if (player.onFoot && dist(player.x, player.y, c.x, c.y) < 100) player.hp -= 45;
  if (c.lastHit === 'player') crime(4, c.x, c.y);
}

// ---------------- Inteligencia del tráfico ----------------
// Cada arista es un tramo dirigido de calle real; los coches van por su carril derecho.
const CRUISE = [260, 225, 150, 135, 125, 105, 95, 50, 45, 110];
function laneOf(e) { return { nx: -e.dy * e.off, ny: e.dx * e.off }; }
function joinPt(e1, e2) {
  const N = nodes[e1.b], l1 = laneOf(e1), l2 = laneOf(e2);
  const p1x = N.px + l1.nx, p1y = N.py + l1.ny, p2x = N.px + l2.nx, p2y = N.py + l2.ny;
  const cr = e1.dx * e2.dy - e1.dy * e2.dx;
  if (Math.abs(cr) > 0.25) {
    const t = ((p2x - p1x) * e2.dy - (p2y - p1y) * e2.dx) / cr;
    const x = p1x + e1.dx * t, y = p1y + e1.dy * t;
    if (dist(x, y, N.px, N.py) < 4 * Math.max(e1.off, e2.off, 8)) return { x, y };
  }
  return { x: (p1x + p2x) / 2, y: (p1y + p2y) / 2 };
}
let distField = null;
function computeDistField(px, py) {
  const n = nodes.length, d = new Float32Array(n).fill(1e9), s = nearestNode(px, py);
  d[s] = dist(px, py, nodes[s].px, nodes[s].py);
  const heap = [[d[s], s]];
  const push = (v) => { heap.push(v); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [du, u] = pop();
    if (du > d[u]) continue;
    for (const k of nodes[u].inn) { const e = edges[k], w = du + e.len; if (w < d[e.a]) { d[e.a] = w; push([w, e.a]); } }
  }
  distField = d;
}

function aiExtend(c) {
  const ai = c.ai;
  while (ai.wps.length < 4) {
    const e = edges[ai.edge], N = nodes[e.b];
    let opts = N.out.filter((k) => edges[k].b !== e.a);
    if (!opts.length) opts = N.out;
    if (!opts.length) { ai.end = true; return; }
    let m;
    if (ai.chase && distField) {
      m = opts[0];
      for (const o of opts) if (distField[edges[o].b] + edges[o].len < distField[edges[m].b] + edges[m].len) m = o;
      if (R() < 0.08) m = pick(opts);
    } else {
      const big = opts.filter((o) => edges[o].ci !== 8 && edges[o].ci !== 7);
      const pool = big.length && R() < 0.85 ? big : opts;
      let st = pool[0], bd = -2;
      for (const o of pool) { const dd = edges[o].dx * e.dx + edges[o].dy * e.dy; if (dd > bd) { bd = dd; st = o; } }
      m = R() < 0.55 ? st : pick(pool);
    }
    const e2 = edges[m], p = joinPt(e, e2);
    p.turn = e.dx * e2.dx + e.dy * e2.dy < 0.85;
    p.edge = m; p.from = ai.edge;
    ai.wps.push(p);
    ai.edge = m;
  }
}

function aiReroute(c) {
  let best = -1, bd = Infinity;
  const cs = Math.cos(c.a), sn = Math.sin(c.a);
  for (const k of edgesNear(c.x, c.y, 400)) {
    const e = edges[k], A = nodes[e.a];
    const t = clamp((c.x - A.px) * e.dx + (c.y - A.py) * e.dy, 0, e.len);
    const qx = A.px + e.dx * t, qy = A.py + e.dy * t;
    const d = dist2(c.x, c.y, qx, qy) - (e.dx * cs + e.dy * sn) * 400;
    if (d < bd) { bd = d; best = k; }
  }
  if (best < 0) best = nodes[nearestNode(c.x, c.y)].out[0] ?? 0;
  c.ai.edge = best; c.ai.wps = []; c.ai.end = false;
  const e = edges[best], B = nodes[e.b], l = laneOf(e);
  c.ai.wps.push({ x: B.px + l.nx, y: B.py + l.ny, turn: true, edge: best });
  aiExtend(c);
}

function blockedAhead(c) {
  const cs = Math.cos(c.a), sn = Math.sin(c.a), look = c.t.w / 2 + 18 + Math.max(0, c.fwd) * 0.12;
  const ax = c.x + cs * look, ay = c.y + sn * look;
  for (const o of cars) {
    if (o === c || Math.abs(o.x - ax) > 60 || Math.abs(o.y - ay) > 60) continue;
    if (o.parked && Math.abs(-(o.x - c.x) * sn + (o.y - c.y) * cs) > 13) continue;
    if (dist(o.x, o.y, ax, ay) < o.t.h / 2 + 12 + (o.t.w > 60 ? 20 : 0)) return true;
  }
  for (const p of peds) if (p.state !== 'down' && Math.abs(p.x - ax) < 20 && Math.abs(p.y - ay) < 20) return true;
  if (player.onFoot && dist(player.x, player.y, ax, ay) < 22) return true;
  return false;
}

function aiDrive(c, dt) {
  const ai = c.ai;
  aiExtend(c);
  if (!ai.wps.length) { carPhysics(c, 0, 0, true, dt); if (!onScreen(c.x, c.y, 100)) c.remove = true; return; }
  let wp = ai.wps[0], d = dist(c.x, c.y, wp.x, wp.y);
  const cs = Math.cos(c.a), sn = Math.sin(c.a);
  const fe = edges[wp.from ?? wp.edge];
  if (d < 18 || (d < 90 && fe && (c.x - wp.x) * fe.dx + (c.y - wp.y) * fe.dy > 0)) {
    ai.wps.shift(); aiExtend(c);
    if (!ai.wps.length) return;
    wp = ai.wps[0]; d = dist(c.x, c.y, wp.x, wp.y);
  }
  let tx = wp.x, ty = wp.y, vdes = ai.cruise;
  if (ai.chase && !player.dead) {
    const P = player.car || player, dp = dist(c.x, c.y, P.x, P.y);
    if (dp < 340 && lineOfSight(c.x, c.y, P.x, P.y)) {
      ai.direct = true;
      tx = P.x + (P.vx || 0) * 0.3; ty = P.y + (P.vy || 0) * 0.3;
      vdes = c.t.max * 0.92;
      if (player.onFoot && dp < 150) {
        vdes = 0;
        if (c.copCd <= 0) { const cop = makePed(c.x - sn * 22, c.y + cs * 22, true); cop.fromCar = c.id; c.copCd = 9; }
      }
    } else if (ai.direct) { ai.direct = false; aiReroute(c); wp = ai.wps[0]; tx = wp.x; ty = wp.y; d = dist(c.x, c.y, tx, ty); }
  }
  if (!ai.direct) {
    // frenar antes de las curvas cerradas
    let turnAhead = wp.turn ? d : Infinity;
    if (ai.wps[1] && ai.wps[1].turn) turnAhead = Math.min(turnAhead, d + dist(wp.x, wp.y, ai.wps[1].x, ai.wps[1].y));
    if (turnAhead < Infinity) vdes = Math.min(vdes, (ai.chase ? 90 : 55) + turnAhead * (ai.chase ? 1.3 : 0.9));
    if (c.yieldT > 0) { c.yieldT -= dt; vdes = Math.min(vdes, 30); }
    if (c.ignore > 0) c.ignore -= dt;
    else if (!ai.chase && blockedAhead(c)) {
      vdes = 0; c.wait = (c.wait || 0) + dt;
      if (c.wait > 4 && c.wait < 4 + dt * 1.5 && onScreen(c.x, c.y, 0)) Sfx.horn();
      if (c.wait > 6) { c.ignore = 1.5; c.wait = 0; }
    } else c.wait = 0;
  }
  const da = angDiff(c.a, Math.atan2(ty - c.y, tx - c.x));
  if (Math.abs(da) > 0.9 && !ai.direct) vdes = Math.min(vdes, 60);
  let steer = clamp(da * 2.4, -1, 1), thr = c.fwd < vdes - 10 ? 1 : c.fwd > vdes + 15 ? -1 : 0;
  if (vdes === 0 && c.fwd < 18) thr = 0;
  if (vdes > 30 && Math.abs(c.fwd) < 12) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt);
  if (c.stuck > 1.6) { c.rev = 0.9; c.stuck = 0; c.stuckN = (c.stuckN || 0) + 1; if (c.stuckN % 3 === 0) aiReroute(c); }
  if (c.rev > 0) { c.rev -= dt; thr = -1; steer = -steer; }
  carPhysics(c, thr, steer, false, dt);
}

function spawnTrafficCar(cam, police) {
  const cand = edgesNear(cam.x, cam.y, 1300);
  if (!cand.length) return null;
  for (let k = 0; k < 14; k++) {
    const id = pick(cand), e = edges[id], A = nodes[e.a];
    if (e.ci === 8 || e.len < 30) continue;
    const t = rr(0.2, 0.8) * e.len, l = laneOf(e);
    const x = A.px + e.dx * t + l.nx, y = A.py + e.dy * t + l.ny;
    const d = dist(x, y, cam.x, cam.y);
    if (d < 520 || d > 1300 || onScreen(x, y, 80)) continue;
    if (cars.some((o) => dist(o.x, o.y, x, y) < 80)) continue;
    let type = police ? 'policia' : pickType();
    if ((type === 'bus' || type === 'furgoneta') && e.ci >= 6) type = 'compacto';
    if (type === 'tractor' && dist(x, y, CITY.x, CITY.y) < 900 * PXM) type = 'berlina';
    if (type === 'bici' && e.ci <= 2) type = 'moto';
    const c = makeCar(type, x, y, Math.atan2(e.dy, e.dx));
    c.driver = type === 'policia' ? 'cop' : 'npc';
    const base = CRUISE[e.ci] || 100;
    c.ai = { edge: id, wps: [], cruise: type === 'tractor' ? 70 : type === 'bus' ? Math.min(base, 105) : type === 'bici' ? Math.min(base, 48) : type === 'scooter' ? Math.min(base, 95) : base * rr(0.85, 1.15), chase: false };
    if (police) { c.ai.chase = true; c.ai.cruise = c.t.max * 0.8; }
    const B = nodes[e.b];
    c.ai.wps.push({ x: B.px + l.nx, y: B.py + l.ny, turn: false, edge: id });
    c.vx = Math.cos(c.a) * c.ai.cruise * 0.6; c.vy = Math.sin(c.a) * c.ai.cruise * 0.6;
    return c;
  }
  return null;
}

// Coches aparcados en el borde de las calles anchas (se pueden robar)
function spawnParkedCar(cam, anywhere) {
  const cand = edgesNear(cam.x, cam.y, 1100);
  for (let k = 0; k < 10; k++) {
    const e = edges[pick(cand)];
    if (!e || e.ci < 3 || e.ci > 7 || e.len < 70) continue;
    const need = e.ow ? 6.4 * PXM : 10 * PXM;
    if (e.w < need) continue;
    const t = rr(0.25, 0.75) * e.len, A = nodes[e.a];
    const side = e.ow && R() < 0.5 ? -1 : 1, off = (e.w / 2 - 1.05 * PXM) * side;
    const x = A.px + e.dx * t - e.dy * off, y = A.py + e.dy * t + e.dx * off;
    const d = dist(x, y, cam.x, cam.y);
    if (!anywhere && (d < 300 || onScreen(x, y, 60))) continue;
    if (tileAtPx(x, y) !== ROAD || cars.some((o) => dist(o.x, o.y, x, y) < 48)) continue;
    const type = pick(['compacto', 'compacto', 'berlina', 'berlina', 'todoterreno', 'furgoneta', 'compacto', 'berlina', 'deportivo', 'moto', 'scooter']);
    const c = makeCar(type, x, y, Math.atan2(e.dy, e.dx) + (side < 0 && !e.ow ? Math.PI : 0));
    c.parked = true;
    return c;
  }
  return null;
}

// ---------------- Peatones ----------------
const pedOk = (t, flee) => t === WALK || t === PLAZA || t === PARK || t === GROUND || t === PITCH || (flee && t !== BLD && t !== WATER);

function knockPed(p, ang, force) {
  if (p.state === 'down') return;
  p.state = 'down'; p.t = 14; p.a = ang;
  p.vx = Math.cos(ang) * force; p.vy = Math.sin(ang) * force;
  Sfx.thump();
  for (let i = 0; i < 5; i++) puff(p.x, p.y, '#cfc6b4', 0.6, 6);
  if (R() < 0.35) pickups.push({ type: 'money', x: p.x + rr(-10, 10), y: p.y + rr(-10, 10), v: ((rr(1, 6) | 0) * 5), t: 30 });
  for (const o of peds) if (o !== p && o.state === 'walk' && dist(o.x, o.y, p.x, p.y) < 260) scare(o, p.x, p.y);
}
function scare(p, x, y) { if (p.state === 'walk') { p.state = 'flee'; p.flee = rr(3, 6); p.tx = x; p.ty = y; } }

function updatePed(p, dt) {
  p.anim += dt;
  if (p.state === 'down') {
    p.t -= dt; p.vx *= Math.exp(-5 * dt); p.vy *= Math.exp(-5 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    const r = circleVsWorld(p.x, p.y, 7); if (r) { p.x += r.dx; p.y += r.dy; }
    if (p.t < 0) p.remove = true;
    return;
  }
  let mx = 0, my = 0, sp = 0;
  if (p.state === 'walk') {
    p.t -= dt;
    const ahead = tileAtPx(p.x + p.dir[0] * 14, p.y + p.dir[1] * 14);
    if (!pedOk(ahead) || p.t < 0) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => pedOk(tileAtPx(p.x + d[0] * 22, p.y + d[1] * 22)) && !(d[0] === -p.dir[0] && d[1] === -p.dir[1]));
      p.dir = opts.length ? pick(opts) : [-p.dir[0], -p.dir[1]];
      p.t = rr(2, 6);
    }
    mx = p.dir[0]; my = p.dir[1]; sp = 10 + (p.id % 5);
    if (!pedOk(tileAtPx(p.x, p.y))) sp = 30;
  } else if (p.state === 'flee') {
    p.flee -= dt;
    const a = Math.atan2(p.y - p.ty, p.x - p.tx) + Math.sin(p.anim * 3 + p.id) * 0.5;
    mx = Math.cos(a); my = Math.sin(a); sp = 52;
    if (p.flee <= 0) p.state = 'walk';
  } else if (p.state === 'cop') {
    const P = player.car || player, d = dist(p.x, p.y, P.x, P.y);
    if (player.wanted === 0 || player.dead) {
      p.t -= dt; mx = p.dir[0]; my = p.dir[1]; sp = 14;
      if (p.t < 0 || !pedOk(tileAtPx(p.x + mx * 14, p.y + my * 14), true)) { p.dir = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); p.t = rr(2, 5); }
      if (!onScreen(p.x, p.y, 100)) p.remove = true;
    } else {
      const a = Math.atan2(P.y - p.y, P.x - p.x);
      mx = Math.cos(a); my = Math.sin(a); sp = d < 26 ? 0 : 60;
      p.cd -= dt;
      if (player.wanted >= 3 && d < 330 && d > 40 && p.cd < 0 && lineOfSight(p.x, p.y, P.x, P.y)) {
        p.cd = rr(0.9, 1.6);
        fireBullet(p.x, p.y, a + rr(-0.12, 0.12), 'cop');
      }
      if (player.onFoot && d < 26) { p.touch += dt; if (p.touch > 0.7) bust(); } else p.touch = Math.max(0, p.touch - dt);
    }
  }
  p.vx = mx * sp; p.vy = my * sp;
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (sp > 0) p.a = Math.atan2(my, mx);
  const r = circleVsWorld(p.x, p.y, 7); if (r) { p.x += r.dx; p.y += r.dy; if (p.state === 'walk') p.t = -1; }
}

function spawnPed(cam) {
  for (let k = 0; k < 30; k++) {
    const a = R() * TAU, d = rr(450, 1000), x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
    const t = tileAtPx(x, y);
    if ((t === WALK || t === PLAZA || t === PARK) && !onScreen(x, y, 40) && !SOLID(tileAtPx(x + 10, y)) && !SOLID(tileAtPx(x - 10, y))) {
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      return makePed((tx + 0.25 + R() * 0.5) * T, (ty + 0.25 + R() * 0.5) * T, false);
    }
  }
  return null;
}

// ---------------- Balas y partículas ----------------
function fireBullet(x, y, a, owner, life, dmg, quiet) {
  bullets.push({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * 950, vy: Math.sin(a) * 950, life: life || 0.65, owner, dmg: dmg || 25 });
  parts.push({ x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 16, vx: 0, vy: 0, life: 0.06, max: 0.06, size: 7, col: '#fff2a8', drag: 0 });
  if (!quiet) Sfx.shot();
  for (const p of peds) if (p.state === 'walk' && dist(p.x, p.y, x, y) < 380) scare(p, x, y);
}

function pointInCar(c, x, y, pad) {
  const dx = x - c.x, dy = y - c.y, cs = Math.cos(c.a), sn = Math.sin(c.a);
  return Math.abs(dx * cs + dy * sn) < c.t.w / 2 + pad && Math.abs(-dx * sn + dy * cs) < c.t.h / 2 + pad;
}

function updateBullets(dt) {
  for (const b of bullets) {
    const steps = 3;
    for (let s = 0; s < steps && b.life > 0; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      if (solidPx(b.x, b.y)) { b.life = 0; spark(b.x, b.y); break; }
      if (b.owner === 'player') {
        for (const p of peds) if (p.state !== 'down' && dist(p.x, p.y, b.x, b.y) < 11) {
          p.hp -= b.dmg; b.life = 0;
          if (p.hp <= 0) { knockPed(p, Math.atan2(b.vy, b.vx), 120); crime(p.cop ? 4 : 2, p.x, p.y, p.cop); }
          else { scare(p, b.x - b.vx, b.y - b.vy); crime(p.cop ? 3 : 1, p.x, p.y, p.cop); }
          break;
        }
        if (b.life > 0) for (const c of cars) if (c !== player.car && pointInCar(c, b.x, b.y, 0)) {
          if (airborne(c) && c.h3 - groundPx(c.x, c.y) > 4) continue;
          damageCar(c, b.dmg * 0.36); c.lastHit = 'player'; b.life = 0; spark(b.x, b.y);
          if (c.driver === 'cop') crime(2, c.x, c.y, true);
          else if (c.driver === 'npc' && c.ai) c.ai.cruise = Math.min(c.t.max, c.ai.cruise * 1.6);
          break;
        }
      } else {
        const P = player.car || player;
        if (player.car ? pointInCar(player.car, b.x, b.y, 0) : dist(P.x, P.y, b.x, b.y) < 10) {
          b.life = 0;
          if (player.car) damageCar(player.car, 6); else { player.hp -= 9; flash(0.35); }
        }
      }
    }
    b.life -= dt;
  }
  for (let i = bullets.length - 1; i >= 0; i--) if (bullets[i].life <= 0) bullets.splice(i, 1);
}

function puff(x, y, col, life, size) {
  parts.push({ x, y, vx: rr(-15, 15), vy: rr(-15, 15), life, max: life, size, col, drag: 1, grow: true });
}
function spark(x, y) {
  const a = R() * TAU, s = rr(80, 220);
  parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25, max: 0.25, size: 2.5, col: '#ffd76a', drag: 3 });
}
function updateParts(dt) {
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k;
    p.life -= dt;
  }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  if (parts.length > 600) parts.splice(0, parts.length - 600);
}
