// Bucle principal, controles, cámara y HUD
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
const game = { time: 0, clock: 12 * 60, hour: 12, state: 'menu', paused: false, bigMap: false, shake: 0, flash: 0, msgs: [], banner: null, dialog: null, hintCd: 0, district: '', districtT: 0, radio: '', radioT: 0 };
const cam = { x: 55 * T, y: 50 * T, z: 1 };
const player = { x: 60 * T, y: 73.6 * T, a: -Math.PI / 2, vx: 0, vy: 0, onFoot: true, car: null, hp: 100, money: 200, wanted: 0, heat: 0, escape: 0, fireCd: 0, aimT: 0, anim: 0, col: '#ff7a1a', skin: '#e9b98f', hair: '#3a2416', state: 'walk', dead: false, busted: false, respawnT: 0, z: 0, vz: 0, swingT: 0, aiming: false };
const WANT_HEAT = [0, 1, 4, 9, 16, 26];
const RADIOS = ['Radio Cierzo FM', 'Onda Somontano', 'Peñas FM 104.5', 'Jota Rock Radio', 'Radio Alcoraz', 'Mallos FM'];

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  resize3d();
}
window.addEventListener('resize', resize);

// ---------------- Avisos ----------------
function toast(t) { game.msgs.push({ t, life: 3.2 }); if (game.msgs.length > 4) game.msgs.shift(); }
function banner(t, s) { game.banner = { t, s, life: 3.5 }; }
function dialog(who, text, life) { game.dialog = { who, text, life: life || 7 }; }
function shake(v) { game.shake = Math.min(18, game.shake + v); }
function flash(v) { game.flash = Math.max(game.flash, v); }
const onScreen = (x, y, pad) => inView(x, y, pad);

// ---------------- Delitos y policía ----------------
function copNear(x, y, r) {
  for (const c of cars) if (c.driver === 'cop' && dist(c.x, c.y, x, y) < r) return true;
  for (const p of peds) if (p.cop && p.state === 'cop' && dist(p.x, p.y, x, y) < r) return true;
  return false;
}
function crime(pts, x, y, force) {
  if (SETTINGS.noCops) return;
  if (!(force || player.wanted > 0 || copNear(x, y, 550) || R() < 0.25)) return;
  player.heat += pts;
  let w = 0;
  for (let i = 0; i < WANT_HEAT.length; i++) if (player.heat >= WANT_HEAT[i]) w = i;
  if (w > player.wanted) { player.wanted = w; player.escape = 0; }
}
function setWanted(n) {
  if (SETTINGS.noCops) return; player.wanted = Math.max(player.wanted, n); player.heat = Math.max(player.heat, WANT_HEAT[n]); player.escape = 0; }

function bust() {
  if (player.busted || player.dead) return;
  player.busted = true; player.respawnT = 3.2;
  banner('¡Detenido!', 'Multa de ' + fmtMoney(Math.min(player.money, Math.max(100, player.money * 0.1))));
  Sfx.fail();
}
function die() {
  if (player.dead || player.busted) return;
  player.dead = true; player.respawnT = 3.2;
  banner('¡Al hospital!', 'Factura de ' + fmtMoney(Math.min(player.money, 100)));
  Sfx.fail();
}
function respawn() {
  const wasBusted = player.busted;
  player.money -= wasBusted ? Math.min(player.money, Math.max(100, player.money * 0.1)) : Math.min(player.money, 100);
  failMission(wasBusted ? 'Te ha pillado la Policía' : 'Has acabado en el hospital');
  if (player.car) { player.car.driver = null; player.car = null; }
  if (wasBusted) { for (const w of WEAPONS) if (!w.melee) arsenal.ammo[w.id] = w.id === 'pistola' ? 30 : 0; arsenal.cur = 2; }
  player.z = 0; player.vz = 0;
  player.onFoot = true; player.hp = 100; player.wanted = 0; player.heat = 0; player.dead = false; player.busted = false;
  const p = wasBusted ? PLACES.comisaria : PLACES.hospital;
  player.x = p.x; player.y = p.y; player.vx = player.vy = 0;
  for (const c of cars) if (c.ai) c.ai.chase = false;
  for (const q of peds) if (q.cop) q.remove = true;
  cars.splice(0, cars.length, ...cars.filter((c) => c.keep));
  save();
}

// ---------------- Entrada ----------------
const keys = {};
const touch = { jx: 0, jy: 0, act: false, active: false };
const mouse = { x: 0, y: 0, down: false, used: false };
const K = (...c) => c.some((k) => keys[k]);
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  Sfx.init();
  if (game.state === 'menu' && (e.code === 'Enter' || e.code === 'Space')) { startGame(); return; }
  if (game.state === 'match') { if (e.code === 'KeyP' || e.code === 'Escape') togglePause(); else matchKey(e.code); return; }
  if (game.state !== 'play') return;
  if (e.code === 'KeyF' || e.code === 'Enter') interact();
  if (e.code === 'KeyV') cycleView();
  if (player.onFoot) {
    if (e.code === 'KeyQ') cycleWeapon(-1);
    if (e.code === 'KeyE') cycleWeapon(1);
    const dg = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
    if (dg >= 0) selectWeapon(dg);
    if (e.code === 'Space' && player.z <= 0.01 && !player.dead && !player.busted) { player.vz = 4.6; Sfx.noise(0.06, 500, 'lowpass', 0.12); }
  } else if (e.code === 'Digit2') toggleSiren();
  if (e.code === 'KeyM' || e.code === 'Tab') game.bigMap = !game.bigMap;
  if (e.code === 'KeyN') Sfx.toggle();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyH' && player.car) Sfx.horn();
  if (e.code === 'KeyR' && player.car) nextRadio(e.shiftKey ? -1 : 1);
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
// Ratón: mover gira la cámara (con el puntero capturado o arrastrando con el botón derecho), clic dispara
const locked = () => document.pointerLockElement === cv;
function lookBy(dx, dy) {
  if (game.state !== 'play' || game.paused) return;
  dx *= SETTINGS.sens; dy *= SETTINGS.sens * (SETTINGS.invY ? -1 : 1);
  if (player.car) { cam3.look = clamp(cam3.look + dx * 0.004, -Math.PI, Math.PI); cam3.lookT = 1.5; }
  else player.a += dx * 0.0032;
  cam3.pitch = clamp(cam3.pitch + dy * 0.0025, -0.2, 0.85);
}
cv.addEventListener('mousemove', (e) => {
  mouse.x = e.offsetX; mouse.y = e.offsetY;
  if (locked() || mouse.right) lookBy(e.movementX || 0, e.movementY || 0);
});
cv.addEventListener('mousedown', (e) => {
  Sfx.init();
  if (e.button === 2) { mouse.right = true; return; }
  if (e.button !== 0) return;
  if (game.state === 'play' && !locked() && !touch.shown) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { } }
  mouse.down = true; mouse.used = true;
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (game.state !== 'play' || game.paused) return;
  if (player.car) cam3.zoom = clamp((cam3.zoom || 1) * (e.deltaY > 0 ? 1.1 : 0.9), 0.6, 2.2);
  else cycleWeapon(e.deltaY > 0 ? 1 : -1);
}, { passive: false });
window.addEventListener('mouseup', (e) => { if (e.button === 2) mouse.right = false; else mouse.down = false; });
// Táctil: arrastrar fuera de los controles gira la cámara
let lookId = null, lookX = 0, lookY = 0;
cv.addEventListener('pointerdown', (e) => {
  // tocar el minimapa abre el mapa grande
  if (game.state === 'play' && touch.shown) { const small = W < 560, mr = small ? 52 : 76; if (Math.hypot(e.clientX - (14 + mr), e.clientY - (14 + mr)) < mr) { game.bigMap = !game.bigMap; return; } if (game.bigMap) { game.bigMap = false; return; } }
  if (e.pointerType === 'touch') { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; } });
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  const ks = SETTINGS.camSens / SETTINGS.sens;
  lookBy((e.clientX - lookX) * 1.6 * ks, (e.clientY - lookY) * 1.2 * ks); lookX = e.clientX; lookY = e.clientY;
});
const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
cv.addEventListener('pointerup', endLook); cv.addEventListener('pointercancel', endLook);

