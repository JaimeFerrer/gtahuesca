// Partido de fútbol en El Alcoraz: 11 contra 11 en un campo de 105 × 68 m.
// Se entra a pie por la puerta del estadio (F). Unidades en metros; x a lo largo del campo, y a lo ancho.
const PCH = { L: 52.5, W: 34, goalW: 3.66, goalH: 2.44 };
const MATCH_SECS = 240; // 4 minutos reales = 90'
const KITS = [
  { name: 'Azulgranas', shirt: '#8b1e2f', pants: '#1d3f8a', gk: '#1f9a4a' },
  { name: 'Visitantes', shirt: '#f1f1ec', pants: '#1d1f24', gk: '#f2c200' },
];
// 4-4-2 en coordenadas de ataque: u de la propia portería (-1) a la rival (+1), v a lo ancho
const FORMATION = [[-0.96, 0, 'GK'], [-0.62, -0.62], [-0.66, -0.21], [-0.66, 0.21], [-0.62, 0.62], [-0.18, -0.62], [-0.22, -0.2], [-0.22, 0.2], [-0.18, 0.62], [0.32, -0.22], [0.36, 0.22]];
let match = null, mScene = null, mCam = null, mBall = null, mRing = null, mSun = null, mHemi = null, mFlood = [];

const sideOf = (t) => (t === 0 ? 1 : -1); // el equipo 0 ataca hacia +x

function matchZone() { return ZONES.find((z) => z.kind === 'futbol'); }
function setupFutbol() {
  const p = PLACES.alcoraz;
  ZONES.push({ x: p.x, y: p.y, r: 4 * PXM, name: 'El Alcoraz: partido', short: 'FÚTBOL', fill: '#2f7a3a', stroke: '#ffffff', kind: 'futbol' });
}

