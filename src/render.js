// Dibujo del mundo
const COL = {
  road: '#45474d', bridge: '#5b5e66', walk: '#bdb7ab', walkSeam: '#aaa498', water: '#3d8db0', park: '#6fa44a', park2: '#679c43',
  plaza: '#dcc9a3', plaza2: '#d2bd94', grass: '#8fb25a', field: ['#d1b65e', '#93b04f', '#a9845a', '#bfc66c', '#c7a24f'],
};

function drawGround(ctx, v) {
  const x0 = Math.max(0, Math.floor(v.l / T)), x1 = Math.min(MW - 1, Math.floor(v.r / T));
  const y0 = Math.max(0, Math.floor(v.t / T)), y1 = Math.min(MH - 1, Math.floor(v.b / T));
  const time = game.time;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const i = ty * MW + tx, t = tiles[i], px = tx * T, py = ty * T, f = flags[i];
    switch (t) {
      case ROAD: {
        ctx.fillStyle = f & F_BRIDGE ? COL.bridge : COL.road; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        const h = f & F_H, vv = f & F_V;
        ctx.fillStyle = '#e9e5d6';
        if (h && !vv && f & F_HC) { ctx.fillRect(px + 4, py - 1, 18, 2); }
        if (vv && !h && f & F_VC) { ctx.fillRect(px - 1, py + 4, 2, 18); }
        // Pasos de cebra junto a los cruces
        if (h && !vv) {
          const l = flags[i - 1] & F_V && tiles[i - 1] === ROAD, r = flags[i + 1] & F_V && tiles[i + 1] === ROAD;
          if (l || r) { ctx.fillStyle = 'rgba(240,236,222,.85)'; const bx = l ? px + 6 : px + T - 16; for (let k = 0; k < 4; k++) ctx.fillRect(bx, py + 3 + k * 10, 10, 5); }
        }
        if (vv && !h) {
          const u = flags[i - MW] & F_H && tiles[i - MW] === ROAD, d = flags[i + MW] & F_H && tiles[i + MW] === ROAD;
          if (u || d) { ctx.fillStyle = 'rgba(240,236,222,.85)'; const by = u ? py + 6 : py + T - 16; for (let k = 0; k < 4; k++) ctx.fillRect(px + 3 + k * 10, by, 5, 10); }
        }
        if (f & F_BRIDGE) {
          ctx.fillStyle = '#8b8f96';
          if (h && tileAt(tx, ty - 1) !== ROAD) ctx.fillRect(px, py, T + 0.5, 4);
          if (h && tileAt(tx, ty + 1) !== ROAD) ctx.fillRect(px, py + T - 4, T + 0.5, 4);
        }
        break;
      }
      case WALK:
        ctx.fillStyle = COL.walk; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        ctx.fillStyle = COL.walkSeam; ctx.fillRect(px, py, T, 1); ctx.fillRect(px, py + 20, T, 1); ctx.fillRect(px, py, 1, T); ctx.fillRect(px + 20, py, 1, T);
        break;
      case BLD: {
        const L = lots[lotOf[i]];
        ctx.fillStyle = L ? L.col : '#a99';
        ctx.fillRect(px, py, T + 0.5, T + 0.5);
        break;
      }
      case WATER: {
        ctx.fillStyle = COL.water; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        ctx.fillStyle = 'rgba(255,255,255,.13)';
        const o = ((time * 14 + tx * 7) % T);
        ctx.fillRect(px + ((o + ty * 13) % T), py + 10, 9, 2); ctx.fillRect(px + ((o * 1.3 + 20) % T), py + 28, 7, 2);
        break;
      }
      case PARK:
        ctx.fillStyle = hash2(tx, ty) < 0.5 ? COL.park : COL.park2; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        break;
      case PLAZA:
        ctx.fillStyle = (tx + ty) & 1 ? COL.plaza : COL.plaza2; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        break;
      case LAND: {
        const L = LANDMARKS[landOf[i]];
        ctx.fillStyle = L.col; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        break;
      }
      case FIELD: {
        const k = (hash2(Math.floor(tx / 6), Math.floor(ty / 5)) * 5) | 0;
        ctx.fillStyle = COL.field[k]; ctx.fillRect(px, py, T + 0.5, T + 0.5);
        ctx.fillStyle = 'rgba(0,0,0,.06)';
        for (let s = 0; s < 4; s++) ctx.fillRect(px, py + s * 10 + 3, T, 3);
        break;
      }
      default:
        ctx.fillStyle = COL.grass; ctx.fillRect(px, py, T + 0.5, T + 0.5);
    }
  }
  // Sombras de los edificios hacia el sureste
  ctx.fillStyle = 'rgba(20,20,30,.22)';
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const t = tiles[ty * MW + tx];
    if (t !== BLD && t !== LAND) continue;
    if (!SOLID(tileAt(tx, ty + 1)) && tileAt(tx, ty + 1) !== WATER) ctx.fillRect(tx * T + 8, (ty + 1) * T, T, 9);
    if (!SOLID(tileAt(tx + 1, ty))) ctx.fillRect((tx + 1) * T, ty * T + 8, 9, T - (SOLID(tileAt(tx, ty + 1)) ? 0 : 8));
  }
  // Tejados: líneas entre parcelas y detalles
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const i = ty * MW + tx;
    if (tiles[i] !== BLD) continue;
    const id = lotOf[i];
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    if (lotOf[i + 1] !== id) ctx.fillRect(tx * T + T - 2, ty * T, 2, T);
    if (lotOf[i + MW] !== id) ctx.fillRect(tx * T, ty * T + T - 2, T, 2);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    if (lotOf[i - 1] !== id) ctx.fillRect(tx * T, ty * T, 2, T);
    if (lotOf[i - MW] !== id) ctx.fillRect(tx * T, ty * T, T, 2);
  }
  const seen = new Set();
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const id = lotOf[ty * MW + tx];
    if (id < 0 || seen.has(id)) continue;
    seen.add(id);
    const L = lots[id];
    if (!L || !L.full) continue;
    const x = L.x * T, y = L.y * T, w = L.w * T, h = L.h * T;
    if (L.teja) {
      ctx.fillStyle = L.dark;
      if (w >= h) ctx.fillRect(x + 2, y + h / 2, w - 4, h / 2 - 2); else ctx.fillRect(x + w / 2, y + 2, w / 2 - 2, h - 4);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      if (w >= h) ctx.fillRect(x + 2, y + h / 2 - 1, w - 4, 2); else ctx.fillRect(x + w / 2 - 1, y + 2, 2, h - 4);
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2; ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
      ctx.fillStyle = '#d7d7d3'; ctx.fillRect(x + 10 + L.d * (w - 34), y + 12, 14, 10);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 12 + L.d * (w - 34), y + 22, 14, 3);
      if (L.d > 0.6) { ctx.fillStyle = '#7ec3e0'; ctx.fillRect(x + w - 22, y + h - 20, 10, 8); }
    }
  }
  for (const L of LANDMARKS) {
    if ((L.x + L.w) * T < v.l || L.x * T > v.r || (L.y + L.h) * T < v.t || L.y * T > v.b) continue;
    drawLandmark(ctx, L);
  }
}