function togglePause() {
  game.paused = !game.paused;
  document.getElementById('pause').hidden = !game.paused;
  if (game.paused && locked()) document.exitPointerLock();
}

function setupTouch() {
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  let sid = null, ox = 0, oy = 0;
  const zone = document.getElementById('stickzone');
  zone.addEventListener('pointerdown', (e) => {
    sid = e.pointerId; zone.setPointerCapture(sid);
    const r = stick.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2;
    touch.active = true; move(e); Sfx.init();
  });
  const move = (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy), m = 50;
    if (d > m) { dx *= m / d; dy *= m / d; }
    touch.jx = dx / m; touch.jy = dy / m;
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  };
  zone.addEventListener('pointermove', move);
  const up = (e) => { if (e.pointerId !== sid) return; sid = null; touch.jx = touch.jy = 0; knob.style.transform = ''; };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
  const btn = (id, down, upf) => {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); Sfx.init(); b.classList.add('on'); down(); });
    const u = () => { b.classList.remove('on'); if (upf) upf(); };
    b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); b.addEventListener('pointerleave', u);
  };
  btn('b-enter', () => game.state === 'play' && interact());
  btn('b-jump', () => { if (game.state === 'match') touch.sprint = true; else if (player.onFoot && player.z <= 0.01) player.vz = 4.6; else touch.up = true; }, () => { touch.up = false; touch.sprint = false; });
  btn('b-weap', () => (game.state === 'match' ? switchCtl() : player.onFoot ? cycleWeapon(1) : player.car && player.car.type === 'policia' ? toggleSiren() : nextRadio(1)));
  btn('b-view', () => (game.state === 'match' ? humanCross() : cycleView()));
  btn('b-aim', () => { if (game.state === 'match') { humanThrough(); return; } touch.aim = !touch.aim; document.getElementById('b-aim').classList.toggle('sticky', touch.aim); });
  btn('b-down', () => (touch.down = true), () => (touch.down = false));
  btn('b-act', () => (touch.act = true), () => (touch.act = false));
  btn('b-map', () => (game.bigMap = !game.bigMap));
  btn('b-pause', () => togglePause());
}

// ---------------- Subir y bajar del coche ----------------
function enterExit() {
  if (player.dead || player.busted) return;
  if (player.car) {
    const c = player.car;
    if (Math.abs(c.fwd) > 60) { toast('Frena antes de bajarte'); return; }
    if (airborne(c)) { toast('Aterriza antes de bajarte'); return; }
    const cs = Math.cos(c.a), sn = Math.sin(c.a);
    for (const s of [-1, 1]) {
      const x = c.x + sn * s * (c.t.h / 2 + 12), y = c.y - cs * s * (c.t.h / 2 + 12);
      if (!solidPx(x, y)) { player.x = x; player.y = y; break; }
      player.x = c.x; player.y = c.y;
    }
    c.driver = null; c.ai = null; player.car = null; player.onFoot = true; player.a = c.a; cam3.yaw = c.a + cam3.look; cam3.look = 0;
    return;
  }
  let best = null, bd = 1e9;
  for (const c of cars) {
    if (c.dead || c.burn) continue;
    const d = dist(c.x, c.y, player.x, player.y);
    if (d < c.t.w / 2 + 36 && d < bd) { bd = d; best = c; }
  }
  if (!best) return;
  const c = best, cs = Math.cos(c.a), sn = Math.sin(c.a);
  if (c.driver === 'npc' || c.driver === 'cop') {
    const p = makePed(c.x + sn * (c.t.h / 2 + 10), c.y - cs * (c.t.h / 2 + 10), c.driver === 'cop');
    if (c.driver === 'npc') { scare(p, player.x, player.y); crime(1, c.x, c.y); toast('¡Robado!'); }
    else crime(4, c.x, c.y, true);
  } else if (c.type === 'policia') crime(2, c.x, c.y);
  c.driver = 'player'; c.ai = null; c.keep = c.keep || false; c.parked = false;
  player.car = c; player.onFoot = false; cam3.look = angDiff(c.a, cam3.yaw); cam3.lookT = 0.3;
  if (c.rider) c.rider = null;
  game.radio = c.type === 'tractor' ? 'Radio Hoya de Huesca' : c.type === 'policia' ? 'Emisora Policial' : c.type === 'heli' ? 'Torre de control · Huesca' : pick(RADIOS);
  game.radioT = c.t.pedal ? 0 : 3;
  if (c.type === 'heli') dialog('Nacho', 'Un helicóptero sanitario… W/S para avanzar, A/D girar, Espacio subir y Mayús o C bajar.', 6);
}

