// La ciudad: Huesca estilizada sobre una cuadrícula de casillas
const T = 40, MW = 116, MH = 116;
const GRASS = 0, ROAD = 1, WALK = 2, BLD = 3, WATER = 4, PARK = 5, PLAZA = 6, LAND = 8, FIELD = 9;
const F_H = 1, F_V = 2, F_HC = 4, F_VC = 8, F_BRIDGE = 16;
const tiles = new Uint8Array(MW * MH);
const flags = new Uint8Array(MW * MH);
const lotOf = new Int16Array(MW * MH).fill(-1);
const landOf = new Int8Array(MW * MH).fill(-1);
const lots = [], trees = [], lamps = [];
const nodes = [];
const SOLID = (t) => t === BLD || t === LAND || t === WATER;

function tileAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return BLD;
  return tiles[ty * MW + tx];
}
const tileAtPx = (px, py) => tileAt(Math.floor(px / T), Math.floor(py / T));
const solidPx = (px, py) => SOLID(tileAtPx(px, py));

// Calles: [eje, desde, hasta, nombre]. El eje es la línea central entre los dos carriles.
const HROADS = [
  [8, 8, 102, 'Ronda Montearagón'],
  [20, 8, 102, 'Avenida Pirineos'],
  [30, 8, 102, 'Calle Tarbes'],
  [38, 8, 42, 'Avenida Martínez de Velasco'], [38, 42, 68, 'Coso Alto'], [38, 68, 102, 'Avenida Monegros'],
  [50, 8, 42, 'Calle San Jorge'], [50, 42, 68, 'Calle Ramiro el Monje'], [50, 68, 102, 'Calle Zaragoza'],
  [62, 8, 42, 'Calle del Parque'], [62, 42, 68, 'Coso Bajo'], [62, 68, 102, 'Avenida de la Paz'],
  [72, 8, 20, 'Avenida Juan XXIII'], [72, 42, 102, 'Avenida Juan XXIII'],
  [84, 8, 102, 'Paseo Lucas Mallada'],
  [102, 8, 102, 'Ronda Sur'],
];
const VROADS = [
  [8, 8, 102, 'Ronda Oeste'],
  [20, 8, 84, 'Avenida del Ejército'],
  [32, 8, 62, 'Calle Valentín Carderera'], [32, 84, 102, 'Calle Valentín Carderera'],
  [42, 8, 38, 'Paseo Ramón y Cajal'], [42, 38, 62, 'Coso Bajo'], [42, 62, 102, 'Paseo Ramón y Cajal'],
  [55, 8, 38, 'Calle Cabestany'], [55, 50, 62, 'Calle Porches de Galicia'], [55, 62, 102, 'Calle Cabestany'],
  [68, 8, 38, 'Avenida de los Danzantes'], [68, 38, 62, 'Coso Alto'], [68, 62, 102, 'Avenida de los Danzantes'],
  [80, 8, 102, 'Ronda Misericordia'],
  [92, 8, 102, 'Calle Joaquín Costa'],
  [102, 8, 102, 'Ronda Este'],
];

