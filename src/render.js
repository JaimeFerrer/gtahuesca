// Pintado del suelo (texturas del terreno 3D y minimapa) y luz del día
const AREA_COL = { urban: '#c1b8a2', park: '#6f9f47', grass: '#86b157', forest: '#557f3a', farmland: '#c8b363', orchard: '#9fae56', scrub: '#b1a871', water: '#3d7f9e', pitch: '#4c9443', ground: '#aea898', parking: '#7c7d81', plaza: '#c6b38f', cemetery: '#9bb286', pool: '#4fb0d6', track: '#b5574a' };
const ROAD_COL = { service: '#4d4f55', track: '#b0926a', pedestrian: '#c9b994', footway: '#ddd2bc', cycleway: '#cf9e90', path: '#d2c6a8', steps: '#c9c0ac' };
const DRAW_ORDER = { service: 0, living_street: 1, residential: 2, unclassified: 2, link: 3, tertiary: 4, secondary: 5, primary: 6, trunk: 7, motorway: 8 };

// Dibuja el terreno de la vista v (en píxeles del mundo). Los edificios se pintan oscuros
// y con un borde difuso: es la sombra de contacto al pie de las fachadas 3D.
function paintGround(ctx, v, fine) {
  frameStamp++;
  ctx.fillStyle = '#c4b87f'; ctx.fillRect(v.l, v.t, v.r - v.l, v.b - v.t);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const a of query(IX.areas, v)) { ctx.fillStyle = AREA_COL[a.type]; ctx.fill(a.path); }
  for (const w of query(IX.water, v)) {
    if (w.w > 2 * PXM) { ctx.strokeStyle = '#7d8a6a'; ctx.lineWidth = w.w + 3 * PXM; ctx.stroke(w.path); }
    ctx.strokeStyle = w.w > 2 * PXM ? '#3b7896' : '#55889c'; ctx.lineWidth = w.w; ctx.stroke(w.path);
  }
  const rs = query(IX.roads, v);
  // Aceras con bordillo
  for (const r of rs) if (r.sidewalk) { ctx.strokeStyle = '#9d978c'; ctx.lineWidth = r.w + 5.4 * PXM; ctx.stroke(r.path); }
  for (const r of rs) if (r.sidewalk) { ctx.strokeStyle = '#b3ada1'; ctx.lineWidth = r.w + 5 * PXM; ctx.stroke(r.path); }
  for (const r of rs) if (ROAD_COL[r.cls] && r.cls !== 'service') { ctx.strokeStyle = ROAD_COL[r.cls]; ctx.lineWidth = r.w; ctx.stroke(r.path); }
  const drv = rs.filter((r) => DRAW_ORDER[r.cls] !== undefined).sort((a, b) => DRAW_ORDER[a.cls] - DRAW_ORDER[b.cls]);
  for (const r of drv) if (r.bridge) { ctx.strokeStyle = '#8b8f96'; ctx.lineWidth = r.w + 1.6 * PXM; ctx.lineCap = 'butt'; ctx.stroke(r.path); ctx.lineCap = 'round'; }
  for (const r of drv) { ctx.strokeStyle = r.cls === 'service' ? ROAD_COL.service : '#3d3f44'; ctx.lineWidth = r.w; ctx.stroke(r.path); }
  if (fine) {
    // Asfalto con parches
    ctx.globalAlpha = 0.18; ctx.strokeStyle = '#55585e'; ctx.setLineDash([9 * PXM, 14 * PXM, 3 * PXM, 7 * PXM]);
    for (const r of drv) if (r.w > 4 * PXM) { ctx.lineWidth = r.w * 0.45; ctx.stroke(r.path); }
    ctx.globalAlpha = 1;
  }
  ctx.lineCap = 'butt';
  ctx.setLineDash([3 * PXM, 3.5 * PXM]); ctx.strokeStyle = 'rgba(238,233,216,.9)'; ctx.lineWidth = 0.16 * PXM;
  for (const r of drv) if (!r.oneway && r.w >= 6.4 * PXM && r.cls !== 'service' && r.cls !== 'living_street') ctx.stroke(r.path);
  ctx.setLineDash([]);
  // Líneas de borde en las calles anchas
  if (fine) {
    ctx.strokeStyle = 'rgba(230,226,212,.55)'; ctx.lineWidth = 0.12 * PXM;
    for (const r of drv) if (r.w >= 7 * PXM && DRAW_ORDER[r.cls] >= 3) {
      const p = r.pts, off = r.w / 2 - 0.5 * PXM;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i < p.length; i += 2) {
          const i0 = Math.max(0, i - 2), i1 = Math.min(p.length - 2, i + 2);
          let dx = p[i1] - p[i0], dy = p[i1 + 1] - p[i0 + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          const x = p[i] - dy * off * s, y = p[i + 1] + dx * off * s;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
  }
  ctx.lineCap = 'round';
  for (const r of query(IX.rails, v)) {
    ctx.strokeStyle = '#7d7262'; ctx.lineWidth = 3 * PXM; ctx.stroke(r.path);
    ctx.strokeStyle = '#4a433b'; ctx.lineWidth = 0.25 * PXM; ctx.stroke(r.path);
  }
  // vallas y muros (en el minimapa y como base de las vallas 3D)
  const FCOL = ['#5d6a5a', '#8f8678', '#9c8a6a', '#3f6b2f', '#55705a'];
  for (const f of query(IX.fences, v)) { ctx.strokeStyle = FCOL[f.type]; ctx.lineWidth = (f.type === 2 ? 1.8 : f.type === 3 ? 1.2 : 0.5) * PXM; ctx.stroke(f.path); }
  const bs = query(IX.blds, v);
  ctx.fillStyle = 'rgba(20,16,12,.32)'; ctx.strokeStyle = 'rgba(20,16,12,.2)'; ctx.lineWidth = 2.4 * PXM;
  for (const b of bs) { ctx.stroke(b.path); ctx.fill(b.path); }
}

// 0 de día, 0.66 de noche cerrada
function darkness(h) {
  if (h >= 7.5 && h < 19.5) return 0;
  if (h >= 19.5 && h < 21.5) return (h - 19.5) / 2 * 0.66;
  if (h >= 5.5 && h < 7.5) return (1 - (h - 5.5) / 2) * 0.66;
  return 0.66;
}
