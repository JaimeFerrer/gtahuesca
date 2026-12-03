// Vehículos, peatones, policía, balas y partículas
let uid = 0;
const cars = [], peds = [], bullets = [], parts = [], pickups = [];

const CAR_TYPES = {
  compacto: { w: 41, h: 20, max: 470, acc: 380, turn: 2.8, hp: 100, m: 1, cols: ['#d23b3b', '#2f6fd0', '#e8e2d0', '#2b2b2b', '#3c9a52', '#e0a42a', '#8a3fb0', '#5fa8c8'] },
  berlina: { w: 48, h: 23, max: 520, acc: 400, turn: 2.6, hp: 120, m: 1.2, cols: ['#1f2a44', '#7a7f87', '#c9c9c9', '#6b1d1d', '#0f5257', '#f0eee8'] },
  deportivo: { w: 47, h: 22, max: 650, acc: 540, turn: 3.0, hp: 90, m: 1, cols: ['#f2c200', '#e2231a', '#ff6a00', '#1fa0e0'] },
  furgoneta: { w: 53, h: 25, max: 400, acc: 300, turn: 2.2, hp: 160, m: 1.6, cols: ['#f4f4f4', '#d9d2c3', '#4a6fa5', '#3f6b3f'] },
  taxi: { w: 48, h: 23, max: 500, acc: 390, turn: 2.6, hp: 110, m: 1.2, cols: ['#f6f6f2'] },
  bus: { w: 96, h: 29, max: 330, acc: 220, turn: 1.6, hp: 300, m: 4, cols: ['#c8202f'] },
  tractor: { w: 43, h: 26, max: 230, acc: 260, turn: 2.4, hp: 220, m: 2, cols: ['#2e8b3a', '#d23b1e'] },
  policia: { w: 48, h: 23, max: 610, acc: 520, turn: 2.9, hp: 160, m: 1.4, cols: ['#f2f4f8'] },
};
const TRAFFIC_MIX = [['compacto', 34], ['berlina', 26], ['furgoneta', 12], ['taxi', 9], ['deportivo', 5], ['bus', 4], ['tractor', 5], ['policia', 5]];
function pickType() {
  let s = R() * 100;
  for (const [t, w] of TRAFFIC_MIX) { s -= w; if (s <= 0) return t; }
  return 'compacto';
}

