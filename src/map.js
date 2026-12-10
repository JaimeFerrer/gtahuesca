// Huesca real a partir de OpenStreetMap (src/huesca-data.js, generado por tools/osm/build.py)
const PXM = 8;                         // píxeles por metro
const T = HDATA.cell * PXM;            // tamaño de casilla de colisión en píxeles (2 m)
const MW = HDATA.gw, MH = HDATA.gh;
const WORLD_W = HDATA.wm * PXM, WORLD_H = HDATA.hm * PXM;
const GRASS = 0, ROAD = 1, WALK = 2, BLD = 3, WATER = 4, PARK = 5, PLAZA = 6, PITCH = 7, GROUND = 8, FIELD = 9, PARKING = 10, TRACK = 11, FENCE = 12, RAIL = 13;
// edificios, agua, vallas y muros, y las vías del tren (no se puede pasar)
const SOLID = (t) => t === BLD || t === WATER || t === FENCE || t === RAIL;
const ROAD_CLS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'link', 'track', 'pedestrian', 'footway', 'cycleway', 'path', 'steps'];
const AREA_TYPES = ['urban', 'park', 'grass', 'forest', 'farmland', 'orchard', 'scrub', 'water', 'pitch', 'ground', 'parking', 'plaza', 'cemetery', 'pool', 'track'];
const BLD_KINDS = ['house', 'church', 'hospital', 'police', 'school', 'industrial', 'public', 'station', 'sport', 'bull'];

function unrle(b64, n, Arr) {
  const bin = atob(b64), out = new Arr(n);
  let i = 0, o = 0;
  const vint = () => { let v = 0, s = 0, c; do { c = bin.charCodeAt(i++); v |= (c & 127) << s; s += 7; } while (c & 128); return v; };
  while (i < bin.length && o < n) { const v = vint(), r = vint(); out.fill(v, o, o + r); o += r; }
  return out;
}
const tiles = unrle(HDATA.tiles, MW * MH, Uint8Array);
const tnames = unrle(HDATA.tnames, MW * MH, Uint16Array);

function tileAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return BLD;
  return tiles[ty * MW + tx];
}
const tileAtPx = (px, py) => tileAt(Math.floor(px / T), Math.floor(py / T));
const solidPx = (px, py) => SOLID(tileAtPx(px, py));

// Convierte una lista codificada en deltas (medias unidades de metro) a píxeles
function decPts(arr, from) {
  const q = PXM / HDATA.q, pts = [];
  let x = 0, y = 0;
  for (let i = from; i + 1 < arr.length; i += 2) { x += arr[i]; y += arr[i + 1]; pts.push(x * q, y * q); }
  return pts;
}
function bboxOf(p) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (let i = 0; i < p.length; i += 2) { if (p[i] < l) l = p[i]; if (p[i] > r) r = p[i]; if (p[i + 1] < t) t = p[i + 1]; if (p[i + 1] > b) b = p[i + 1]; }
  return [l, t, r, b];
}
function mkPath(p, close) {
  const P = new Path2D();
  P.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) P.lineTo(p[i], p[i + 1]);
  if (close) P.closePath();
  return P;
}

// Índice espacial para dibujar solo lo visible
const SP = 2048, SPW = Math.ceil(WORLD_W / SP), SPH = Math.ceil(WORLD_H / SP);
function makeIndex() { return { cells: Array.from({ length: SPW * SPH }, () => []), items: [], stamp: new Uint32Array(0) }; }
function indexAdd(ix, it) {
  const id = ix.items.length; ix.items.push(it);
  const [l, t, r, b] = it.bb;
  for (let cy = Math.max(0, Math.floor(t / SP)); cy <= Math.min(SPH - 1, Math.floor(b / SP)); cy++)
    for (let cx = Math.max(0, Math.floor(l / SP)); cx <= Math.min(SPW - 1, Math.floor(r / SP)); cx++) ix.cells[cy * SPW + cx].push(id);
}
let frameStamp = 1;
function query(ix, v) {
  if (ix.stamp.length !== ix.items.length) ix.stamp = new Uint32Array(ix.items.length);
  const out = [];
  for (let cy = Math.max(0, Math.floor(v.t / SP)); cy <= Math.min(SPH - 1, Math.floor(v.b / SP)); cy++)
    for (let cx = Math.max(0, Math.floor(v.l / SP)); cx <= Math.min(SPW - 1, Math.floor(v.r / SP)); cx++)
      for (const id of ix.cells[cy * SPW + cx]) {
        if (ix.stamp[id] === frameStamp) continue;
        ix.stamp[id] = frameStamp;
        const it = ix.items[id], b = it.bb;
        if (b[2] < v.l || b[0] > v.r || b[3] < v.t || b[1] > v.b) continue;
        out.push(it);
      }
  return out;
}