// ---------------- Actualización ----------------
function updatePlayer(dt) {
  if (player.dead || player.busted) { player.respawnT -= dt; if (player.respawnT <= 0) respawn(); return; }
  let ix = (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0);
  let iy = (K('KeyS', 'ArrowDown') ? 1 : 0) - (K('KeyW', 'ArrowUp') ? 1 : 0);
  if (touch.active && (touch.jx || touch.jy)) { ix = touch.jx; iy = touch.jy; }
  if (Pad.active && (Pad.lx || Pad.ly)) { ix = Pad.lx; iy = Pad.ly; }
  const hb = K('Space') || (touch.act && !player.onFoot) || (Pad.active && Pad.b[0]);
  if (player.car) {
    const c = player.car;
    let thr = -iy, steer = ix;
    if (Pad.active && (Pad.r2 > 0.05 || Pad.l2 > 0.05)) thr = Pad.r2 - Pad.l2;
    if (Math.abs(thr) < 0.25) thr = 0; else thr = Math.sign(thr) * Math.min(1, Math.abs(thr) * 1.3);
    if (c.t.air) {
      if (Pad.active && (Pad.r2 > 0.05 || Pad.l2 > 0.05)) thr = clamp(-iy, -1, 1);
      const lift = (Pad.active && (Pad.r2 > 0.05 || Pad.l2 > 0.05)) ? Pad.r2 - Pad.l2 : (K('Space') || touch.up || (Pad.active && Pad.b[0]) ? 1 : 0) - (K('ShiftLeft', 'ShiftRight', 'KeyC') || touch.down || (Pad.active && Pad.b[2]) ? 1 : 0);
      heliPhysics(c, thr, clamp(steer, -1, 1), lift, dt);
    } else {
      // dirección: asistida (menos giro a alta velocidad y vuelve sola al centro), semiasistida o manual
      const v = Math.abs(c.fwd) * M, mode = SETTINGS.steer;
      let st = clamp(steer * 1.2, -1, 1);
      if (mode === 'asistida') { st *= 1 / (1 + Math.max(0, v - 8) * 0.03); if (!steer) c.wheel *= Math.exp(-8 * dt); }
      else if (mode === 'semi') st = clamp(steer * 1.45, -1, 1) / (1 + Math.max(0, v - 12) * 0.015);
      carPhysics(c, thr, st, hb, dt);
    }
    player.x = c.x; player.y = c.y; player.vx = c.vx; player.vy = c.vy;
    if (c.burn && Math.random() < dt * 0.6) toast('¡El coche está ardiendo! Bájate');
  } else {
    // A/D giran, W/S andan hacia delante o atrás; el ratón también gira
    const run = K('ShiftLeft', 'ShiftRight') || (touch.active && -iy > 0.9) || (Pad.active && Pad.b[0]);
    const aim = mouse.right || touch.aim || (Pad.active && Pad.l2 > 0.5);
    // apuntando, A/D se mueven de lado y la cámara gira con el ratón
    const strafe = (K('KeyZ') ? -1 : K('KeyX') ? 1 : 0) + (aim && !touch.active ? ix : 0);
    if (aim && !touch.active) ix = 0;
    if (Pad.active && padHit(2) && player.z <= 0.01) player.vz = 4.6;
    player.vz -= 9.8 * dt; player.z = Math.max(0, player.z + player.vz * dt); if (player.z <= 0) player.vz = 0;
    player.a += ix * (touch.active ? 2.4 : 2.8) * dt;
    const fw = clamp(-iy, -1, 1), sp = fw > 0 ? (run ? 58 : 30) : 22;
    const cs = Math.cos(player.a), sn = Math.sin(player.a);
    player.vx = cs * fw * sp - sn * strafe * 30; player.vy = sn * fw * sp + cs * strafe * 30;
    player.x += player.vx * dt; player.y += player.vy * dt;
    player.anim += dt;
    const r = circleVsWorld(player.x, player.y, 4); if (r) { player.x += r.dx; player.y += r.dy; }
    const shoot = touch.act || mouse.down || K('ControlLeft', 'ControlRight') || (Pad.active && Pad.r2 > 0.5);
    updateWeapons(dt, shoot, aim, K('KeyG') || (Pad.active && padHit(1)));
    // Atropellos al jugador
    for (const c of cars) {
      if (c.dead || Math.abs(c.fwd) < 90) continue;
      if (player.z < 0.8 && !airborne(c) && pointInCar(c, player.x, player.y, 6)) {
        player.hp -= Math.abs(c.fwd) * 0.05; flash(0.4);
        const a = Math.atan2(player.y - c.y, player.x - c.x); player.x += Math.cos(a) * 14; player.y += Math.sin(a) * 14;
        Sfx.thump();
      }
    }
  }
  player.x = clamp(player.x, 20, WORLD_W - 20); player.y = clamp(player.y, 20, WORLD_H - 20);
  if (player.hp <= 0) die();
  // Recogidas
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    if (p.t !== undefined) { p.t -= dt; if (p.t < 0) { pickups.splice(i, 1); continue; } }
    if (p.wait > 0) continue;
    if (dist(p.x, p.y, player.x, player.y) < 26) {
      if (p.type === 'money') { player.money += p.v; toast('+' + fmtMoney(p.v)); }
      else if (p.type === 'health') { if (player.hp >= 100) continue; player.hp = 100; toast('Salud recuperada'); }
      else if (p.type === 'weapon') { giveWeapon(p.w, p.v); toast('Recogido: ' + WEAPONS.find((w) => w.id === p.w).name + (p.v ? ' (+' + p.v + ')' : '')); }
      else if (p.type === 'ammo') { if (!player.onFoot) continue; giveWeapon(p.w, p.v); toast('+' + p.v + ' balas de pistola'); }
      Sfx.pickup();
      if (p.respawn) { p.wait = p.respawn; } else pickups.splice(i, 1);
    }
  }
  for (const p of pickups) if (p.wait > 0) p.wait -= dt;
  serviceZones(dt);
}