function makeCar(type, x, y, a, col) {
  const t = CAR_TYPES[type];
  const c = { kind: 'car', type, t, x, y, a, vx: 0, vy: 0, fwd: 0, col: col || pick(t.cols), hp: t.hp, driver: null, ai: null, dead: false, burn: 0, id: ++uid, stuck: 0, rev: 0, keep: false, copCd: 0, wheel: 0 };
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
  return t === ROAD || t === WALK || t === PLAZA ? 1 : t === FIELD ? 0.55 : 0.65;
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
  if (fwd > maxF) fwd = lerp(fwd, maxF, 1 - Math.exp(-3 * dt));
  if (fwd < -maxF * 0.35) fwd = -maxF * 0.35;
  fwd *= Math.exp(-(thr === 0 ? 0.9 : 0.2) * dt);
  if (thr === 0 && Math.abs(fwd) < 30) fwd *= Math.exp(-5 * dt);
  if (hb) fwd *= Math.exp(-1.6 * dt);
  lat *= Math.exp(-(hb ? 1.4 : 9) * dt);
  c.wheel = lerp(c.wheel, steer, 1 - Math.exp(-10 * dt));
  const grip = clamp(Math.abs(fwd) / 150, 0, 1) * (Math.abs(fwd) > 450 ? 0.8 : 1);
  c.a += c.wheel * t.turn * grip * Math.sign(fwd) * (hb ? 1.5 : 1) * dt;
  const nc = Math.cos(c.a), ns = Math.sin(c.a);
  c.vx = fwd * nc - lat * ns;
  c.vy = fwd * ns + lat * nc;
  c.fwd = fwd;
  c.x += c.vx * dt; c.y += c.vy * dt;
  if (hb && Math.abs(lat) > 120 && R() < 0.5) puff(c.x - nc * t.w / 2, c.y - ns * t.w / 2, '#2a2a2a', 0.5, 4);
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
function dirOf(a, b) { const A = nodes[a], B = nodes[b]; return [Math.sign(B.x - A.x), Math.sign(B.y - A.y)]; }
function lanePt(n, d) { const N = nodes[n]; return { x: N.px - d[1] * T / 2, y: N.py + d[0] * T / 2 }; }
function cornerPt(n, d1, d2) {
  const N = nodes[n];
  if (d1[0] === d2[0] && d1[1] === d2[1]) return lanePt(n, d1);
  if (d1[0] !== 0) return { x: N.px - d2[1] * T / 2, y: N.py + d1[0] * T / 2 };
  return { x: N.px - d1[1] * T / 2, y: N.py + d2[0] * T / 2 };
}
let distField = null;
function computeDistField(px, py) {
  const n = nodes.length, d = new Float32Array(n).fill(1e9), done = new Uint8Array(n);
  const s = nearestNode(px, py);
  d[s] = dist(px, py, nodes[s].px, nodes[s].py);
  for (let k = 0; k < n; k++) {
    let u = -1, best = 1e10;
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < best) { best = d[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    for (const v of nodes[u].nb) {
      const w = d[u] + dist(nodes[u].px, nodes[u].py, nodes[v].px, nodes[v].py);
      if (w < d[v]) d[v] = w;
    }
  }
  distField = d;
}

function aiExtend(c) {
  const ai = c.ai;
  while (ai.wps.length < 3) {
    const n = ai.to, N = nodes[n];
    let opts = N.nb.filter((m) => m !== ai.from);
    if (!opts.length) opts = N.nb;
    let m;
    if (ai.chase && distField) {
      m = opts[0];
      for (const o of opts) if (distField[o] < distField[m]) m = o;
      if (R() < 0.1) m = pick(opts);
    } else {
      const st = opts.find((o) => { const d = dirOf(n, o); return d[0] === ai.dir[0] && d[1] === ai.dir[1]; });
      m = st !== undefined && R() < 0.55 ? st : pick(opts);
    }
    const d2 = dirOf(n, m), p = cornerPt(n, ai.dir, d2);
    p.turn = d2[0] !== ai.dir[0] || d2[1] !== ai.dir[1];
    ai.from = n; ai.to = m; ai.dir = d2;
    p.st = { from: n, to: m, dir: d2 };
    ai.wps.push(p);
  }
}

function aiReroute(c) {
  const n = nearestNode(c.x, c.y), N = nodes[n];
  let m = N.nb[0];
  if (c.ai.chase && distField) { for (const o of N.nb) if (distField[o] < distField[m]) m = o; }
  else m = pick(N.nb);
  const d = dirOf(n, m);
  c.ai.from = n; c.ai.to = m; c.ai.dir = d;
  c.ai.wps = [{ x: N.px, y: N.py, turn: true, st: { from: n, to: m, dir: d } }];
  aiExtend(c);
}

function blockedAhead(c) {
  const cs = Math.cos(c.a), sn = Math.sin(c.a), look = c.t.w / 2 + 20 + Math.max(0, c.fwd) * 0.12;
  const ax = c.x + cs * look, ay = c.y + sn * look;
  for (const o of cars) {
    if (o === c || Math.abs(o.x - ax) > 60 || Math.abs(o.y - ay) > 60) continue;
    if (dist(o.x, o.y, ax, ay) < o.t.h / 2 + 14 + (o.t.w > 60 ? 20 : 0)) return true;
  }
  for (const p of peds) if (p.state !== 'down' && Math.abs(p.x - ax) < 22 && Math.abs(p.y - ay) < 22) return true;
  if (player.onFoot && dist(player.x, player.y, ax, ay) < 24) return true;
  return false;
}

function aiDrive(c, dt) {
  const ai = c.ai;
  aiExtend(c);
  let wp = ai.wps[0], d = dist(c.x, c.y, wp.x, wp.y);
  const cs = Math.cos(c.a), sn = Math.sin(c.a);
  if (d < 22 || (d < 60 && (wp.x - c.x) * cs + (wp.y - c.y) * sn < 0)) {
    ai.wps.shift(); aiExtend(c); wp = ai.wps[0]; d = dist(c.x, c.y, wp.x, wp.y);
  }
  let tx = wp.x, ty = wp.y, vdes = ai.cruise;
  // La policía persigue directamente si te ve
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
    if (wp.turn) vdes = Math.min(vdes, (ai.chase ? 95 : 55) + d * (ai.chase ? 1.3 : 0.9));
    if (c.ignore > 0) c.ignore -= dt;
    else if (!ai.chase && blockedAhead(c)) {
      vdes = 0; c.wait = (c.wait || 0) + dt;
      if (c.wait > 4 && c.wait < 4 + dt * 1.5 && onScreen(c.x, c.y, 0)) Sfx.horn();
      if (c.wait > 6) { c.ignore = 1.5; c.wait = 0; }
    } else c.wait = 0;
  }
  const da = angDiff(c.a, Math.atan2(ty - c.y, tx - c.x));
  if (Math.abs(da) > 0.9 && !ai.direct) vdes = Math.min(vdes, 70);
  let steer = clamp(da * 2.4, -1, 1), thr = c.fwd < vdes - 10 ? 1 : c.fwd > vdes + 15 ? -1 : 0;
  if (vdes === 0 && c.fwd < 18) thr = 0;
  // Atascado: marcha atrás un momento
  if (vdes > 30 && Math.abs(c.fwd) < 12) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt);
  if (c.stuck > 1.6) { c.rev = 0.9; c.stuck = 0; c.stuckN = (c.stuckN || 0) + 1; }
  if (c.rev > 0) { c.rev -= dt; thr = -1; steer = -steer; }
  carPhysics(c, thr, steer, false, dt);
}