const IX = { areas: makeIndex(), roads: makeIndex(), blds: makeIndex(), water: makeIndex(), rails: makeIndex(), fences: makeIndex() };
const trees = [], lamps = [], nodes = [], edges = [], fences = [], business = [];
const POIS = [], PLACES_N = [];
const ROOF = ['#b4553a', '#c0643f', '#a64b34', '#c97a4f', '#b86b45', '#9e4a33', '#bdb6a8', '#a9a39a', '#c9c1b0', '#b3a58f', '#c47a4a', '#a85a3a'];

function genMap() {
  const ext = (p, m) => { const b = bboxOf(p); return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; };
  HDATA.areas.forEach((a) => { const p = decPts(a, 1); if (p.length >= 6) indexAdd(IX.areas, { type: AREA_TYPES[a[0]], path: mkPath(p, true), bb: bboxOf(p) }); });
  HDATA.water.forEach((a) => { const p = decPts(a, 1); if (p.length >= 4) indexAdd(IX.water, { w: a[0] / 10 * PXM, path: mkPath(p, false), bb: ext(p, 40) }); });
  HDATA.roads.forEach((a) => {
    const p = decPts(a, 4);
    if (p.length < 4) return;
    const w = a[2] / 10 * PXM;
    indexAdd(IX.roads, { cls: ROAD_CLS[a[0]], ci: a[0], name: a[1], w, oneway: a[3] & 1, bridge: a[3] & 2, sidewalk: a[3] & 4, path: mkPath(p, false), pts: p, bb: ext(p, w + 60) });
  });
  HDATA.blds.forEach((a, i) => {
    const p = decPts(a, 2);
    if (p.length < 6) return;
    const kind = BLD_KINDS[a[0]];
    const col = { church: '#cfa66b', hospital: '#e4e7ea', police: '#4f6275', school: '#b5714f', industrial: '#9ea2a6', public: '#c39a6a', station: '#8fa3b0', sport: '#a9b3bb', bull: '#d9bb8c' }[kind] || ROOF[(hash2(i, 7) * ROOF.length) | 0];
    indexAdd(IX.blds, { kind, col, h: a[1] / 10, pts: p, path: mkPath(p, true), bb: ext(p, 30) });
  });
  // vallas, muros, muralla y setos (0 valla, 1 muro, 2 muralla, 3 seto, 4 valla metálica)
  HDATA.fences.forEach((a) => { const p = decPts(a, 1); if (p.length >= 4) { const f = { type: a[0], pts: p, path: mkPath(p, false), bb: ext(p, 10) }; fences.push(f); indexAdd(IX.fences, f); } });
  // negocios reales con su rótulo en la fachada
  for (const [ni, ci, x, y, a, w] of HDATA.biz) business.push({ name: HDATA.names[ni], cat: HDATA.bizcats[ci], x: x * PXM, y: y * PXM, a, w });
  HDATA.rails.forEach((a) => { const p = decPts(a, 0); if (p.length >= 4) indexAdd(IX.rails, { path: mkPath(p, false), bb: ext(p, 20) }); });
  for (const [n, x, y, k] of HDATA.pois) { if (!POIS.some((q) => q.name === n && dist(q.x, q.y, x * PXM, y * PXM) < 150 * PXM)) POIS.push({ name: n, x: x * PXM, y: y * PXM, kind: k }); }
  for (const [n, x, y] of HDATA.places) PLACES_N.push({ name: n, x: x * PXM, y: y * PXM });
  // Árboles: los de OpenStreetMap y otros repartidos por parques
  const tq = PXM / HDATA.q;
  for (let i = 0; i < HDATA.trees.length; i += 2) trees.push({ x: HDATA.trees[i] * tq, y: HDATA.trees[i + 1] * tq, r: 18 + hash2(i, 3) * 14, c: hash2(i, 5) });
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (tiles[y * MW + x] === PARK && hash2(x, y) < 0.012) trees.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, r: 20 + hash2(y, x) * 16, c: hash2(x + 1, y) });
  }
  genGraph();
}