function updateWanted(dt) {
  if (player.wanted <= 0 || player.dead || player.busted) { player.escape = 0; return; }
  const P = player.car || player;
  if (copNear(P.x, P.y, 600)) player.escape = 0;
  else {
    player.escape += dt;
    if (player.escape > 7 + player.wanted * 3) {
      player.wanted--; player.heat = WANT_HEAT[player.wanted]; player.escape = 0;
      if (player.wanted === 0) { toast('Has despistado a la Policía'); for (const c of cars) if (c.ai) c.ai.chase = false; }
    }
  }
  // Detención en coche
  if (player.car && Math.abs(player.car.fwd) < 40) {
    let near = false;
    for (const c of cars) if (c.driver === 'cop' && dist(c.x, c.y, P.x, P.y) < 70) near = true;
    game.bustT = near ? (game.bustT || 0) + dt : 0;
    if (game.bustT > 2.2) { bust(); game.bustT = 0; }
  } else game.bustT = 0;
}

let spawnT = 0, fieldT = 0, copSpawnT = 0;
// Población: tráfico, coches aparcados y peatones alrededor del jugador (menos en móvil)
const POP = LOWQ ? { traffic: 34, parked: 34, peds: 75 } : { traffic: 52, parked: 48, peds: 120 };
function updateWorld(dt) {
  game.time += dt;
  game.clock = SETTINGS.alwaysDay ? 12.5 * 60 : (game.clock + dt * 2) % 1440; // un minuto de juego cada medio segundo
  game.hour = game.clock / 60;
  // Población
  spawnT -= dt;
  if (spawnT < 0) {
    spawnT = 0.25;
    const traffic = cars.filter((c) => c.driver === 'npc' || (c.driver === 'cop' && !c.ai?.chase)).length;
    if (traffic < POP.traffic) spawnTrafficCar(cam, false);
    if (cars.filter((c) => c.parked).length < POP.parked) spawnParkedCar(cam, false);
    for (let k = 0; k < 2; k++) if (peds.filter((p) => !p.cop).length < POP.peds) spawnPed(cam);
    for (const c of cars) if (!c.keep && c !== player.car && dist(c.x, c.y, cam.x, cam.y) > 1800) c.remove = true;
    for (const p of peds) if (dist(p.x, p.y, cam.x, cam.y) > 1500) p.remove = true;
    for (const c of cars) if (c.ai && c.stuckN > 4 && !onScreen(c.x, c.y, 50)) c.remove = true;
  }
  // Policía
  const P = player.car || player;
  if (player.wanted > 0 && !player.dead && !player.busted) {
    fieldT -= dt;
    if (fieldT < 0 || !distField) { fieldT = 0.6; computeDistField(P.x, P.y); }
    for (const c of cars) if (c.driver === 'cop' && c.ai && !c.ai.chase && dist(c.x, c.y, P.x, P.y) < 1000) { c.ai.chase = true; c.ai.cruise = c.t.max * 0.8; if (c.ai.wps[0]) { c.ai.wps.length = 1; c.ai.edge = c.ai.wps[0].edge; } }
    copSpawnT -= dt;
    const want = [0, 1, 2, 3, 4, 6][player.wanted];
    const chasing = cars.filter((c) => c.driver === 'cop' && c.ai && c.ai.chase).length;
    if (chasing < want && copSpawnT < 0) { copSpawnT = 2.5; spawnTrafficCar(cam, true); }
  }
  // Coches
  updateHeli(dt);
  // con la sirena puesta, el tráfico de alrededor se aparta y frena
  const pc = player.car;
  if (pc && pc.siren) for (const c of cars) if (c.driver === 'npc' && c.ai && dist(c.x, c.y, pc.x, pc.y) < 260) c.yieldT = 1.2;
  for (const c of cars) {
    c.copCd -= dt;
    if (c.t.air) { if (c.driver !== 'player') heliPhysics(c, 0, 0, c.dead ? -1 : 0, dt); carWorld(c); if (c.dead && R() < dt * 3) puff(c.x, c.y, '#444', 1.5, 10); if (c.burn) { c.burn -= dt; if (c.burn <= 0) explodeCar(c); } continue; }
    if (c.dead) { carPhysics(c, 0, 0, true, dt); carWorld(c); if (R() < dt * 3) puff(c.x, c.y, '#444', 1.5, 10); continue; }
    if (c.driver === 'player') { }
    else if (c.ai) aiDrive(c, dt);
    else carPhysics(c, 0, 0, true, dt);
    if (c.burn) {
      c.burn -= dt;
      if (R() < 0.6) parts.push({ x: c.x + rr(-8, 8), y: c.y + rr(-6, 6), vx: rr(-20, 20), vy: rr(-40, -10), life: 0.5, max: 0.5, size: rr(4, 9), col: pick(['#ff9a1c', '#ffcf33', '#e2401b']), drag: 1 });
      if (c.burn <= 0) explodeCar(c);
    } else if (c.hp < 35 && R() < dt * 6) puff(c.x + Math.cos(c.a) * c.t.w * 0.35, c.y + Math.sin(c.a) * c.t.w * 0.35, '#777', 1, 6);
    carWorld(c);
  }
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) carCar(cars[i], cars[j]);
  // Atropellos de peatones
  for (const c of cars) {
    if (c.dead || Math.abs(c.fwd) < 70 || airborne(c)) continue;
    for (const p of peds) {
      if (p.state === 'down' || Math.abs(p.x - c.x) > 60 || Math.abs(p.y - c.y) > 60) continue;
      if (pointInCar(c, p.x, p.y, 5)) {
        knockPed(p, Math.atan2(c.vy, c.vx), Math.abs(c.fwd) * 0.8);
        c.vx *= 0.9; c.vy *= 0.9;
        if (c.driver === 'player') { crime(p.cop ? 4 : 1, p.x, p.y, p.cop); shake(3); }
      }
    }
  }
  if (player.car && player.car.dead) { player.car.driver = null; player.car = null; player.onFoot = true; }
  for (const p of peds) updatePed(p, dt);
  updateBullets(dt);
  updateBombs(dt);
  updateParts(dt);
  for (let i = cars.length - 1; i >= 0; i--) if (cars[i].remove) cars.splice(i, 1);
  for (let i = peds.length - 1; i >= 0; i--) if (peds[i].remove) peds.splice(i, 1);
  // Barrio y calle
  const d = districtAt(P.x, P.y);
  if (d !== game.district) { game.district = d; game.districtT = 3.5; }
  if (touch.shown) { const air = !!(player.car && player.car.t.air); const bd = document.getElementById('b-down'); if (bd.hidden === air) bd.hidden = !air; }
  game.districtT -= dt; game.radioT -= dt; game.weaponT = (game.weaponT || 0) - dt; game.hintCd = Math.max(0, game.hintCd - dt);
  for (const m of game.msgs) m.life -= dt;
  game.msgs = game.msgs.filter((m) => m.life > 0);
  if (game.banner) { game.banner.life -= dt; if (game.banner.life <= 0) game.banner = null; }
  if (game.dialog) { game.dialog.life -= dt; if (game.dialog.life <= 0) game.dialog = null; }
  game.shake *= Math.exp(-8 * dt); game.flash = Math.max(0, game.flash - dt);
}