function spawnTrafficCar(cam, police) {
  for (let k = 0; k < 12; k++) {
    const n = (R() * nodes.length) | 0, N = nodes[n];
    const d = dist(N.px, N.py, cam.x, cam.y);
    if (d < 500 || d > 1300) continue;
    const m = pick(N.nb), d2 = dirOf(n, m), M = nodes[m], t = rr(0.25, 0.75);
    const x = lerp(N.px, M.px, t) - d2[1] * T / 2, y = lerp(N.py, M.py, t) + d2[0] * T / 2;
    if (onScreen(x, y, 80)) continue;
    if (cars.some((o) => dist(o.x, o.y, x, y) < 90)) continue;
    const type = police ? 'policia' : pickType();
    const c = makeCar(type, x, y, Math.atan2(d2[1], d2[0]));
    c.driver = type === 'policia' ? 'cop' : 'npc';
    c.ai = { from: n, to: m, dir: d2, wps: [], cruise: type === 'tractor' ? 75 : type === 'bus' ? 105 : rr(115, 175), chase: false };
    if (police) { c.ai.chase = true; c.ai.cruise = c.t.max * 0.8; }
    c.vx = Math.cos(c.a) * c.ai.cruise * 0.6; c.vy = Math.sin(c.a) * c.ai.cruise * 0.6;
    return c;
  }
  return null;
}

// ---------------- Peatones ----------------
const pedOk = (t, flee) => t === WALK || t === PLAZA || t === PARK || t === GRASS || t === FIELD || (flee && t === ROAD);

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
    mx = p.dir[0]; my = p.dir[1]; sp = 36;
    if (!pedOk(tileAtPx(p.x, p.y))) sp = 60;
  } else if (p.state === 'flee') {
    p.flee -= dt;
    const a = Math.atan2(p.y - p.ty, p.x - p.tx) + Math.sin(p.anim * 3 + p.id) * 0.5;
    mx = Math.cos(a); my = Math.sin(a); sp = 115;
    if (p.flee <= 0) p.state = 'walk';
  } else if (p.state === 'cop') {
    const P = player.car || player, d = dist(p.x, p.y, P.x, P.y);
    if (player.wanted === 0 || player.dead) {
      p.t -= dt; mx = p.dir[0]; my = p.dir[1]; sp = 40;
      if (p.t < 0 || !pedOk(tileAtPx(p.x + mx * 14, p.y + my * 14), true)) { p.dir = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); p.t = rr(2, 5); }
      if (!onScreen(p.x, p.y, 100)) p.remove = true;
    } else {
      const a = Math.atan2(P.y - p.y, P.x - p.x);
      mx = Math.cos(a); my = Math.sin(a); sp = d < 26 ? 0 : 150;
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
  for (let k = 0; k < 10; k++) {
    const a = R() * TAU, d = rr(450, 1000), x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
    const t = tileAtPx(x, y);
    if ((t === WALK || t === PLAZA || t === PARK) && !onScreen(x, y, 40)) {
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      return makePed((tx + 0.25 + R() * 0.5) * T, (ty + 0.25 + R() * 0.5) * T, false);
    }
  }
  return null;
}

// ---------------- Balas y partículas ----------------
function fireBullet(x, y, a, owner) {
  bullets.push({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * 950, vy: Math.sin(a) * 950, life: 0.65, owner });
  parts.push({ x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 16, vx: 0, vy: 0, life: 0.06, max: 0.06, size: 7, col: '#fff2a8', drag: 0 });
  Sfx.shot();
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
          p.hp -= 25; b.life = 0;
          if (p.hp <= 0) { knockPed(p, Math.atan2(b.vy, b.vx), 120); crime(p.cop ? 4 : 2, p.x, p.y, p.cop); }
          else { scare(p, b.x - b.vx, b.y - b.vy); crime(p.cop ? 3 : 1, p.x, p.y, p.cop); }
          break;
        }
        if (b.life > 0) for (const c of cars) if (c !== player.car && pointInCar(c, b.x, b.y, 0)) {
          damageCar(c, 9); c.lastHit = 'player'; b.life = 0; spark(b.x, b.y);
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