// ---------------- Escena del estadio ----------------
function buildStadium() {
  mScene = new THREE.Scene();
  mCam = new THREE.PerspectiveCamera(38, 1, 0.5, 900);
  mHemi = new THREE.HemisphereLight('#cfe3ff', '#4a6b3a', 0.75); mScene.add(mHemi);
  mSun = new THREE.DirectionalLight('#fff3dc', 2.2); mSun.position.set(-40, 80, 50); mSun.castShadow = true;
  Object.assign(mSun.shadow.camera, { left: -65, right: 65, top: 45, bottom: -45, near: 10, far: 220 });
  mSun.shadow.mapSize.set(LOWQ ? 1024 : 2048, LOWQ ? 1024 : 2048); mSun.shadow.bias = -0.0005;
  mScene.add(mSun, mSun.target);
  // césped a franjas con las líneas
  const grass = canvasTex(2048, 1400, (g) => {
    const sx = 2048 / 115, sy = 1400 / 78, X = (x) => (x + 57.5) * sx, Y = (y) => (y + 39) * sy;
    for (let i = 0; i < 23; i++) { g.fillStyle = i % 2 ? '#3f8a3a' : '#469641'; g.fillRect(i * 2048 / 23, 0, 2048 / 23 + 1, 1400); }
    for (let k = 0; k < 9000; k++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,40,0,.06)' : 'rgba(255,255,200,.04)'; g.fillRect(Math.random() * 2048, Math.random() * 1400, 3, 3); }
    g.strokeStyle = '#f4f6ef'; g.lineWidth = 0.12 * sx;
    const L = PCH.L, W = PCH.W;
    g.strokeRect(X(-L), Y(-W), 2 * L * sx, 2 * W * sy);
    g.beginPath(); g.moveTo(X(0), Y(-W)); g.lineTo(X(0), Y(W)); g.stroke();
    g.beginPath(); g.ellipse(X(0), Y(0), 9.15 * sx, 9.15 * sy, 0, 0, TAU); g.stroke();
    for (const s of [-1, 1]) {
      const gx = X(s * L);
      g.strokeRect(Math.min(gx, X(s * (L - 16.5))), Y(-20.16), 16.5 * sx, 40.32 * sy);
      g.strokeRect(Math.min(gx, X(s * (L - 5.5))), Y(-9.16), 5.5 * sx, 18.32 * sy);
      g.beginPath(); g.ellipse(X(s * (L - 11)), Y(0), 9.15 * sx, 9.15 * sy, 0, s > 0 ? Math.PI * 0.705 : -Math.PI * 0.295, s > 0 ? Math.PI * 1.295 : Math.PI * 0.295); g.stroke();
      g.fillStyle = '#f4f6ef'; g.beginPath(); g.arc(X(s * (L - 11)), Y(0), 0.25 * sx, 0, TAU); g.fill();
    }
    g.beginPath(); g.arc(X(0), Y(0), 0.25 * sx, 0, TAU); g.fill();
  }, true);
  grass.anisotropy = maxAniso;
  const pg = new THREE.PlaneGeometry(115, 78); pg.rotateX(-Math.PI / 2);
  const pitch = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 })); pitch.receiveShadow = true; mScene.add(pitch);
  const outer = new THREE.PlaneGeometry(400, 400); outer.rotateX(-Math.PI / 2); outer.translate(0, -0.05, 0);
  mScene.add(new THREE.Mesh(outer, new THREE.MeshStandardMaterial({ color: '#5d6157', roughness: 1 })));
  // porterías con red
  const white = new THREE.MeshStandardMaterial({ color: '#f6f6f2', roughness: 0.4 });
  const netMat = new THREE.MeshBasicMaterial({ color: '#e8e8e8', wireframe: true, transparent: true, opacity: 0.55 });
  for (const s of [-1, 1]) {
    const x = s * PCH.L;
    for (const y of [-PCH.goalW, PCH.goalW]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, PCH.goalH, 10), white); post.position.set(x, PCH.goalH / 2, y); post.castShadow = true; mScene.add(post); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, PCH.goalW * 2, 10), white); bar.rotation.x = Math.PI / 2; bar.position.set(x, PCH.goalH, 0); bar.castShadow = true; mScene.add(bar);
    const net = new THREE.Mesh(new THREE.BoxGeometry(2, PCH.goalH, PCH.goalW * 2, 4, 5, 14), netMat); net.position.set(x + s * 1, PCH.goalH / 2, 0); mScene.add(net);
  }
  // gradas con público
  const crowd = canvasTex(1024, 256, (g) => {
    g.fillStyle = '#4a4e57'; g.fillRect(0, 0, 1024, 256);
    const cols = ['#8b1e2f', '#8b1e2f', '#1d3f8a', '#1d3f8a', '#e9e6dc', '#c9a23a', '#2b2b2b', '#6b6f78', '#d9b48f'];
    for (let r = 0; r < 16; r++) for (let i = 0; i < 128; i++) {
      if (Math.random() < 0.12) continue;
      g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect(i * 8 + 1, r * 16 + 6, 6, 9);
      g.fillStyle = ['#f1c9a5', '#e0ac7e', '#c68a5b'][(Math.random() * 3) | 0]; g.fillRect(i * 8 + 2, r * 16 + 2, 4, 4);
    }
  }, true);
  crowd.wrapS = crowd.wrapT = THREE.RepeatWrapping;
  const standMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#8d8f93', roughness: 0.9 });
  const stand = (len, cx, cz, rot, rows, d0) => {
    const depth = rows * 0.85, h = rows * 0.5;
    const g = new THREE.PlaneGeometry(len, Math.hypot(depth, h));
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 16, uv.getY(i) * rows / 16);
    g.rotateX(-Math.PI / 2 + Math.atan2(h, depth)); g.translate(0, h / 2 + 1.2, -(d0 + depth / 2));
    const m = new THREE.Mesh(g, standMat); m.rotation.y = rot; m.position.set(cx, 0, cz); m.receiveShadow = true; mScene.add(m);
    const back = new THREE.BoxGeometry(len, h + 3, 1); back.translate(0, (h + 3) / 2, -(d0 + depth + 0.5));
    const b = new THREE.Mesh(back, concrete); b.rotation.y = rot; b.position.set(cx, 0, cz); mScene.add(b);
    const front = new THREE.BoxGeometry(len, 1.2, 0.4); front.translate(0, 0.6, -d0);
    const f = new THREE.Mesh(front, concrete); f.rotation.y = rot; f.position.set(cx, 0, cz); mScene.add(f);
    return h;
  };
  const hMain = stand(118, 0, 0, Math.PI, 26, PCH.W + 6); // tribuna (detrás de la cámara)
  stand(118, 0, 0, 0, 22, PCH.W + 6);
  stand(76, 0, 0, Math.PI / 2, 18, PCH.L + 6);
  stand(76, 0, 0, -Math.PI / 2, 18, PCH.L + 6);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(122, 0.5, 18), concrete); roof.position.set(0, hMain + 6, -(PCH.W + 6 + 15)); roof.castShadow = true; mScene.add(roof);
  // vallas de publicidad
  const ads = ['TRENZA DE HUESCA', 'PASTEL RUSO', 'VINOS DEL SOMONTANO', 'MALLOS DE RIGLOS', 'RADIO CIERZO FM', 'ONDA SOMONTANO'];
  ads.forEach((t, i) => {
    const tex = canvasTex(512, 48, (g) => { g.fillStyle = ['#8b1e2f', '#1d3f8a', '#f2c200'][i % 3]; g.fillRect(0, 0, 512, 48); g.fillStyle = i % 3 === 2 ? '#1a1206' : '#fff'; g.font = 'bold 30px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 26); }, true);
    const m = new THREE.Mesh(new THREE.BoxGeometry(18, 0.9, 0.12), new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25 }));
    const k = i % 3, far = i < 3;
    m.position.set(-38 + k * 38 + (far ? 0 : 0), 0.45, far ? -(PCH.W + 3) : PCH.W + 3); if (!far) m.rotation.y = Math.PI;
    mScene.add(m);
  });
  // torres de focos
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 38, 8), concrete); pole.position.set(sx * 70, 19, sz * 52); mScene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 1), new THREE.MeshBasicMaterial({ color: '#fffbe8' })); head.position.set(sx * 68, 38, sz * 50); head.lookAt(0, 0, 0); mScene.add(head);
    mFlood.push(head);
  }
  // balón
  const ballTex = canvasTex(256, 128, (g) => { g.fillStyle = '#fafafa'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1a1a1a'; for (let i = 0; i < 12; i++) { g.beginPath(); const x = (i % 6) * 44 + (i > 5 ? 22 : 0), y = i > 5 ? 88 : 36; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); } g.fill(); } }, true);
  mBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.5 })); mBall.castShadow = true; mScene.add(mBall);
  const rg = new THREE.RingGeometry(0.55, 0.75, 28); rg.rotateX(-Math.PI / 2);
  mRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf2e').multiplyScalar(2), transparent: true, opacity: 0.9, depthWrite: false })); mScene.add(mRing);
}