// ---------------- Dibujo ----------------
function render(dt) {
  if (game.state === 'match') renderMatch(dt); else render3d(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (game.state === 'play') { drawWorldLabels(); drawHUD(); }
  else if (game.state === 'match') drawMatchHUD();
}

// Nombres de los sitios cercanos y la mira, dibujados sobre el 3D
const LABEL_KINDS = { church: 3, hospital: 3, police: 3, station: 3, sport: 3, bull: 3, site: 3, park: 2, plaza: 2, public: 1, school: 1, poi: 1 };
function drawWorldLabels() {
  const c = ctx, P = player.car || player;
  if (game.bigMap) return;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 13px Archivo, sans-serif';
  let n = 0;
  for (const p of POIS) {
    if (n > 4 || !LABEL_KINDS[p.kind] || LABEL_KINDS[p.kind] < 2) continue;
    const d = dist(p.x, p.y, P.x, P.y) * M;
    if (d > 140 || d < 8) continue;
    const s = toScreen(p.x, p.y, 9 + d * 0.06);
    if (!s || s.x < 0 || s.x > W || s.y < 0 || s.y > H) continue;
    n++;
    c.globalAlpha = clamp((140 - d) / 40, 0, 1) * 0.95;
    const w = c.measureText(p.name).width + 16;
    c.fillStyle = 'rgba(14,12,10,.6)'; rrect(c, s.x - w / 2, s.y - 11, w, 22, 11); c.fill();
    c.fillStyle = '#fbf3df'; c.fillText(p.name, s.x, s.y + 1);
  }
  c.globalAlpha = 1;
  // indicador del objetivo más cercano
  if (mission) {
    let tgt = null, bd = Infinity;
    for (const t of mission.targets) if (!t.done) { const d = dist2(P.x, P.y, t.x, t.y); if (d < bd) { bd = d; tgt = t; } }
    if (tgt) {
      const dm = Math.round(Math.sqrt(bd) * M), s = toScreen(tgt.x, tgt.y, 4.5);
      if (s && s.x > 30 && s.x < W - 30 && s.y > 30 && s.y < H - 30) {
        c.font = '600 13px Archivo, sans-serif'; outlineText(dm + ' m', s.x, s.y - 18, '#ffcf2e');
      } else {
        const rel = angDiff(cam3.yaw + cam3.look, Math.atan2(tgt.y - P.y, tgt.x - P.x));
        const ax = W / 2 + Math.sin(rel) * Math.min(W * 0.4, 260), ay = 34 + (1 - Math.cos(rel)) * 18 + (touch.shown ? 56 : 0);
        c.save(); c.translate(ax, ay); c.rotate(rel - Math.PI / 2);
        c.fillStyle = '#ffcf2e'; c.strokeStyle = '#1a1206'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -12); c.lineTo(-4, 0); c.lineTo(-10, 12); c.closePath(); c.stroke(); c.fill();
        c.restore();
        c.font = '600 12px Archivo, sans-serif'; outlineText(dm + ' m', ax, ay + 22, '#fff');
      }
    }
  }
  // mira a pie
  if (player.onFoot && !player.dead && !player.busted) {
    const s = toScreen(player.x + Math.cos(player.a) * 160, player.y + Math.sin(player.a) * 160, 1.3);
    if (s) {
      c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 4; c.beginPath(); c.arc(s.x, s.y, 5, 0, TAU); c.stroke();
      c.strokeStyle = player.aimT > 0 ? '#ffcf2e' : '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(s.x, s.y, 5, 0, TAU); c.stroke();
    }
  }
}

let miniCv = null;
function buildMini() {
  const k = 0.05;
  miniCv = document.createElement('canvas'); miniCv.width = Math.ceil(WORLD_W * k); miniCv.height = Math.ceil(WORLD_H * k);
  const m = miniCv.getContext('2d');
  m.setTransform(k, 0, 0, k, 0, 0);
  const all = { l: 0, t: 0, r: WORLD_W, b: WORLD_H };
  frameStamp++;
  m.fillStyle = '#b9ae78'; m.fillRect(0, 0, WORLD_W, WORLD_H);
  for (const a of query(IX.areas, all)) { m.fillStyle = AREA_COL[a.type]; m.fill(a.path); }
  m.lineJoin = m.lineCap = 'round';
  for (const w of query(IX.water, all)) { m.strokeStyle = '#3d8db0'; m.lineWidth = Math.max(w.w, 40); m.stroke(w.path); }
  m.fillStyle = '#7d756c';
  for (const b of query(IX.blds, all)) m.fill(b.path);
  for (const r of query(IX.roads, all)) {
    if (DRAW_ORDER[r.cls] === undefined) continue;
    m.strokeStyle = DRAW_ORDER[r.cls] >= 4 ? '#fff6dc' : '#efe8d6'; m.lineWidth = Math.max(r.w * 1.3, DRAW_ORDER[r.cls] >= 4 ? 110 : 70); m.stroke(r.path);
  }
}

function blips() {
  const out = [];
  if (!mission) { const d = MISSIONS[story.next]; if (d) out.push({ x: d.at.x, y: d.at.y, c: '#ffcf2e', big: true }); }
  else for (const t of mission.targets) if (!t.done) out.push({ x: t.x, y: t.y, c: t.herb ? '#5fd46a' : '#ffcf2e', big: true });
  if (player.wanted > 0) for (const c of cars) if (c.driver === 'cop' && c.ai && c.ai.chase) out.push({ x: c.x, y: c.y, c: Math.floor(game.time * 6) % 2 ? '#3a7bff' : '#ff3030' });
  for (const z of ZONES) if (z.kind) out.push({ x: z.x, y: z.y, c: { taller: '#ff5aa0', casa: '#2f7ad0', futbol: '#2f9a45' }[z.kind] || '#3d4248', icon: { taller: 'T', casa: 'C', futbol: 'F' }[z.kind] || 'H' });
  out.push({ x: PLACES.hospital.x, y: PLACES.hospital.y, c: '#2c8a4b', icon: 'H' });
  return out;
}