function drawLandmark(ctx, L) {
  const x = L.x * T, y = L.y * T, w = L.w * T, h = L.h * T, cx = x + w / 2, cy = y + h / 2;
  ctx.save();
  switch (L.kind) {
    case 'catedral': {
      ctx.fillStyle = '#b38a55'; ctx.fillRect(x + 6, y + h * 0.3, w - 40, h * 0.4); // nave
      ctx.fillStyle = '#c69a60'; ctx.fillRect(x + w * 0.55, y + 8, w * 0.16, h - 16); // crucero
      ctx.fillStyle = '#b38a55'; ctx.beginPath(); ctx.arc(x + w - 36, cy, h * 0.2, -Math.PI / 2, Math.PI / 2); ctx.fill(); // ábside
      ctx.strokeStyle = 'rgba(70,45,20,.4)'; ctx.lineWidth = 2;
      for (let k = 1; k < 6; k++) { ctx.beginPath(); ctx.moveTo(x + 6 + k * (w - 46) / 6, y + h * 0.3); ctx.lineTo(x + 6 + k * (w - 46) / 6, y + h * 0.7); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x + 20, y + 22, 64, 64); // sombra torre
      ctx.fillStyle = '#d9b47a'; ctx.fillRect(x + 8, y + 8, 64, 64); // torre
      ctx.fillStyle = '#a77d46'; ctx.fillRect(x + 22, y + 22, 36, 36);
      ctx.fillStyle = '#6d4c26'; ctx.fillRect(x + 37, y + 26, 6, 28); ctx.fillRect(x + 26, y + 37, 28, 6);
      ctx.fillStyle = '#7a5530'; ctx.fillRect(x + 4, y + h * 0.42, 6, h * 0.16); // portada
      break;
    }
    case 'iglesia': {
      ctx.fillStyle = '#a98250'; ctx.fillRect(x + 6, y + 6, w - 12, h * 0.38);
      ctx.fillStyle = '#7fa35a'; ctx.fillRect(x + 30, y + h * 0.5, w - 60, h * 0.4); // claustro
      ctx.strokeStyle = '#e3cfa6'; ctx.lineWidth = 6; ctx.strokeRect(x + 27, y + h * 0.5 - 3, w - 54, h * 0.4 + 6);
      ctx.fillStyle = '#9a7445'; ctx.fillRect(x + w - 56, y + 10, 40, 40);
      break;
    }
    case 'ayto': {
      ctx.fillStyle = '#ab8457'; ctx.fillRect(x + 30, y + 30, w - 60, h - 60);
      ctx.fillStyle = '#d9c39b'; ctx.fillRect(x + 50, y + 50, w - 100, h - 100);
      ctx.fillStyle = '#ccc'; ctx.fillRect(cx - 1, y + 4, 2, 28);
      ctx.fillStyle = '#c8102e'; ctx.fillRect(cx + 1, y + 4, 16, 10); ctx.fillStyle = '#fff'; ctx.fillRect(cx + 1, y + 8, 16, 2);
      break;
    }
    case 'toros': {
      ctx.fillStyle = '#c8a675'; ctx.beginPath(); ctx.arc(cx, cy, w / 2 - 2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a3814f';
      for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; ctx.fillRect(cx + Math.cos(a) * (w / 2 - 16) - 2, cy + Math.sin(a) * (w / 2 - 16) - 2, 4, 4); }
      ctx.fillStyle = '#e8cf98'; ctx.beginPath(); ctx.arc(cx, cy, w / 2 - 40, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8a1c1c'; ctx.lineWidth = 4; ctx.stroke();
      break;
    }
    case 'navarra': {
      ctx.fillStyle = '#7fae55';
      for (const [a, b] of [[0.12, 0.15], [0.7, 0.15], [0.12, 0.65], [0.7, 0.65]]) ctx.fillRect(x + w * a, y + h * b, w * 0.18, h * 0.2);
      ctx.fillStyle = '#c4b28c'; ctx.beginPath(); ctx.arc(cx, cy, 58, 0, TAU); ctx.fill();
      ctx.fillStyle = COL.water; ctx.beginPath(); ctx.arc(cx, cy, 48, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(cx, cy, 20 + Math.sin(game.time * 3) * 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e6dcc6'; ctx.beginPath(); ctx.arc(cx, cy, 12, 0, TAU); ctx.fill();
      break;
    }
    case 'porches': {
      ctx.strokeStyle = '#b39a70'; ctx.lineWidth = 14; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
      ctx.fillStyle = '#8f7a57';
      for (let k = 0; k <= w / 20; k++) { ctx.fillRect(x + k * 20 - 2, y + 12, 4, 4); ctx.fillRect(x + k * 20 - 2, y + h - 16, 4, 4); }
      ctx.fillStyle = '#c2a06a'; ctx.beginPath(); ctx.arc(cx, cy, 14, 0, TAU); ctx.fill();
      break;
    }
    case 'teatro': {
      ctx.fillStyle = '#8c332d'; ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
      ctx.fillStyle = '#f2d35b'; ctx.fillRect(x + 20, y + h - 18, w - 40, 8);
      ctx.fillStyle = '#5e211d'; ctx.beginPath(); ctx.arc(cx, cy - 10, 50, 0, TAU); ctx.fill();
      break;
    }
    case 'estacion': {
      ctx.fillStyle = '#6f8695'; ctx.fillRect(x + 6, y + 6, w - 12, h * 0.35);
      ctx.fillStyle = '#596b77'; for (let k = 0; k < 8; k++) ctx.fillRect(x + 10 + k * (w - 20) / 8, y + 8, 3, h * 0.35 - 4);
      ctx.fillStyle = '#7a7368'; ctx.fillRect(x, y + h * 0.48, w, h * 0.5);
      ctx.fillStyle = '#9b8f7a'; for (let k = 0; k < 3; k++) { ctx.fillRect(x, y + h * 0.55 + k * 36, w, 3); ctx.fillRect(x, y + h * 0.55 + k * 36 + 14, w, 3); }
      ctx.fillStyle = '#5a5248'; for (let s = 0; s < w; s += 12) for (let k = 0; k < 3; k++) ctx.fillRect(x + s, y + h * 0.55 + k * 36 - 2, 4, 21);
      ctx.fillStyle = '#bdc9d1'; ctx.fillRect(x + 40, y + h * 0.55 + 36 - 4, 200, 24); // tren
      ctx.fillStyle = '#d7292e'; ctx.fillRect(x + 40, y + h * 0.55 + 36 + 6, 200, 4);
      break;
    }
    case 'parque': {
      ctx.strokeStyle = '#d9c79c'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(x, y + h * 0.3); ctx.bezierCurveTo(x + w * 0.3, y + h * 0.2, x + w * 0.6, y + h * 0.5, x + w, y + h * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, y); ctx.bezierCurveTo(x + w * 0.3, y + h * 0.4, x + w * 0.1, y + h * 0.7, x + w * 0.25, y + h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w * 0.65, y + h); ctx.bezierCurveTo(x + w * 0.6, y + h * 0.75, x + w * 0.85, y + h * 0.7, x + w, y + h * 0.8); ctx.stroke();
      ctx.fillStyle = '#e8e0cc'; ctx.beginPath(); ctx.arc(x + w * 0.62, y + h * 0.18, 26, 0, TAU); ctx.fill(); // templete
      ctx.fillStyle = '#9b4b3a'; ctx.beginPath(); ctx.arc(x + w * 0.62, y + h * 0.18, 18, 0, TAU); ctx.fill();
      break;
    }
    case 'estadio': {
      ctx.fillStyle = '#1f4e9c'; ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      ctx.fillStyle = '#8a1538'; ctx.fillRect(x + 4, y + 4, w - 8, 30); ctx.fillRect(x + 4, y + h - 34, w - 8, 30);
      ctx.fillStyle = '#3e8a3a'; ctx.fillRect(x + 50, y + 44, w - 100, h - 88);
      ctx.fillStyle = '#479a42'; for (let k = 0; k < 10; k += 2) ctx.fillRect(x + 50 + k * (w - 100) / 10, y + 44, (w - 100) / 10, h - 88);
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 58, y + 52, w - 116, h - 104);
      ctx.beginPath(); ctx.moveTo(cx, y + 52); ctx.lineTo(cx, y + h - 52); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 34, 0, TAU); ctx.stroke();
      ctx.strokeRect(x + 58, cy - 60, 50, 120); ctx.strokeRect(x + w - 108, cy - 60, 50, 120);
      break;
    }
    case 'hospital': {
      ctx.fillStyle = '#cfd4d8'; ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
      ctx.fillStyle = '#f4f6f7'; ctx.beginPath(); ctx.arc(cx, cy, 50, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2c8a4b'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#2c8a4b'; ctx.font = 'bold 54px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('H', cx, cy + 3);
      break;
    }
    case 'comisaria': {
      ctx.fillStyle = '#3e4f61'; ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
      ctx.fillStyle = '#e8edf2'; ctx.font = 'bold 30px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('POLICÍA', cx, cy);
      ctx.fillStyle = '#1d4fa0'; ctx.fillRect(x + 10, cy + 24, w - 20, 8);
      break;
    }
    case 'casino': {
      ctx.fillStyle = '#d4c094'; ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
      ctx.fillStyle = '#9fb3b8'; ctx.beginPath(); ctx.arc(cx, cy, 38, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c3d3d6'; ctx.beginPath(); ctx.arc(cx - 8, cy - 8, 18, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e2b13c'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, TAU); ctx.fill();
      break;
    }
    case 'congresos': {
      ctx.strokeStyle = '#b9c0c6'; ctx.lineWidth = 2;
      for (let k = 1; k < 8; k++) { ctx.beginPath(); ctx.moveTo(x + k * w / 8, y + 6); ctx.lineTo(x + k * w / 8, y + h - 6); ctx.stroke(); }
      ctx.fillStyle = '#8fb8cf'; ctx.fillRect(x + 20, y + 20, w * 0.4, h * 0.3);
      break;
    }
    case 'campus': {
      ctx.fillStyle = '#7da653'; ctx.fillRect(x + 60, y + 60, w - 120, h - 120);
      ctx.fillStyle = '#9c5d40'; ctx.fillRect(x + 6, y + 6, w - 12, 20);
      break;
    }
    case 'taller': {
      ctx.fillStyle = '#5a5d63'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#f2c200'; for (let k = 0; k < w; k += 28) ctx.fillRect(x + k, y, 14, 6);
      ctx.fillStyle = '#e03a3a'; ctx.fillRect(x + w - 50, y + 20, 40, h - 40);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PINTA Y PINTA', cx - 20, cy);
      break;
    }
    case 'castillo': {
      ctx.fillStyle = '#9e8664'; ctx.fillRect(x + 20, y + 20, w - 40, h - 40);
      ctx.fillStyle = '#c4b08a'; ctx.fillRect(x + 40, y + 40, w - 80, h - 80);
      ctx.fillStyle = '#8b7454';
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ctx.fillRect(x + 8 + a * (w - 56), y + 8 + b * (h - 56), 40, 40);
      break;
    }
    case 'masia': {
      ctx.fillStyle = '#8f4a31'; ctx.fillRect(x, y + h / 2, w, h / 2);
      break;
    }
    case 'pad': {
      ctx.strokeStyle = 'rgba(80,60,30,.35)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
      break;
    }
  }
  ctx.restore();
}

function drawTrees(ctx, v) {
  for (const t of trees) {
    if (t.x < v.l - 30 || t.x > v.r + 30 || t.y < v.t - 30 || t.y > v.b + 30) continue;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(t.x + 6, t.y + 7, t.r, 0, TAU); ctx.fill();
    ctx.fillStyle = t.c < 0.5 ? '#3f7d32' : '#4d8a37'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, TAU); ctx.fill();
  }
}

function drawLamps(ctx, v) {
  for (const l of lamps) {
    if (l.x < v.l || l.x > v.r || l.y < v.t || l.y > v.b) continue;
    ctx.fillStyle = '#505257'; ctx.beginPath(); ctx.arc(l.x, l.y, 3.5, 0, TAU); ctx.fill();
  }
}

function drawCar(ctx, c) {
  const w = c.t.w, h = c.t.h, ty = c.type;
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; rrect(ctx, -w / 2 + 3, -h / 2 + 4, w, h, 5); ctx.fill();
  if (ty === 'tractor') {
    ctx.fillStyle = '#1b1b1b'; ctx.fillRect(-w / 2, -h / 2 - 3, 14, h + 6); ctx.fillRect(w / 2 - 10, -h / 2 + 1, 8, h - 2);
    ctx.fillStyle = c.col; rrect(ctx, -w / 2 + 4, -h / 2 + 4, w - 6, h - 8, 3); ctx.fill();
    ctx.fillStyle = '#e8c21a'; ctx.fillRect(w / 2 - 6, -h / 2 + 5, 4, h - 10);
    ctx.fillStyle = 'rgba(160,210,230,.85)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 6, 14, h - 12);
  } else {
    ctx.fillStyle = c.col; rrect(ctx, -w / 2, -h / 2, w, h, ty === 'bus' ? 4 : 6); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(-w / 2 + 2, h / 2 - 4, w - 4, 3);
    const glass = c.dead ? '#222' : '#2a3a4a';
    if (ty === 'bus') {
      ctx.fillStyle = glass; ctx.fillRect(w / 2 - 8, -h / 2 + 3, 5, h - 6);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(-w / 2 + 8, -h / 2 + 4, w - 22, h - 8);
      ctx.fillStyle = '#ddd'; for (let k = 0; k < 3; k++) ctx.fillRect(-w / 2 + 14 + k * 20, -4, 12, 8);
    } else if (ty === 'furgoneta') {
      ctx.fillStyle = glass; ctx.fillRect(w / 2 - 12, -h / 2 + 3, 6, h - 6);
      ctx.fillStyle = shade(c.col, -0.08); ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 18, h - 6);
    } else {
      ctx.fillStyle = glass; ctx.fillRect(w * 0.12, -h / 2 + 2.5, w * 0.16, h - 5); ctx.fillRect(-w * 0.36, -h / 2 + 3, w * 0.1, h - 6);
      ctx.fillStyle = shade(c.col, 0.12); ctx.fillRect(-w * 0.26, -h / 2 + 3, w * 0.38, h - 6);
    }
    if (ty === 'policia') {
      ctx.fillStyle = '#1d4fa0'; ctx.fillRect(-w / 2 + 2, -h / 2, w - 4, 3); ctx.fillRect(-w / 2 + 2, h / 2 - 3, w - 4, 3);
      const on = c.ai && c.ai.chase && Math.floor(game.time * 8) % 2;
      ctx.fillStyle = on ? '#3a7bff' : '#16357a'; ctx.fillRect(-4, -h / 2 + 3, 6, h / 2 - 3);
      ctx.fillStyle = on ? '#7a1010' : '#ff3030'; ctx.fillRect(-4, 0, 6, h / 2 - 3);
    }
    if (ty === 'taxi') { ctx.fillStyle = '#21a24b'; ctx.fillRect(-4, -3, 7, 6); ctx.fillStyle = '#c8202f'; ctx.fillRect(-w / 2 + 1, -h / 2, w - 2, 2); }
    if (ty === 'deportivo') { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2 + 1, -2, w * 0.3, 4); }
  }
  if (!c.dead) {
    ctx.fillStyle = '#fff6c8'; ctx.fillRect(w / 2 - 3, -h / 2 + 2, 3, 4); ctx.fillRect(w / 2 - 3, h / 2 - 6, 3, 4);
    ctx.fillStyle = c.fwd < -5 || (c.ai && c.fwd > 0 && c.brake) ? '#ff4040' : '#a01818';
    ctx.fillRect(-w / 2, -h / 2 + 2, 2, 4); ctx.fillRect(-w / 2, h / 2 - 6, 2, 4);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.4)'; rrect(ctx, -w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 4); ctx.fill();
  }
  ctx.restore();
}