// ---------------- Red de calles para el tráfico ----------------
const NG = 512, NGW = Math.ceil(WORLD_W / NG), NGH = Math.ceil(WORLD_H / NG);
const nodeGrid = Array.from({ length: NGW * NGH }, () => []), edgeGrid = Array.from({ length: NGW * NGH }, () => []);
function genGraph() {
  const g = HDATA.gnodes, q = PXM / HDATA.q;
  for (let i = 0; i < g.length; i += 2) nodes.push({ px: g[i] * q, py: g[i + 1] * q, out: [], inn: [] });
  const e = HDATA.gedges;
  for (let i = 0; i < e.length; i += 6) {
    const A = nodes[e[i]], B = nodes[e[i + 1]], dx = B.px - A.px, dy = B.py - A.py, len = Math.hypot(dx, dy) || 1;
    const w = e[i + 2] / 10 * PXM, ow = e[i + 3];
    const id = edges.length;
    edges.push({ a: e[i], b: e[i + 1], dx: dx / len, dy: dy / len, len, w, ow, ci: e[i + 4], name: e[i + 5], off: ow ? (w > 7 * PXM ? w / 4 : 0) : Math.min(w / 4, 2.2 * PXM) });
    A.out.push(id); B.inn.push(id);
    const mx = (A.px + B.px) / 2, my = (A.py + B.py) / 2;
    const c = clamp(Math.floor(my / NG), 0, NGH - 1) * NGW + clamp(Math.floor(mx / NG), 0, NGW - 1);
    edgeGrid[c].push(id);
  }
  nodes.forEach((n, i) => { nodeGrid[clamp(Math.floor(n.py / NG), 0, NGH - 1) * NGW + clamp(Math.floor(n.px / NG), 0, NGW - 1)].push(i); });
  // Farolas en los cruces
  nodes.forEach((n) => {
    const nb = new Set([...n.out.map((k) => edges[k].b), ...n.inn.map((k) => edges[k].a)]);
    if (nb.size < 3) return;
    const w = Math.max(...n.out.map((k) => edges[k].w), 5 * PXM);
    for (const [sx, sy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const x = n.px + sx * (w / 2 + 2 * PXM) * 0.8, y = n.py + sy * (w / 2 + 2 * PXM) * 0.8;
      if (tileAtPx(x, y) === WALK) { lamps.push({ x, y }); break; }
    }
  });
}

function nearestNode(px, py) {
  let best = 0, bd = Infinity;
  const cx = Math.floor(px / NG), cy = Math.floor(py / NG);
  for (let r = 0; r < 6 && bd === Infinity; r++) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= NGW || y >= NGH) continue;
      for (const i of nodeGrid[y * NGW + x]) { const d = dist2(px, py, nodes[i].px, nodes[i].py); if (d < bd) { bd = d; best = i; } }
    }
  }
  return best;
}
function edgesNear(px, py, rad) {
  const out = [];
  for (let y = Math.floor((py - rad) / NG); y <= Math.floor((py + rad) / NG); y++)
    for (let x = Math.floor((px - rad) / NG); x <= Math.floor((px + rad) / NG); x++)
      if (x >= 0 && y >= 0 && x < NGW && y < NGH) for (const k of edgeGrid[y * NGW + x]) out.push(k);
  return out;
}

function streetAt(px, py) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return '';
  const n = tnames[ty * MW + tx];
  return n ? HDATA.names[n - 1] : '';
}

function districtAt(px, py) {
  let best = null, bd = Infinity;
  for (const p of PLACES_N) { const d = dist2(px, py, p.x, p.y); if (d < bd) { bd = d; best = p; } }
  if (!best || bd > (900 * PXM) ** 2) return 'Afueras de Huesca';
  return best.name;
}

function lineOfSight(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by), n = Math.ceil(d / 12);
  for (let i = 1; i < n; i++) { const t = i / n; if (solidPx(ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
  return true;
}

// Casilla abierta más cercana de los tipos pedidos (búsqueda en espiral)
function nearOpen(px, py, types) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  for (let r = 0; r < 150; r++) {
    for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
      if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
      if (types.includes(tileAt(x, y))) {
        // que tenga sitio alrededor
        let ok = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (SOLID(tileAt(x + dx, y + dy))) ok = false;
        if (ok) return { x: (x + 0.5) * T, y: (y + 0.5) * T };
      }
    }
  }
  return { x: px, y: py };
}
function poiPos(name) {
  const p = POIS.find((q) => q.name === name) || POIS.find((q) => q.name.includes(name));
  return p ? { x: p.x, y: p.y } : { x: WORLD_W / 2, y: WORLD_H / 2 };
}

let CITY = { x: WORLD_W / 2, y: WORLD_H / 2 };
function randomTile(types, test, radius) {
  const rad = radius || 1300 * PXM;
  for (let k = 0; k < 600; k++) {
    const a = R() * TAU, d = Math.sqrt(R()) * rad, x = CITY.x + Math.cos(a) * d, y = CITY.y + Math.sin(a) * d;
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (types.includes(tileAt(tx, ty)) && !SOLID(tileAt(tx + 1, ty)) && !SOLID(tileAt(tx, ty + 1)) && (!test || test(tx, ty))) return { x: (tx + 0.5) * T, y: (ty + 0.5) * T };
  }
  return { x: CITY.x, y: CITY.y };
}