// ---------------- Partido ----------------
function startMatch() {
  if (player.wanted > 0) { toast('Con la Policía detrás no te dejan entrar'); return; }
  if (mission) { toast('Termina antes la misión'); return; }
  if (!mScene) buildStadium();
  match = { t: 0, score: [0, 0], players: [], ball: { x: 0, y: 0, z: 0.11, vx: 0, vy: 0, vz: 0, owner: null, last: 0, rx: 0, rz: 0 }, ctl: null, state: 'kickoff', stT: 1.5, switchCd: 0, kickTeam: 0, ended: false, msg: null };
  for (let t = 0; t < 2; t++) FORMATION.forEach(([u, v, role], i) => {
    const kit = KITS[t], gk = role === 'GK';
    const p = { team: t, n: i, gk, u, v, x: 0, y: 0, vx: 0, vy: 0, a: t === 0 ? 0 : Math.PI, anim: R() * 5, kickCd: 0, tackleCd: 0, holdT: 0,
      col: gk ? kit.gk : kit.shirt, pants: kit.pants, skin: pick(SKIN), hair: pick(HAIR), state: 'walk', style: { hair: R() < 0.2 ? 5 : 0, skirt: false, jacket: false, bag: -1, cap: false, glasses: false, beard: R() < 0.3, hgt: 0.96 + R() * 0.08, wide: 1 } };
    p.obj = makePedObj(p, false); mScene.add(p.obj.root);
    match.players.push(p);
  });
  kickoff(0);
  game.state = 'match';
  document.getElementById('leave').hidden = false;
  if (locked()) document.exitPointerLock();
  banner('El Alcoraz', 'Azulgranas contra Visitantes · 90 minutos en 4');
  Sfx.pickup();
}
function kickoff(team) {
  const B = match.ball;
  Object.assign(B, { x: 0, y: 0, z: 0.11, vx: 0, vy: 0, vz: 0, owner: null });
  for (const p of match.players) {
    const s = sideOf(p.team);
    p.x = s * Math.min(p.u * PCH.L * 0.92, -1.5); p.y = p.v * PCH.W * 0.8; p.vx = p.vy = 0; p.a = p.team === 0 ? 0 : Math.PI;
  }
  // el delantero que saca, en el centro
  const taker = match.players.find((p) => p.team === team && p.n === 9);
  taker.x = -sideOf(team) * 0.5; taker.y = 0; B.owner = taker; B.last = team;
  if (team === 0) match.ctl = taker;
  else if (!match.ctl) match.ctl = match.players.find((p) => p.team === 0 && p.n === 9);
  match.state = 'kickoff'; match.stT = 1.2;
}
function endMatch(abandon) {
  if (!match) return;
  const [a, b] = match.score;
  if (!abandon) {
    const prize = a * 50 + (a > b ? 300 : a === b ? 100 : 0);
    player.money += prize;
    banner(a > b ? '¡Victoria!' : a === b ? 'Empate' : 'Derrota', 'Azulgranas ' + a + ' – ' + b + ' Visitantes' + (prize ? ' · +' + fmtMoney(prize) : ''));
    if (a > b) Sfx.pickup();
  }
  for (const p of match.players) mScene.remove(p.obj.root);
  match = null; game.state = 'play';
  document.getElementById('leave').hidden = true;
  if (game.paused) togglePause();
  const z = matchZone(); player.x = z.x - 3 * PXM; player.y = z.y; player.onFoot = true; player.car = null;
  cam3.yaw = player.a = Math.PI; game.inFutbol = true;
}