function drawPed(ctx, p, isPlayer) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
  if (p.state === 'down') {
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(2, 2, 13, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(-2, 0, 10, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(9, 0, 4.5, 0, TAU); ctx.fill();
    ctx.restore(); return;
  }
  const moving = Math.hypot(p.vx || 0, p.vy || 0) > 5, sw = moving ? Math.sin(p.anim * 14) * 5 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(3, 3, 7, 9, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2b2b33'; ctx.fillRect(sw - 3, -6, 6, 4); ctx.fillRect(-sw - 3, 2, 6, 4);
  ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 8.5, 0, 0, TAU); ctx.fill();
  if (p.fiesta) { ctx.fillStyle = '#1f9a4a'; ctx.fillRect(-1, -6, 4, 12); }
  if (isPlayer) { ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(-2, -5); ctx.lineTo(3, 0); ctx.lineTo(-2, 5); ctx.fill(); }
  ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(1, 0, 4.6, 0, TAU); ctx.fill();
  ctx.fillStyle = p.cop ? '#14213d' : p.hair; ctx.beginPath(); ctx.arc(0, 0, p.cop ? 5 : 4.2, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
  if (p.cop) { ctx.fillStyle = '#14213d'; ctx.fillRect(2, -4, 3, 8); }
  if (isPlayer && player.aimT > 0) { ctx.fillStyle = '#222'; ctx.fillRect(4, 3, 9, 3); }
  ctx.restore();
}

function drawParts(ctx) {
  for (const p of parts) {
    const k = p.life / p.max;
    ctx.globalAlpha = clamp(k, 0, 1) * (p.grow ? 0.55 : 1);
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.grow ? p.size * (1.6 - k) : p.size * (0.4 + k * 0.6), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffe680';
  for (const b of bullets) { ctx.fillRect(b.x - 2, b.y - 2, 4, 4); }
}

function drawPickups(ctx) {
  const t = game.time;
  for (const p of pickups) {
    const bob = Math.sin(t * 4 + p.x) * 2;
    ctx.save(); ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(2, 8 - bob, 9, 4, 0, 0, TAU); ctx.fill();
    if (p.type === 'money') {
      ctx.fillStyle = '#3f9c5a'; ctx.fillRect(-10, -6, 20, 12); ctx.fillStyle = '#c9f0b4'; ctx.fillRect(-7, -3, 14, 6);
      ctx.fillStyle = '#226b3a'; ctx.font = 'bold 9px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('€', 0, 0.5);
    } else if (p.type === 'health') {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d62b2b'; ctx.fillRect(-2.5, -7, 5, 14); ctx.fillRect(-7, -2.5, 14, 5);
    }
    ctx.restore();
  }
}

function drawHerb(ctx, x, y) {
  ctx.save(); ctx.translate(x, y + Math.sin(game.time * 4) * 2);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-7, 2, 14, 9);
  ctx.fillStyle = '#3aa64a';
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 6, Math.sin(a) * 5 - 3, 5, 3, a, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#5fd46a'; ctx.beginPath(); ctx.arc(0, -3, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawMarker(ctx, x, y, r, col, label) {
  const t = game.time, pulse = 0.5 + Math.sin(t * 4) * 0.5;
  ctx.save();
  ctx.fillStyle = col; ctx.globalAlpha = 0.22 + pulse * 0.12;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r * (0.75 + pulse * 0.2), 0, TAU); ctx.stroke();
  if (label) {
    ctx.globalAlpha = 1; ctx.fillStyle = '#1a1206'; ctx.font = '22px Bungee, Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - 2 - pulse * 3);
  }
  ctx.restore();
}

function drawLabels(ctx, v, z) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = clamp(13 / z, 13, 26);
  ctx.font = '600 ' + fs + 'px Archivo, sans-serif';
  for (const L of LANDMARKS) {
    if (!L.name || L.kind === 'pad') continue;
    const x = (L.x + L.w / 2) * T, y = L.y * T + 12;
    if (x < v.l - 200 || x > v.r + 200 || y < v.t - 50 || y > v.b + 50) continue;
    const w = ctx.measureText(L.name).width + 14;
    ctx.fillStyle = 'rgba(20,18,14,.72)'; rrect(ctx, x - w / 2, y - fs * 0.75, w, fs * 1.5, 5); ctx.fill();
    ctx.fillStyle = '#fbf3df'; ctx.fillText(L.name, x, y + 1);
  }
}