function drawHUD() {
  const c = ctx, pad = 14, small = W < 560;
  // Dinero, estrellas, reloj y salud (arriba a la derecha)
  c.textAlign = 'right'; c.textBaseline = 'top';
  const hh = Math.floor(game.hour), mm = Math.floor(game.clock % 60);
  c.font = (small ? 15 : 18) + 'px Bungee, Archivo, sans-serif';
  outlineText((hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm, W - pad, pad, '#fdf6e3');
  c.font = (small ? 24 : 32) + 'px Bungee, Archivo, sans-serif';
  outlineText(fmtMoney(player.money), W - pad, pad + (small ? 20 : 24), '#7ee08a');
  const sy = pad + (small ? 50 : 62), ss = small ? 11 : 13;
  for (let i = 0; i < 5; i++) {
    const on = i < player.wanted, blink = on && player.escape > 2 && Math.floor(game.time * 4) % 2;
    star(c, W - pad - ss - i * (ss * 2.3), sy + ss, ss, on && !blink ? '#ffd23f' : 'rgba(255,255,255,.18)');
  }
  const bw = small ? 110 : 150, by = sy + ss * 2 + 10;
  bar(W - pad - bw, by, bw, 9, player.hp / 100, '#e5484d');
  if (player.car) {
    bar(W - pad - bw, by + 14, bw, 6, player.car.hp / player.car.t.hp, '#f0b429');
    c.font = (small ? 16 : 20) + 'px Bungee, Archivo, sans-serif'; c.textAlign = 'right';
    outlineText(Math.round(Math.abs(player.car.fwd) * M * 3.6) + ' km/h', W - pad, by + 26, '#fdf6e3');
    if (player.car.t.air) outlineText(Math.round(player.car.h3 - groundPx(player.car.x, player.car.y)) + ' m', W - pad, by + 50, '#9fd4ff');
    if (player.car.siren) { c.font = '600 13px Archivo, sans-serif'; outlineText('SIRENA', W - pad, by + 50, Math.floor(game.time * 4) % 2 ? '#ff4040' : '#4a8cff'); }
  } else drawWeaponHUD(W - pad, by + 18, small);
  const fz = matchZone();
  if (player.onFoot && !player.dead && fz && inZone(player, fz)) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 ' + (small ? 14 : 16) + 'px Archivo, sans-serif';
    outlineText((touch.shown ? 'Subir/Bajar' : 'F') + ' · Jugar un partido en El Alcoraz', W / 2, H * (small ? 0.55 : 0.7), '#ffcf2e');
  } else if (player.onFoot && !player.dead) {
    const s = nearestShop();
    if (s) { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 ' + (small ? 14 : 16) + 'px Archivo, sans-serif';
      const [item, price] = SHOP_MENU[s.cat];
      outlineText((touch.shown ? 'Subir/Bajar' : 'F') + ' · ' + s.name + ': ' + item + ' (' + price + ' €)', W / 2, H * (small ? 0.55 : 0.7), '#ffcf2e'); }
  }
  // Objetivo (arriba a la izquierda)
  c.textAlign = 'left';
  const oy = touch.shown || small ? pad + (small ? 52 : 76) * 2 + 10 : pad;
  if (mission) {
    const maxw = Math.min(W - (oy > pad ? 0 : small ? 150 : 260) - pad * 2, 420);
    c.font = '600 ' + (small ? 13 : 15) + 'px Archivo, sans-serif';
    const lines = wrap(mission.obj, maxw - 20);
    const bh = 30 + lines.length * 19 + (mission.timer > 0 ? 26 : 0);
    c.fillStyle = 'rgba(18,14,10,.72)'; rrect(c, pad, oy, maxw, bh, 10); c.fill();
    c.fillStyle = '#ffcf2e'; c.font = (small ? 12 : 13) + 'px Bungee, Archivo, sans-serif'; c.fillText(mission.def.title, pad + 10, oy + 9);
    c.fillStyle = '#fdf6e3'; c.font = '600 ' + (small ? 13 : 15) + 'px Archivo, sans-serif';
    lines.forEach((l, i) => c.fillText(l, pad + 10, oy + 30 + i * 19));
    if (mission.timer > 0) {
      const s = Math.ceil(mission.timer);
      c.fillStyle = s <= 10 && Math.floor(game.time * 4) % 2 ? '#ff6b6b' : '#fdf6e3';
      c.font = '18px Bungee, Archivo, sans-serif';
      c.fillText(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), pad + 10, oy + 30 + lines.length * 19 + 2);
    }
  }
  // Minimapa
  const mr = small ? 52 : 76, topMini = touch.shown || small, mx = pad + mr, my = topMini ? pad + mr : H - pad - mr;
  if (!game.bigMap) {
    c.save();
    c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fillStyle = '#20242a'; c.fill(); c.clip();
    // gira con la cámara: lo que tienes delante queda arriba
    const sc = 0.028, P = player.car || player, rot = -Math.PI / 2 - (cam3.yaw + cam3.look);
    const cr = Math.cos(rot), sr = Math.sin(rot);
    c.imageSmoothingEnabled = true;
    c.save(); c.translate(mx, my); c.rotate(rot);
    c.drawImage(miniCv, -P.x * sc, -P.y * sc, WORLD_W * sc, WORLD_H * sc);
    c.restore();
    for (const b of blips()) {
      const ux = (b.x - P.x) * sc, uy = (b.y - P.y) * sc;
      let bx = mx + ux * cr - uy * sr, by2 = my + ux * sr + uy * cr;
      const d = Math.hypot(bx - mx, by2 - my);
      if (d > mr - 7) { bx = mx + (bx - mx) * (mr - 7) / d; by2 = my + (by2 - my) * (mr - 7) / d; }
      c.fillStyle = b.c; c.beginPath(); c.arc(bx, by2, b.big ? 5 : 3.5, 0, TAU); c.fill();
      if (b.icon) { c.fillStyle = '#fff'; c.font = 'bold 8px Archivo'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.icon, bx, by2 + 0.5); }
    }
    c.restore();
    c.save(); c.translate(mx, my); c.rotate((player.car ? player.car.a : player.a) + rot);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -5); c.lineTo(-2, 0); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.stroke();
    // la N marca el norte real
    const na = rot - Math.PI / 2, nx = mx + Math.cos(na) * (mr - 10), ny = my + Math.sin(na) * (mr - 10);
    c.fillStyle = 'rgba(0,0,0,.7)'; c.beginPath(); c.arc(nx, ny, 7, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 11px Archivo'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 0.5);
  }
  // Barrio, calle y radio
  const P = player.car || player, street = streetAt(P.x, P.y);
  c.textAlign = small ? 'center' : 'right'; c.textBaseline = 'bottom';
  const lx = small ? W / 2 : W - pad, ly = small ? H - pad - (touch.shown ? 190 : 0) - 6 : H - pad;
  if (!(game.dialog && small)) {
  if (game.districtT > 0) {
    c.globalAlpha = clamp(game.districtT, 0, 1);
    c.font = (small ? 18 : 26) + 'px Bungee, Archivo, sans-serif'; outlineText(game.district, lx, ly - 22, '#fdf6e3');
    c.globalAlpha = 1;
  }
  c.font = '600 ' + (small ? 13 : 15) + 'px Archivo, sans-serif';
  outlineText(street || game.district, lx, ly, '#e9dfc8');
  }
  if (game.radioT > 0 && player.car) {
    c.textAlign = 'center'; c.textBaseline = 'top'; c.globalAlpha = clamp(game.radioT, 0, 1);
    c.font = '16px Bungee, Archivo, sans-serif'; outlineText('♪ ' + game.radio, W / 2, touch.shown ? pad + 52 : pad + 6, '#ffcf2e');
    c.globalAlpha = 1;
  }
  // Avisos
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 ' + (small ? 14 : 16) + 'px Archivo, sans-serif';
  game.msgs.forEach((m, i) => { c.globalAlpha = clamp(m.life * 2, 0, 1); outlineText(m.t, W / 2, H * (small ? 0.62 : 0.24) + i * 24, '#fff'); });
  c.globalAlpha = 1;
  if (game.banner) {
    const b = game.banner, a = clamp(b.life * 2, 0, 1), s = 1 + Math.max(0, b.life - 3) * 0.6;
    c.globalAlpha = a; c.save(); c.translate(W / 2, H * 0.42); c.scale(s, s);
    c.font = clamp(W / 14, 26, 56) + 'px Bungee, Archivo, sans-serif'; outlineText(b.t, 0, 0, '#ffcf2e', 6);
    c.font = '600 ' + (small ? 15 : 19) + 'px Archivo, sans-serif'; outlineText(b.s, 0, clamp(W / 14, 26, 56) * 0.85, '#fff');
    c.restore(); c.globalAlpha = 1;
  }
  if (game.dialog) {
    const d = game.dialog, bw2 = Math.min(W - pad * 2, 620);
    c.font = '500 ' + (small ? 14 : 16) + 'px Archivo, sans-serif';
    const lines = wrap(d.text, bw2 - 28), bh = 40 + lines.length * 21;
    const bx = (W - bw2) / 2, by3 = H - bh - pad - (touch.shown ? 196 : small ? 40 : 52);
    c.globalAlpha = clamp(d.life * 2, 0, 1);
    c.fillStyle = 'rgba(18,14,10,.82)'; rrect(c, bx, by3, bw2, bh, 12); c.fill();
    c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillStyle = '#ffcf2e'; c.font = '14px Bungee, Archivo, sans-serif'; c.fillText(d.who, bx + 14, by3 + 11);
    c.fillStyle = '#fdf6e3'; c.font = '500 ' + (small ? 14 : 16) + 'px Archivo, sans-serif';
    lines.forEach((l, i) => c.fillText(l, bx + 14, by3 + 34 + i * 21));
    c.globalAlpha = 1;
  }
  if (game.bigMap) drawBigMap();
  if (game.flash > 0) { c.fillStyle = 'rgba(200,0,0,' + game.flash * 0.5 + ')'; c.fillRect(0, 0, W, H); }
  if (player.dead || player.busted) { c.fillStyle = 'rgba(0,0,0,' + clamp((3.2 - player.respawnT) / 3, 0, 0.6) + ')'; c.fillRect(0, 0, W, H); }
}