const LANDMARKS = [
  { id: 'catedral', name: 'Catedral', x: 45, y: 40, w: 7, h: 8, kind: 'catedral', col: '#cfa66b' },
  { id: 'plazacat', name: 'Plaza de la Catedral', short: '', x: 52, y: 40, w: 8, h: 8, kind: 'plaza', tile: PLAZA },
  { id: 'ayto', name: 'Ayuntamiento', short: '', x: 60, y: 41, w: 5, h: 6, kind: 'ayto', col: '#c39a6a' },
  { id: 'sanpedro', name: 'San Pedro el Viejo', short: 'San Pedro', x: 45, y: 52, w: 6, h: 7, kind: 'iglesia', col: '#c49c68' },
  { id: 'allue', name: 'Plaza López Allué', short: 'López Allué', x: 58, y: 53, w: 7, h: 6, kind: 'porches', tile: PLAZA },
  { id: 'toros', name: 'Plaza de Toros', short: 'Toros', x: 34, y: 53, w: 6, h: 6, kind: 'toros', col: '#d9bb8c' },
  { id: 'navarra', name: 'Plaza de Navarra', short: 'Pza. Navarra', x: 56, y: 63, w: 11, h: 8, kind: 'navarra', tile: PLAZA },
  { id: 'olimpia', name: 'Teatro Olimpia', short: 'Olimpia', x: 45, y: 64, w: 7, h: 6, kind: 'teatro', col: '#a8463e' },
  { id: 'estacion', name: 'Estación Intermodal', short: 'Estación', x: 57, y: 74, w: 9, h: 8, kind: 'estacion', col: '#8fa3b0' },
  { id: 'parque', name: 'Parque Miguel Servet', short: 'Parque M. Servet', x: 21, y: 63, w: 20, h: 20, kind: 'parque', tile: PARK },
  { id: 'alcoraz', name: 'Estadio El Alcoraz', short: 'El Alcoraz', x: 11, y: 87, w: 18, h: 12, kind: 'estadio', col: '#9aa0a8' },
  { id: 'hospital', name: 'Hospital San Jorge', short: 'Hospital', x: 22, y: 22, w: 8, h: 6, kind: 'hospital', col: '#e6e8ea' },
  { id: 'comisaria', name: 'Comisaría', short: 'Comisaría', x: 70, y: 52, w: 8, h: 8, kind: 'comisaria', col: '#4f6275' },
  { id: 'casino', name: 'Casino', x: 58, y: 32, w: 7, h: 4, kind: 'casino', col: '#e3d3b0' },
  { id: 'congresos', name: 'Palacio de Congresos', short: 'Congresos', x: 70, y: 74, w: 8, h: 8, kind: 'congresos', col: '#dfe3e6' },
  { id: 'campus', name: 'Campus Universitario', short: 'Campus', x: 70, y: 10, w: 8, h: 8, kind: 'campus', col: '#b5714f' },
  { id: 'taller', name: 'Taller Pinta y Pinta', short: 'Pinta y Pinta', x: 93, y: 63, w: 5, h: 5, kind: 'taller', tile: PLAZA },
  { id: 'castillo', name: 'Castillo de Montearagón', short: 'Montearagón', x: 106, y: 1, w: 8, h: 6, kind: 'castillo', col: '#b49a74' },
  { id: 'masia', name: 'Masía', x: 110, y: 12, w: 3, h: 4, kind: 'masia', col: '#b8643f' },
  { id: 'escondite', name: 'Escondite', x: 105, y: 12, w: 5, h: 4, kind: 'pad', tile: PLAZA },
];
const LM = {};
LANDMARKS.forEach((l) => (LM[l.id] = l));
const ROOF_TEJA = ['#b4553a', '#c0643f', '#a64b34', '#c97a4f', '#b86b45', '#9e4a33'];
const ROOF_PLANA = ['#a9a39a', '#bdb6a8', '#8f8a83', '#c9c1b0', '#9a9fa6', '#b3a58f'];
const riverX = (y) => 86 + 2 * Math.sin(y / 9);