function kick(p, tx, ty, speed, vz) {
  const B = match.ball, d = Math.hypot(tx - B.x, ty - B.y) || 1;
  B.owner = null; B.vx = (tx - B.x) / d * speed; B.vy = (ty - B.y) / d * speed; B.vz = vz; B.z = Math.max(B.z, 0.12);
  B.last = p.team; p.kickCd = 0.35; B.gkTried = null;
  Sfx.noise(0.06, 260 + speed * 10, 'lowpass', 0.35);
}
function passTo(p, dirx, diry) {
  let best = null, bs = -1e9;
  for (const q of match.players) {
    if (q === p || q.team !== p.team) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d < 3 || d > 45) continue;
    const c = (dx * dirx + dy * diry) / d;
    if (c < 0.35) continue;
    // que no haya un rival en la línea de pase
    let block = 0;
    for (const o of match.players) if (o.team !== p.team) { const t = clamp(((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d), 0, 1); if (Math.hypot(p.x + dx * t - o.x, p.y + dy * t - o.y) < 1.6) block++; }
    const sc = c * 3 - d / 30 - block * 1.5 + sideOf(p.team) * dx / 60;
    if (sc > bs) { bs = sc; best = q; }
  }
  if (!best) { kick(p, p.x + dirx * 16, p.y + diry * 16, 15, 0.5); return null; }
  const d = Math.hypot(best.x - p.x, best.y - p.y), lead = d / 18;
  kick(p, best.x + best.vx * lead, best.y + best.vy * lead, clamp(d * 0.9 + 8, 11, 24), d > 28 ? 5.5 : 0.4);
  return best;
}
function shoot(p, aimY, power) {
  const s = sideOf(p.team), d = Math.hypot(s * PCH.L - p.x, aimY - p.y);
  kick(p, s * (PCH.L + 1), aimY, power, clamp(1 + d * 0.11 + rr(-0.8, 1.6), 0.6, 6.5));
}

function matchKey(code) {
  if (!match || game.paused) return;
  if (code === 'KeyE' || code === 'KeyJ') humanPass();
  if (code === 'KeyQ' || code === 'Tab') switchCtl();
  if (code === 'KeyR' || code === 'KeyL') humanThrough();
  if (code === 'KeyC' || code === 'KeyK') humanCross();
}
function humanPass() {
  const p = match.ctl;
  if (match.ball.owner !== p || match.state !== 'play') return;
  const [ix, iy] = matchInput(), l = Math.hypot(ix, iy);
  passTo(p, l > 0.2 ? ix / l : Math.cos(p.a), l > 0.2 ? iy / l : Math.sin(p.a));
}
// pase al hueco: al espacio por delante del compañero mejor colocado
function humanThrough() {
  const p = match.ctl, B = match.ball, s = sideOf(p.team);
  if (B.owner !== p || match.state !== 'play') return;
  let best = null, bs = -1e9;
  for (const q of match.players) if (q.team === p.team && q !== p && !q.gk) {
    const ahead = (q.x - p.x) * s, d = Math.hypot(q.x - p.x, q.y - p.y);
    if (ahead < 2 || d > 40) continue;
    const sc = ahead - Math.abs(q.y - p.y) * 0.4 - d * 0.1;
    if (sc > bs) { bs = sc; best = q; }
  }
  if (!best) { passTo(p, s, 0); return; }
  const tx = clamp(best.x + s * 9, -PCH.L + 2, PCH.L - 2), ty = best.y + best.vy * 0.8, d = Math.hypot(tx - p.x, ty - p.y);
  kick(p, tx, ty, clamp(d * 0.85 + 7, 12, 24), 0.4);
  toast('Pase al hueco');
}
// centro al área rival, por alto
function humanCross() {
  const p = match.ctl, B = match.ball, s = sideOf(p.team);
  if (B.owner !== p || match.state !== 'play') return;
  const tx = s * (PCH.L - rr(7, 12)), ty = rr(-6, 6) - Math.sign(p.y) * 1.5, d = Math.hypot(tx - p.x, ty - p.y);
  kick(p, tx, ty, clamp(d * 0.75 + 6, 12, 26), clamp(d * 0.28, 5, 10));
  toast('Centro');
}
function humanShoot(power) {
  const p = match.ctl, B = match.ball;
  if (match.state !== 'play') return;
  if (B.owner === p) { const [, iy] = matchInput(); shoot(p, clamp(iy * 3.2 + rr(-0.9, 0.9) + (Math.abs(iy) < 0.2 ? rr(-2, 2) : 0), -3.5, 3.5), power || 27); return; }
  // sin balón: entrada al rival que lo lleva
  if (p.tackleCd > 0) return;
  p.tackleCd = 0.8;
  if (B.owner && B.owner.team !== p.team && Math.hypot(B.owner.x - p.x, B.owner.y - p.y) < 1.8) {
    if (R() < 0.6) { B.owner.tackleCd = 1; B.owner = p; B.last = p.team; Sfx.thump(); }
  }
}
function switchCtl() {
  let best = null, bd = 1e9;
  for (const q of match.players) if (q.team === 0 && !q.gk && q !== match.ctl) { const d = Math.hypot(q.x - match.ball.x, q.y - match.ball.y); if (d < bd) { bd = d; best = q; } }
  if (best) { match.ctl = best; match.switchCd = 0.6; }
}
function matchInput() {
  let ix = (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0);
  let iy = (K('KeyS', 'ArrowDown') ? 1 : 0) - (K('KeyW', 'ArrowUp') ? 1 : 0);
  if (touch.active && (touch.jx || touch.jy)) { ix = touch.jx; iy = touch.jy; }
  if (Pad.active && (Pad.lx || Pad.ly)) { ix = Pad.lx; iy = Pad.ly; }
  const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  return [ix, iy];
}
function padMatch() {
  if (!Pad.active) return;
  if (padHit(9)) togglePause();
  if (game.paused) { if (padHit(0)) togglePause(); return; }
  if (padHit(0)) humanPass();
  if (padHit(3)) humanThrough();
  if (padHit(2)) humanCross();
  if (padHit(4)) switchCtl();
}