function drawWeaponHUD(x, y, small) {
  const c = ctx, w = weapon(), bw = small ? 110 : 150, bh = small ? 34 : 40;
  c.fillStyle = game.weaponT > 0 ? 'rgba(255,207,46,.25)' : 'rgba(0,0,0,.45)'; rrect(c, x - bw, y, bw, bh, 8); c.fill();
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = (small ? 12 : 14) + 'px Bungee, Archivo, sans-serif';
  outlineText(w.name, x - bw + 10, y + bh / 2, '#fdf6e3');
  if (!w.melee) { c.textAlign = 'right'; outlineText(String(arsenal.ammo[w.id]), x - 10, y + bh / 2, arsenal.ammo[w.id] > 0 ? '#ffcf2e' : '#ff6b6b'); }
}

function drawBigMap() {
  const c = ctx, s = Math.min((W - 30) / WORLD_W, (H - 30) / WORLD_H), ox = (W - WORLD_W * s) / 2, oy = (H - WORLD_H * s) / 2;
  c.fillStyle = 'rgba(10,10,14,.85)'; c.fillRect(0, 0, W, H);
  c.imageSmoothingEnabled = true; c.drawImage(miniCv, ox, oy, WORLD_W * s, WORLD_H * s);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '700 ' + clamp(W / 90, 10, 15) + 'px Archivo, sans-serif';
  for (const p of PLACES_N) outlineText(p.name, ox + p.x * s, oy + p.y * s, '#ffe9b0');
  c.font = '600 ' + clamp(W / 120, 9, 12) + 'px Archivo, sans-serif';
  for (const [k, n] of [['estacion', 'Estación'], ['alcoraz', 'El Alcoraz'], ['hospital', 'Hospital San Jorge'], ['servet', 'Parque Miguel Servet'], ['toros', 'Plaza de Toros'], ['casino', 'Círculo Oscense']])
    outlineText(n, ox + PLACES[k].x * s, oy + PLACES[k].y * s + 14, '#fff');
  for (const z of ZONES) outlineText(z.name, ox + z.x * s, oy + z.y * s + 14, '#ffcf2e');
  for (const b of blips()) { c.fillStyle = b.c; c.beginPath(); c.arc(ox + b.x * s, oy + b.y * s, 5, 0, TAU); c.fill(); }
  const P = player.car || player;
  c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(ox + P.x * s, oy + P.y * s, 6, 0, TAU); c.fill(); c.stroke();
  c.font = '18px Bungee, Archivo, sans-serif'; outlineText('Huesca', W / 2, oy + 18, '#ffcf2e');
  c.font = '500 11px Archivo, sans-serif'; outlineText('Mapa © colaboradores de OpenStreetMap', W / 2, oy + WORLD_H * s - 12, '#ddd');
}

