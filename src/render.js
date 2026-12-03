// Dibujo del mundo
const COL = {
  road: '#45474d', bridge: '#5b5e66', walk: '#bdb7ab', walkSeam: '#aaa498', water: '#3d8db0', park: '#6fa44a', park2: '#679c43',
  plaza: '#dcc9a3', plaza2: '#d2bd94', grass: '#8fb25a', field: ['#d1b65e', '#93b04f', '#a9845a', '#bfc66c', '#c7a24f'],
};

const AREA_COL = { urban: '#d4cbb5', park: '#78a94e', grass: '#8fb95c', forest: '#5f9443', farmland: '#cdb866', orchard: '#a8b45b', scrub: '#bab276', water: '#3d8db0', pitch: '#4f9a45', ground: '#c6c0b3', parking: '#8f9094', plaza: '#dccaa4', cemetery: '#a2b98c', pool: '#55b6dc', track: '#b5574a' };
const ROAD_COL = { service: '#55575d', track: '#b8996c', pedestrian: '#dfcfa8', footway: '#e4dac4', cycleway: '#d8a596', path: '#d9cdae', steps: '#cfc6b2' };
const DRAW_ORDER = { service: 0, living_street: 1, residential: 2, unclassified: 2, link: 3, tertiary: 4, secondary: 5, primary: 6, trunk: 7, motorway: 8 };

function drawGround(ctx, v) {
  frameStamp++;
  ctx.fillStyle = '#c9bd84'; ctx.fillRect(v.l, v.t, v.r - v.l, v.b - v.t);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const a of query(IX.areas, v)) { ctx.fillStyle = AREA_COL[a.type]; ctx.fill(a.path); }
  for (const w of query(IX.water, v)) { ctx.strokeStyle = w.w > 2 * PXM ? '#3d8db0' : '#5f9fb8'; ctx.lineWidth = w.w; ctx.stroke(w.path); }
  const rs = query(IX.roads, v);
  ctx.strokeStyle = '#bdb7ab';
  for (const r of rs) if (r.sidewalk) { ctx.lineWidth = r.w + 5 * PXM; ctx.stroke(r.path); }
  for (const r of rs) if (ROAD_COL[r.cls] && r.cls !== 'service') { ctx.strokeStyle = ROAD_COL[r.cls]; ctx.lineWidth = r.w; ctx.stroke(r.path); }
  const drv = rs.filter((r) => DRAW_ORDER[r.cls] !== undefined).sort((a, b) => DRAW_ORDER[a.cls] - DRAW_ORDER[b.cls]);
  for (const r of drv) if (r.bridge) { ctx.strokeStyle = '#8b8f96'; ctx.lineWidth = r.w + 1.6 * PXM; ctx.lineCap = 'butt'; ctx.stroke(r.path); ctx.lineCap = 'round'; }
  for (const r of drv) { ctx.strokeStyle = r.cls === 'service' ? ROAD_COL.service : '#46484e'; ctx.lineWidth = r.w; ctx.stroke(r.path); }
  ctx.setLineDash([3 * PXM, 3.5 * PXM]); ctx.strokeStyle = 'rgba(238,233,216,.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'butt';
  for (const r of drv) if (!r.oneway && r.w >= 6.4 * PXM && r.cls !== 'service' && r.cls !== 'living_street') ctx.stroke(r.path);
  ctx.setLineDash([]); ctx.lineCap = 'round';
  for (const r of query(IX.rails, v)) {
    ctx.strokeStyle = '#8a7d6c'; ctx.lineWidth = 3 * PXM; ctx.stroke(r.path);
    ctx.strokeStyle = '#5a5045'; ctx.lineWidth = 1.6; ctx.stroke(r.path);
  }
  const bs = query(IX.blds, v);
  ctx.save(); ctx.translate(9, 11); ctx.fillStyle = 'rgba(25,20,30,.26)';
  for (const b of bs) ctx.fill(b.path);
  ctx.restore();
  ctx.lineWidth = 2;
  for (const b of bs) { ctx.fillStyle = b.col; ctx.fill(b.path); ctx.strokeStyle = b.edge; ctx.stroke(b.path); }
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.12)';
  for (const b of bs) if (b.kind === 'church' || b.kind === 'bull') ctx.stroke(b.path);
  drawZones(ctx);
}

function drawZones(ctx) {
  for (const z of ZONES) {
    ctx.save();
    ctx.fillStyle = z.fill; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = z.stroke; ctx.lineWidth = 6; ctx.setLineDash([18, 12]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(z.short, z.x, z.y);
    ctx.restore();
  }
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

const LABEL_KINDS = { church: 3, hospital: 3, police: 3, station: 3, sport: 3, bull: 3, site: 3, park: 2, plaza: 2, public: 1, school: 1, poi: 1 };
function drawLabels(ctx, v, z) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = clamp(13 / z, 13, 26);
  ctx.font = '600 ' + fs + 'px Archivo, sans-serif';
  const vis = POIS.filter((p) => LABEL_KINDS[p.kind] && p.x > v.l && p.x < v.r && p.y > v.t && p.y < v.b).sort((a, b) => LABEL_KINDS[b.kind] - LABEL_KINDS[a.kind]);
  const placed = [];
  for (const p of vis) {
    if (placed.length > 9) break;
    const w = ctx.measureText(p.name).width + 14, h = fs * 1.5;
    if (placed.some((q) => Math.abs(q.x - p.x) < (q.w + w) / 2 && Math.abs(q.y - p.y) < h)) continue;
    placed.push({ x: p.x, y: p.y, w });
    ctx.fillStyle = 'rgba(20,18,14,.72)'; rrect(ctx, p.x - w / 2, p.y - h / 2, w, h, 5); ctx.fill();
    ctx.fillStyle = '#fbf3df'; ctx.fillText(p.name, p.x, p.y + 1);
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
  const cat = PLACES.catedral; glow(cat.x, cat.y, 320, 0.7);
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