function moveTo(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  const sp = d < 0.4 ? 0 : Math.min(speed, d * 2.5);
  const wx = d ? dx / d * sp : 0, wy = d ? dy / d * sp : 0;
  const k = 1 - Math.exp(-6 * dt);
  p.vx += (wx - p.vx) * k; p.vy += (wy - p.vy) * k;
}

function updateMatch(dt) {
  const M = match, B = M.ball;
  game.time += dt; M.t += M.state === 'play' ? dt : 0;
  for (const m of game.msgs) m.life -= dt;
  game.msgs = game.msgs.filter((m) => m.life > 0);
  if (game.banner) { game.banner.life -= dt; if (game.banner.life <= 0) game.banner = null; }
  M.switchCd -= dt;
  if (M.state !== 'play') {
    M.stT -= dt;
    if (M.stT <= 0) {
      if (M.state === 'kickoff' || M.state === 'restart') M.state = 'play';
      else if (M.state === 'goal') kickoff(M.kickTeam);
      else if (M.state === 'final') { endMatch(false); return; }
    }
  }
  if (M.state === 'play' && M.t >= MATCH_SECS) { M.state = 'final'; M.stT = 3; banner('Final del partido', 'Azulgranas ' + M.score[0] + ' – ' + M.score[1] + ' Visitantes'); Sfx.noise(0.6, 2600, 'bandpass', 0.3); }
  const frozen = M.state === 'kickoff' || M.state === 'restart';
  const [ix, iy] = matchInput();
  const sprint = K('ShiftLeft', 'ShiftRight') || touch.sprint || (Pad.active && (Pad.b[5] || Pad.r2 > 0.5));
  // tiro: mantener para cargar y soltar; sin balón, al pulsar se hace una entrada
  const shotKey = mouse.down || K('Space') || touch.act || (Pad.active && Pad.b[1]);
  if (shotKey && !M.shotHeld) { M.shotHeld = true; M.charge = 0; if (B.owner !== M.ctl) humanShoot(); }
  if (shotKey && B.owner === M.ctl) { M.charge = Math.min(1, (M.charge || 0) + dt * 1.4); if (M.charge >= 1) { humanShoot(18 + M.charge * 13); M.charge = 0; M.shotHeld = 'done'; } }
  if (!shotKey) { if (M.shotHeld === true && B.owner === M.ctl && M.charge > 0) humanShoot(18 + M.charge * 13); M.shotHeld = false; M.charge = 0; }
  // presionar (E o ✕ sin balón) y que presione un compañero (Z o R2)
  M.pressing = (K('KeyE') || (Pad.active && Pad.b[0])) && !(B.owner && B.owner.team === 0);
  M.mate = K('KeyZ') || (Pad.active && Pad.r2 > 0.5);
  // cambio automático al compañero que recibe el balón
  if (B.owner && B.owner.team === 0 && B.owner !== M.ctl && !M.auto) M.ctl = B.owner;
  // ¿quién persigue el balón en cada equipo?
  const chaser = [null, null];
  for (const t of [0, 1]) {
    let bd = 1e9;
    for (const q of M.players) if (q.team === t && !q.gk && !(t === 0 && q === M.ctl && !M.auto)) {
      const d = Math.hypot(q.x - B.x, q.y - B.y); if (d < bd) { bd = d; chaser[t] = q; }
    }
    if (t === 0 && M.ctl && !M.auto && !M.mate && Math.hypot(M.ctl.x - B.x, M.ctl.y - B.y) < bd + 6) chaser[0] = null;
  }
  const ownerTeam = B.owner ? B.owner.team : -1;
  for (const p of M.players) {
    p.kickCd -= dt; p.tackleCd -= dt;
    const s = sideOf(p.team);
    if (p === M.ctl && !M.auto) {
      const sp = sprint ? 8.6 : 6.4, k = 1 - Math.exp(-9 * dt);
      let jx = ix, jy = iy;
      if (M.pressing && Math.hypot(ix, iy) < 0.2) { const dx = B.x - p.x, dy = B.y - p.y, d = Math.hypot(dx, dy) || 1; jx = dx / d; jy = dy / d; }
      p.vx += (jx * sp - p.vx) * k; p.vy += (jy * sp - p.vy) * k;
      if (frozen && B.owner === p) { p.vx = p.vy = 0; }
    } else if (frozen) { p.vx *= 0.8; p.vy *= 0.8; }
    else if (p.gk) {
      // portero: en la línea, siguiendo el balón; sale si el balón suelto se acerca
      const gx = -s * (PCH.L - 1.2), close = Math.hypot(B.x - gx, B.y) < 15 && !B.owner;
      if (B.owner === p) { p.vx = p.vy = 0; p.holdT += dt; if (p.holdT > 1.2) { p.holdT = 0; passTo(p, s, rr(-0.5, 0.5)); } }
      else if (close) moveTo(p, B.x, B.y, 6.5, dt);
      else {
        // si viene un tiro, al punto por donde cruzará la línea
        let ty = clamp(B.y * 0.3, -2.8, 2.8);
        if (!B.owner && B.vx * -s > 6) { const tt = (gx - B.x) / B.vx; if (tt > 0 && tt < 2) ty = clamp(B.y + B.vy * tt, -3.6, 3.6); }
        moveTo(p, gx, ty, B.vx * -s > 6 ? 7.5 : 5, dt);
      }
    } else if (B.owner === p) {
      // con balón: tirar, pasar o conducir
      const gx = s * PCH.L, dg = Math.hypot(gx - p.x, p.y);
      let pressed = false;
      for (const o of M.players) if (o.team !== p.team && Math.hypot(o.x - p.x, o.y - p.y) < 3.2) pressed = true;
      if (dg < 21 && p.kickCd < -0.3 && (Math.abs(p.y) < 16 || R() < dt * 2)) shoot(p, rr(-3.4, 3.4) + rr(-1.5, 1.5) * dg / 10, 22 + rr(0, 5));
      else if ((pressed && R() < dt * 2.2) || R() < dt * 0.35) passTo(p, s, rr(-0.6, 0.6));
      else moveTo(p, gx, p.y * 0.85, p.team === 1 ? 6.1 : 6.3, dt);
    } else if (p === chaser[p.team] || (!B.owner && Math.hypot(p.x - B.x, p.y - B.y) < 4)) {
      // al balón, anticipando su movimiento
      const lead = Math.min(Math.hypot(p.x - B.x, p.y - B.y) / 9, 1);
      moveTo(p, B.x + B.vx * lead, B.y + B.vy * lead, p.team === 1 ? 7.1 : M.mate ? 8.2 : 7.3, dt);
    } else {
      // en su sitio de la formación, desplazado con el balón
      const bu = s * B.x / PCH.L, att = ownerTeam === p.team;
      const u = clamp(p.u * 0.55 + bu * 0.5 + (att ? 0.14 : -0.06), -0.9, 0.88), v = p.v * 0.85 + B.y / PCH.W * 0.25;
      moveTo(p, s * u * PCH.L, v * PCH.W, 5.8, dt);
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = clamp(p.x, -PCH.L - 3, PCH.L + 3); p.y = clamp(p.y, -PCH.W - 2.5, PCH.W + 2.5);
    const v = Math.hypot(p.vx, p.vy);
    if (v > 0.4) p.a = Math.atan2(p.vy, p.vx); else if (B.owner !== p) p.a += angDiff(p.a, Math.atan2(B.y - p.y, B.x - p.x)) * Math.min(1, dt * 4);
    p.anim += dt * (v / 3.4);
    // entradas de la IA al que lleva el balón
    if (B.owner && B.owner.team !== p.team && (p !== M.ctl || M.auto) && p.tackleCd <= 0 && M.state === 'play' && Math.hypot(B.owner.x - p.x, B.owner.y - p.y) < 1.1) {
      p.tackleCd = 0.9;
      if (R() < (B.owner === M.ctl ? 0.32 : p.team === 0 && M.mate ? 0.6 : 0.45)) { B.owner.tackleCd = 1; B.owner = p; B.last = p.team; Sfx.thump(); }
    }
  }
  // separación entre jugadores
  for (let i = 0; i < M.players.length; i++) for (let j = i + 1; j < M.players.length; j++) {
    const a = M.players[i], b = M.players[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 0.7) { const k = (0.7 - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
  }
  updateBall(dt);
}

function updateBall(dt) {
  const M = match, B = M.ball;
  if (B.owner) {
    const p = B.owner, f = 0.55 + Math.hypot(p.vx, p.vy) * 0.04;
    B.x = p.x + Math.cos(p.a) * f; B.y = p.y + Math.sin(p.a) * f; B.z = 0.11; B.vx = p.vx; B.vy = p.vy; B.vz = 0;
  } else {
    B.vz -= 9.8 * dt; B.z += B.vz * dt;
    if (B.z < 0.11) { B.z = 0.11; B.vz = Math.abs(B.vz) > 1.2 ? -B.vz * 0.5 : 0; }
    const fr = B.z > 0.2 ? 0.12 : 0.85;
    B.vx *= Math.exp(-fr * dt); B.vy *= Math.exp(-fr * dt);
    B.x += B.vx * dt; B.y += B.vy * dt;
    // control: el jugador más cercano se hace con el balón
    if (M.state === 'play' || M.state === 'kickoff' || M.state === 'restart') for (const p of M.players) {
      if (p.kickCd > 0 || B.z > (p.gk ? 2.6 : 1.4)) continue;
      const d = Math.hypot(p.x - B.x, p.y - B.y), sp = Math.hypot(B.vx, B.vy);
      const reach = p.gk ? 1.5 : 0.75;
      if (d > reach) continue;
      if (p.gk && sp > 12 && p.team !== B.last) {
        if (B.gkTried === p) continue;
        B.gkTried = p;
        if (R() > clamp(1.6 - sp / 28, 0.45, 0.9) * (p.team === 0 ? 1 : 0.9)) continue; // se le escapa
        toast('¡Parada del portero!');
      } else if (!p.gk && sp > 18 && R() < 0.5) { B.vx *= 0.5; B.vy *= 0.5; continue; } // la toca pero no la controla
      B.owner = p; B.last = p.team; p.holdT = 0;
      break;
    }
  }
  B.rx += B.vx * dt / 0.11; B.rz += B.vy * dt / 0.11;
  if (M.state !== 'play') return;
  // gol o fuera
  if (Math.abs(B.x) > PCH.L) {
    const s = Math.sign(B.x), scorer = s > 0 ? 0 : 1;
    if (Math.abs(B.y) < PCH.goalW && B.z < PCH.goalH) {
      M.score[scorer]++; M.state = 'goal'; M.stT = 3; M.kickTeam = 1 - scorer; B.owner = null; B.vx *= 0.2; B.vy *= 0.2;
      banner(scorer === 0 ? '¡GOOOL!' : 'Gol visitante', 'Azulgranas ' + M.score[0] + ' – ' + M.score[1] + ' Visitantes');
      Sfx.noise(1.4, 900, 'bandpass', 0.5); if (scorer === 0) Sfx.pickup();
      return;
    }
    const def = s > 0 ? 1 : 0;
    if (B.last === def) restartAt(1 - def, s * (PCH.L - 0.5), Math.sign(B.y) * (PCH.W - 0.5), 'Córner');
    else restartAt(def, s * (PCH.L - 5.5), 0, 'Saque de puerta', true);
  } else if (Math.abs(B.y) > PCH.W) restartAt(1 - B.last, clamp(B.x, -PCH.L + 1, PCH.L - 1), Math.sign(B.y) * (PCH.W - 0.3), 'Saque de banda');
}
function restartAt(team, x, y, what, gk) {
  const M = match, B = M.ball;
  let taker = null, bd = 1e9;
  for (const q of M.players) if (q.team === team && (gk ? q.gk : !q.gk)) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; taker = q; } }
  Object.assign(B, { x, y, z: 0.11, vx: 0, vy: 0, vz: 0, owner: taker, last: team });
  taker.x = x - Math.sign(x) * 0.5 * (gk ? -1 : 1) * 0; taker.y = y - Math.sign(y) * 0.6; taker.vx = taker.vy = 0;
  taker.a = Math.atan2(-y * 0.5, sideOf(team) * 10);
  for (const q of M.players) if (q.team !== team && Math.hypot(q.x - x, q.y - y) < 6) { const a = Math.atan2(q.y - y, q.x - x); q.x = x + Math.cos(a) * 6; q.y = y + Math.sin(a) * 6; }
  if (team === 0 && !gk) M.ctl = taker;
  M.state = 'restart'; M.stT = 1;
  toast(what);
}

// ---------------- Dibujo ----------------
function renderMatch(dt) {
  const M = match, B = M.ball;
  // luz según la hora: de noche, focos
  const night = env3.night;
  mScene.background = CL.set(night > 0.5 ? '#141a2c' : '#9cc4e6').clone();
  mHemi.intensity = 0.6 + night * 0.4; mSun.intensity = 1.7 * (1 - night * 0.5);
  for (const f of mFlood) f.material.color.set(night > 0.3 ? '#ffffff' : '#d8d6cc').multiplyScalar(night > 0.3 ? 3 : 1);
  for (const p of M.players) {
    placePed(p.obj, { x: p.x * PXM, y: p.y * PXM, a: p.a, anim: p.anim, state: 'walk' }, Math.hypot(p.vx, p.vy) > 0.5, Math.hypot(p.vx, p.vy) > 7, false);
    p.obj.root.position.set(p.x, 0, p.y);
    if (p.gk && B.owner === p) { p.obj.a1.rotation.z = p.obj.a2.rotation.z = 1.3; p.obj.f1.rotation.z = p.obj.f2.rotation.z = 0.3; }
  }
  mBall.position.set(B.x, B.z, B.y); mBall.rotation.set(B.rz, 0, -B.rx);
  if (M.ctl) { mRing.visible = true; mRing.position.set(M.ctl.x, 0.03, M.ctl.y); }
  // cámara de televisión desde la tribuna, siguiendo el balón
  const tall = H > W;
  const cx = clamp(B.x, -PCH.L + (tall ? 10 : 16), PCH.L - (tall ? 10 : 16));
  M.camX = lerp(M.camX ?? cx, cx, 1 - Math.exp(-3 * dt));
  const camZ = tall ? 40 : 40, camY = tall ? 30 : 22;
  mCam.position.set(M.camX, camY, camZ + B.y * 0.2);
  mCam.lookAt(M.camX, 0, B.y * 0.55 + (tall ? -2 : 0));
  mCam.fov = tall ? 50 : 33; mCam.aspect = W / H; mCam.updateProjectionMatrix();
  mSun.target.position.set(0, 0, 0);
  renderer.setRenderTarget(null);
  renderer.toneMappingExposure = 0.85;
  renderer.render(mScene, mCam);
}

function drawMatchHUD() {
  const c = ctx, M = match, small = W < 560;
  // marcador
  const min = Math.min(90, Math.floor(M.t / MATCH_SECS * 90));
  const txt = 'AZULGRANAS  ' + M.score[0] + ' – ' + M.score[1] + '  VISITANTES';
  c.font = (small ? 13 : 16) + 'px Bungee, Archivo, sans-serif';
  const txw = c.measureText(txt).width, tw = txw + (small ? 84 : 100), x0 = (W - tw) / 2, y0 = touch.shown ? 62 : 14;
  c.fillStyle = 'rgba(18,14,10,.82)'; rrect(c, x0, y0, tw, small ? 30 : 36, 10); c.fill();
  c.fillStyle = KITS[0].shirt; c.fillRect(x0 + 8, y0 + 8, 6, (small ? 30 : 36) - 16);
  c.fillStyle = KITS[1].shirt; c.fillRect(x0 + 26 + txw, y0 + 8, 6, (small ? 30 : 36) - 16);
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fdf6e3'; c.fillText(txt, x0 + 20, y0 + (small ? 16 : 19));
  c.textAlign = 'right'; c.fillStyle = '#ffcf2e'; c.fillText(min + "'", x0 + tw - 10, y0 + (small ? 16 : 19));
  // radar del campo
  const rw = small ? 150 : 200, rh = rw * 68 / 105, rx = (W - rw) / 2, ry = H - rh - (touch.shown ? 200 : 16);
  c.fillStyle = 'rgba(20,60,25,.7)'; c.fillRect(rx, ry, rw, rh); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.strokeRect(rx, ry, rw, rh);
  c.beginPath(); c.moveTo(rx + rw / 2, ry); c.lineTo(rx + rw / 2, ry + rh); c.stroke();
  const P = (x, y) => [rx + (x / PCH.L + 1) / 2 * rw, ry + (y / PCH.W + 1) / 2 * rh];
  for (const p of M.players) { const [x, y] = P(p.x, p.y); c.fillStyle = p === M.ctl ? '#ffcf2e' : p.team === 0 ? '#e04848' : '#ffffff'; c.beginPath(); c.arc(x, y, p === M.ctl ? 3.5 : 2.5, 0, TAU); c.fill(); }
  const [bx, by] = P(M.ball.x, M.ball.y); c.fillStyle = '#000'; c.beginPath(); c.arc(bx, by, 2, 0, TAU); c.fill();
  // barra de potencia del tiro
  if (M.charge > 0 && M.ball.owner === M.ctl) {
    const bw = 160, bx2 = (W - bw) / 2, by2 = ry - 34;
    c.fillStyle = 'rgba(0,0,0,.6)'; rrect(c, bx2 - 3, by2 - 3, bw + 6, 16, 6); c.fill();
    c.fillStyle = M.charge > 0.8 ? '#ff6b3d' : '#ffcf2e'; c.fillRect(bx2, by2, bw * M.charge, 10);
  }
  // ayuda
  if (!touch.shown && M.t < 25) {
    c.textAlign = 'center'; c.textBaseline = 'bottom'; c.font = '600 14px Archivo, sans-serif';
    outlineText('WASD mover · Mayús correr · E pasar (sin balón: presionar) · Espacio mantener para tirar (sin balón: entrada)', W / 2, ry - 30, '#fdf6e3');
    outlineText('R pase al hueco · C centro · Q cambiar de jugador · Z que presione un compañero · Esc pausa', W / 2, ry - 8, '#fdf6e3');
  }
  // avisos y rótulos
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 ' + (small ? 14 : 16) + 'px Archivo, sans-serif';
  game.msgs.forEach((m, i) => { c.globalAlpha = clamp(m.life * 2, 0, 1); outlineText(m.t, W / 2, H * 0.24 + i * 24, '#fff'); });
  c.globalAlpha = 1;
  if (game.banner) {
    const b = game.banner, a = clamp(b.life * 2, 0, 1);
    c.globalAlpha = a; c.font = clamp(W / 14, 26, 56) + 'px Bungee, Archivo, sans-serif'; outlineText(b.t, W / 2, H * 0.4, '#ffcf2e', 6);
    c.font = '600 ' + (small ? 15 : 19) + 'px Archivo, sans-serif'; outlineText(b.s, W / 2, H * 0.4 + clamp(W / 14, 26, 56) * 0.85, '#fff');
    c.globalAlpha = 1;
  }
}