function outlineText(t, x, y, col, lw) {
  ctx.lineWidth = lw || 4; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y);
}
function bar(x, y, w, h, v, col) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; rrect(ctx, x - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(x, y, w * clamp(v, 0, 1), h);
}
function star(c, x, y, r, col) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 2; c.stroke();
}
function wrap(text, maxw) {
  const words = text.split(' '), out = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxw && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out;
}

// ---------------- Arranque ----------------
function seedWorld() {
  for (let i = 0; i < 30; i++) { const p = randomTile([WALK, PLAZA]); pickups.push({ type: 'money', x: p.x, y: p.y, v: pick([20, 50, 50, 100]), respawn: 90 }); }
  for (const k of ['hospital', 'navarra', 'servet', 'alcoraz', 'comisaria']) { const q = PLACES[k]; pickups.push({ type: 'health', ...nearOpen(q.x + 40, q.y + 40, [WALK, PLAZA, PARK]), respawn: 60 }); }
  seedArsenal();
  player.x = PLACES.estacion.x; player.y = PLACES.estacion.y;
  const cp = nearOpen(player.x + 70, player.y + 20, [PLAZA, PARKING, ROAD, GROUND]);
  const c = makeCar('compacto', cp.x, cp.y, 0, '#d23b3b'); c.keep = true;
  cam.x = player.x; cam.y = player.y;
  for (let i = 0; i < POP.traffic + 6; i++) spawnTrafficCar({ x: cam.x + rr(-300, 300), y: cam.y + rr(-300, 300) }, false);
  for (let i = 0; i < POP.parked; i++) spawnParkedCar(cam, true);
  for (let i = 0; i < POP.peds; i++) spawnPed({ x: cam.x, y: cam.y });
  // Unos peatones ya a la vista en la Estación
  for (let i = 0; i < 8; i++) { const q = nearOpen(player.x + rr(-150, 150), player.y + rr(-100, 100), [WALK, PLAZA]); makePed(q.x, q.y, false); }
}

function startGame() {
  if (game.state === 'play') return;
  Sfx.init();
  game.state = 'play';
  document.getElementById('menu').hidden = true;
  const coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  touch.shown = coarse;
  document.getElementById('touch').hidden = !coarse;
  player.x = PLACES.estacion.x; player.y = PLACES.estacion.y;
  cam.x = player.x; cam.y = player.y;
  // de cara al coche rojo que espera al lado
  const red = cars.find((c) => c.keep);
  if (red) player.a = Math.atan2(red.y - player.y, red.x - player.x);
  cam3.yaw = player.a; cam3.dist = 3.6;
  for (let i = 0; i < 9; i++) updateChunks(player.x * M, player.y * M);
  const next = MISSIONS[story.next];
  if (next) dialog('Nacho', story.next === 0 ? 'Huesca, tres años después. La Tía Pilar me espera en la Plaza López Allué. Hay un coche rojo aquí al lado…' : 'De vuelta en Huesca. Siguiente encargo: ' + next.title + '. Sigue el punto amarillo del mapa.', 8);
  else dialog('Nacho', 'Huesca es tuya. Pasea, conduce y escapa de la Policía cuanto quieras.', 6);
}

let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  if (game.state === 'menu') {
    pollPad(); padActions(dt);
    game.time += dt; game.clock = (game.clock + dt * 2) % 1440; game.hour = game.clock / 60;
    // Paseo de cámara por el Casco Antiguo
    spawnT -= dt;
    if (spawnT < 0) { spawnT = 0.3; if (cars.length < 26) spawnTrafficCar(cam, false); if (peds.length < 40) spawnPed(cam); }
    for (const c of cars) { if (c.ai) aiDrive(c, dt); else carPhysics(c, 0, 0, true, dt); carWorld(c); }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) carCar(cars[i], cars[j]);
    for (const p of peds) updatePed(p, dt);
    render(dt);
  } else if (!game.paused) {
    if (game.state === 'match') {
      pollPad(); padMatch();
      if (!game.paused && match) updateMatch(dt);
      Sfx.update(false, 0, 0, game.time);
      render(dt);
      requestAnimationFrame(frame); return;
    }
    pollPad(); padActions(dt);
    if (game.paused) { requestAnimationFrame(frame); return; }
    updatePlayer(dt);
    updateWorld(dt);
    updateWanted(dt);
    updateMissions(dt);
    const sirenOn = (player.wanted > 0 && copNear(player.x, player.y, 700)) || (player.car && player.car.siren) ? 1 : 0;
    Sfx.update(!!player.car && !player.car.t.pedal, player.car ? (player.car.t.air ? 200 + player.car.rotor * 200 : player.car.fwd) : 0, sirenOn, game.time);
    render(dt);
  } else {
    pollPad(); if (game.state === 'match') padMatch(); else padActions(dt);
    Sfx.update(false, 0, 0, game.time);
  }
  requestAnimationFrame(frame);
}

function boot(data) {
  resize();
  genMap();
  setupPlaces();
  setupServices();
  setupFutbol();
  claimMonuments();
  claimFountain();
  buildMini();
  init3d();
  load(data);
  seedWorld();
  setupTouch();
  document.getElementById('play').addEventListener('click', startGame);
  setupMenu();
  setupPauseMenu();
  document.getElementById('loading').hidden = true;
  document.getElementById('resume').addEventListener('click', togglePause);
  document.getElementById('leave').addEventListener('click', () => endMatch(true));
  const prog = document.getElementById('progress');
  if (story.next > 0) prog.textContent = story.next >= MISSIONS.length ? 'Historia completada · ' + fmtMoney(player.money) : 'Partida guardada: misión ' + (story.next + 1) + ' de ' + MISSIONS.length + ' · ' + fmtMoney(player.money);
  window.claude?.hot?.snapshot?.(() => ({ next: story.next, money: player.money }));
  requestAnimationFrame(frame);
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