function genMap() {
  srand(2026);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const inside = x >= 7 && x <= 102 && y >= 7 && y <= 102;
    tiles[y * MW + x] = inside ? BLD : FIELD;
  }
  // Monumentos y espacios abiertos
  LANDMARKS.forEach((L, i) => {
    for (let y = L.y; y < L.y + L.h; y++) for (let x = L.x; x < L.x + L.w; x++) {
      tiles[y * MW + x] = L.tile !== undefined ? L.tile : LAND;
      landOf[y * MW + x] = i;
    }
  });
  // Estanque del parque
  for (let y = 63; y < 83; y++) for (let x = 21; x < 41; x++) {
    const dx = (x + 0.5 - 33) / 4.2, dy = (y + 0.5 - 75) / 3;
    if (dx * dx + dy * dy < 1) tiles[y * MW + x] = WATER;
  }
  // Río Isuela
  for (let y = 0; y < MH; y++) {
    const cx = riverX(y);
    for (let x = 78; x < 96; x++) {
      const d = Math.abs(x + 0.5 - cx), i = y * MW + x;
      if (d < 1.7) tiles[i] = WATER;
      else if (d < 3.4 && tiles[i] !== LAND) tiles[i] = tiles[i] === FIELD ? GRASS : PARK;
    }
  }
  // Calles
  for (const [y, x0, x1] of HROADS) for (let x = x0 - 1; x <= x1; x++) for (const row of [y - 1, y]) {
    const i = row * MW + x;
    if (tiles[i] === WATER) flags[i] |= F_BRIDGE;
    tiles[i] = ROAD; flags[i] |= F_H; if (row === y) flags[i] |= F_HC;
  }
  for (const [x, y0, y1] of VROADS) for (let y = y0 - 1; y <= y1; y++) for (const col of [x - 1, x]) {
    const i = y * MW + col;
    if (tiles[i] === WATER) flags[i] |= F_BRIDGE;
    tiles[i] = ROAD; flags[i] |= F_V; if (col === x) flags[i] |= F_VC;
  }
  // Aceras junto a las calles
  const near = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(x + dx, y + dy) === ROAD) return true;
    return false;
  };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x;
    if (tiles[i] === BLD && near(x, y)) tiles[i] = WALK;
    else if (tiles[i] === FIELD && near(x, y)) tiles[i] = GRASS;
  }
  // Camino de tierra hacia la masía
  for (let x = 103; x < 105; x++) for (let y = 12; y < 16; y++) tiles[y * MW + x] = GRASS;
  genLots();
  // Árboles
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const t = tiles[y * MW + x];
    if ((t === PARK && rnd() < 0.3) || (t === FIELD && rnd() < 0.012) || (t === GRASS && rnd() < 0.04)) {
      trees.push({ x: (x + 0.2 + rnd() * 0.6) * T, y: (y + 0.2 + rnd() * 0.6) * T, r: 11 + rnd() * 9, c: rnd() });
    }
  }
  genGraph();
  // Farolas en las esquinas
  for (const n of nodes) for (const [sx, sy] of [[-1, -1], [1, 1]]) {
    const px = n.px + sx * 1.3 * T, py = n.py + sy * 1.3 * T;
    if (tileAtPx(px, py) === WALK) lamps.push({ x: px, y: py });
  }
}

function genLots() {
  const region = new Int32Array(MW * MH).fill(-1);
  let rid = 0;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x;
    if (tiles[i] !== BLD || region[i] >= 0) continue;
    const stack = [i]; region[i] = rid;
    let x0 = x, x1 = x, y0 = y, y1 = y;
    while (stack.length) {
      const j = stack.pop(), jx = j % MW, jy = (j / MW) | 0;
      if (jx < x0) x0 = jx; if (jx > x1) x1 = jx; if (jy < y0) y0 = jy; if (jy > y1) y1 = jy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = jx + dx, ny = jy + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const k = ny * MW + nx;
        if (tiles[k] === BLD && region[k] < 0) { region[k] = rid; stack.push(k); }
      }
    }
    const r = rid++;
    const split = (sx, sy, w, h) => {
      if (w > 4 && (w >= h || h <= 4)) {
        const c = clamp(Math.round(w / 2 + (rnd() - 0.5) * (w - 4)), 2, w - 2);
        split(sx, sy, c, h); split(sx + c, sy, w - c, h); return;
      }
      if (h > 4) {
        const c = clamp(Math.round(h / 2 + (rnd() - 0.5) * (h - 4)), 2, h - 2);
        split(sx, sy, w, c); split(sx, sy + c, w, h - c); return;
      }
      const id = lots.length, teja = rnd() < 0.62;
      const col = teja ? ROOF_TEJA[(rnd() * ROOF_TEJA.length) | 0] : ROOF_PLANA[(rnd() * ROOF_PLANA.length) | 0];
      let n = 0;
      for (let yy = sy; yy < sy + h; yy++) for (let xx = sx; xx < sx + w; xx++) {
        const k = yy * MW + xx;
        if (region[k] === r) { lotOf[k] = id; n++; }
      }
      if (n) lots.push({ x: sx, y: sy, w, h, col, dark: shade(col, -0.18), teja, full: n === w * h, d: rnd() });
      else lots.push(null);
    };
    split(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }
}