// Noche: oscuridad con farolas y faros recortados
let lightCv = null, lightCtx = null;
function darkness(h) {
  if (h >= 7.5 && h < 19) return 0;
  if (h >= 19 && h < 21.5) return (h - 19) / 2.5 * 0.66;
  if (h >= 5 && h < 7.5) return (1 - (h - 5) / 2.5) * 0.66;
  return 0.66;
}
function drawNight(ctx, v, cam, z, W, H, dpr) {
  const h = game.hour, dk = darkness(h);
  if (h >= 17.5 && h < 21) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = 'rgba(255,120,40,' + (0.12 * Math.sin((h - 17.5) / 3.5 * Math.PI)) + ')'; ctx.fillRect(0, 0, W, H); }
  if (dk < 0.02) return;
  if (!lightCv) { lightCv = document.createElement('canvas'); lightCtx = lightCv.getContext('2d'); }
  const sw = Math.ceil(W * dpr / 2), sh = Math.ceil(H * dpr / 2);
  if (lightCv.width !== sw || lightCv.height !== sh) { lightCv.width = sw; lightCv.height = sh; }
  const L = lightCtx, k = dpr / 2;
  L.setTransform(1, 0, 0, 1, 0, 0); L.globalCompositeOperation = 'source-over';
  L.clearRect(0, 0, sw, sh);
  L.fillStyle = 'rgba(6,10,32,' + dk + ')'; L.fillRect(0, 0, sw, sh);
  L.globalCompositeOperation = 'destination-out';
  L.setTransform(z * k, 0, 0, z * k, (W / 2 - cam.x * z) * k, (H / 2 - cam.y * z) * k);
  const glow = (x, y, r, a) => {
    const g = L.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    L.fillStyle = g; L.beginPath(); L.arc(x, y, r, 0, TAU); L.fill();
  };
  for (const l of lamps) if (l.x > v.l - 120 && l.x < v.r + 120 && l.y > v.t - 120 && l.y < v.b + 120) glow(l.x, l.y, 120, 0.85);
  const cat = LM.catedral; glow((cat.x + 3) * T, (cat.y + 4) * T, 300, 0.7);
  for (const c of cars) {
    if (c.dead || (!c.driver) || c.x < v.l - 250 || c.x > v.r + 250 || c.y < v.t - 250 || c.y > v.b + 250) continue;
    const cs = Math.cos(c.a), sn = Math.sin(c.a), fx = c.x + cs * c.t.w / 2, fy = c.y + sn * c.t.w / 2;
    const g = L.createRadialGradient(fx, fy, 0, fx, fy, 230);
    g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    L.fillStyle = g; L.beginPath(); L.moveTo(fx, fy); L.arc(fx, fy, 230, c.a - 0.42, c.a + 0.42); L.closePath(); L.fill();
    glow(c.x, c.y, 40, 0.5);
  }
  const P = player.car || player; glow(P.x, P.y, 70, 0.6);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(lightCv, 0, 0, W * dpr, H * dpr);
  // Brillo cálido de las farolas
  ctx.setTransform(z * dpr, 0, 0, z * dpr, (W / 2 - cam.x * z) * dpr, (H / 2 - cam.y * z) * dpr);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255,170,70,' + (dk * 0.16) + ')';
  for (const l of lamps) if (l.x > v.l && l.x < v.r && l.y > v.t && l.y < v.b) { ctx.beginPath(); ctx.arc(l.x, l.y, 26, 0, TAU); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
}