// Grafo de calles para el tráfico
function genGraph() {
  const map = new Map();
  const nid = (x, y) => {
    const k = x * 1000 + y;
    let id = map.get(k);
    if (id === undefined) { id = nodes.length; nodes.push({ x, y, px: x * T, py: y * T, nb: [] }); map.set(k, id); }
    return id;
  };
  const link = (a, b) => { if (!nodes[a].nb.includes(b)) { nodes[a].nb.push(b); nodes[b].nb.push(a); } };
  for (const [y, x0, x1] of HROADS) {
    const pts = new Set([x0, x1]);
    for (const [x, y0, y1] of VROADS) if (y >= y0 && y <= y1 && x >= x0 && x <= x1) pts.add(x);
    const s = [...pts].sort((a, b) => a - b);
    for (let i = 0; i + 1 < s.length; i++) link(nid(s[i], y), nid(s[i + 1], y));
  }
  for (const [x, y0, y1] of VROADS) {
    const pts = new Set([y0, y1]);
    for (const [y, x0, x1] of HROADS) if (x >= x0 && x <= x1 && y >= y0 && y <= y1) pts.add(y);
    const s = [...pts].sort((a, b) => a - b);
    for (let i = 0; i + 1 < s.length; i++) link(nid(x, s[i]), nid(x, s[i + 1]));
  }
}

function nearestNode(px, py) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = dist2(px, py, nodes[i].px, nodes[i].py);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function streetAt(px, py) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  const f = flags[ty * MW + tx] || 0;
  if (tileAt(tx, ty) !== ROAD) return '';
  if (f & F_H) for (const [y, x0, x1, n] of HROADS) if ((ty === y - 1 || ty === y) && tx >= x0 - 1 && tx <= x1) return n;
  for (const [x, y0, y1, n] of VROADS) if ((tx === x - 1 || tx === x) && ty >= y0 - 1 && ty <= y1) return n;
  return '';
}

function districtAt(px, py) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  if (tx < 7 || tx > 102 || ty < 7 || ty > 102) return tx > 102 && ty < 18 ? 'Montearagón' : 'Hoya de Huesca';
  if (tx >= 41 && tx <= 68 && ty >= 37 && ty <= 62) return 'Casco Antiguo';
  if (tx >= 80 && tx <= 92) return 'Ribera del Isuela';
  const c = tx < 41 ? 0 : tx <= 68 ? 1 : 2, r = ty < 37 ? 0 : ty <= 62 ? 1 : 2;
  return [['Santo Domingo', 'Santiago', 'Perpetuo Socorro'], ['San Martín', 'Centro', 'Pirineos'], ['Encarnación', 'San Lorenzo', 'San José']][r][c];
}

function lineOfSight(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by), n = Math.ceil(d / 18);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (solidPx(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

function randomTile(types, test) {
  for (let k = 0; k < 400; k++) {
    const x = 9 + ((R() * 92) | 0), y = 9 + ((R() * 92) | 0);
    if (types.includes(tiles[y * MW + x]) && (!test || test(x, y))) return { x: (x + 0.5) * T, y: (y + 0.5) * T };
  }
  return { x: 61 * T, y: 73.5 * T };
}
