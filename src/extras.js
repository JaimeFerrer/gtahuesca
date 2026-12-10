// Armas, salto, vistas de cámara, locales reales, talleres, casa y mando
// (se carga antes de main.js; usa player, game, keys… que main.js define)

// ---------------- Armas ----------------
const WEAPONS = [
  { id: 'punos', name: 'Puños', melee: true, cd: 0.42, dmg: 12, reach: 1.2 },
  { id: 'bate', name: 'Bate', melee: true, cd: 0.62, dmg: 34, reach: 1.7 },
  { id: 'pistola', name: 'Pistola', cd: 0.28, dmg: 25, spread: 0.02, pellets: 1, life: 0.65 },
  { id: 'escopeta', name: 'Escopeta', cd: 0.95, dmg: 22, spread: 0.12, pellets: 7, life: 0.26 },
  { id: 'granada', name: 'Granadas', cd: 0.9, throw: true },
];
const arsenal = { cur: 2, ammo: { punos: 1, bate: 1, pistola: 90, escopeta: 0, granada: 0 }, own: { punos: true, bate: false, pistola: true, escopeta: false, granada: false } };
const weapon = () => WEAPONS[arsenal.cur];
function hasWeapon(i) { const w = WEAPONS[i]; return arsenal.own[w.id] && (w.melee || arsenal.ammo[w.id] > 0); }
function selectWeapon(i) {
  if (i < 0 || i >= WEAPONS.length) return;
  if (!hasWeapon(i)) { toast(arsenal.own[WEAPONS[i].id] ? 'Sin munición: ' + WEAPONS[i].name : 'Aún no tienes ' + WEAPONS[i].name.toLowerCase()); return; }
  arsenal.cur = i; game.weaponT = 2;
}
function cycleWeapon(d) {
  for (let k = 1; k <= WEAPONS.length; k++) { const i = (arsenal.cur + d * k + WEAPONS.length * 4) % WEAPONS.length; if (hasWeapon(i)) { arsenal.cur = i; game.weaponT = 2; return; } }
}
function giveWeapon(id, ammo) {
  const i = WEAPONS.findIndex((w) => w.id === id);
  const fresh = !arsenal.own[id];
  arsenal.own[id] = true;
  if (!WEAPONS[i].melee) arsenal.ammo[id] = Math.min(999, (arsenal.ammo[id] || 0) + ammo);
  if (fresh) { arsenal.cur = i; game.weaponT = 2.5; }
}

// Golpe con puños o bate: afecta a lo que haya delante
function meleeHit(w) {
  player.swingT = 0.32;
  const cs = Math.cos(player.a), sn = Math.sin(player.a), reach = w.reach * PXM + 7;
  let hit = false;
  for (const p of peds) {
    if (p.state === 'down') continue;
    const dx = p.x - player.x, dy = p.y - player.y, d = Math.hypot(dx, dy);
    if (d > reach || (dx * cs + dy * sn) / (d || 1) < 0.35) continue;
    p.hp -= w.dmg; hit = true;
    if (p.hp <= 0) knockPed(p, player.a, 110);
    else { p.x += cs * 6; p.y += sn * 6; if (p.cop) { if (player.wanted < 1) setWanted(1); } else scare(p, player.x, player.y); }
    crime(p.cop ? 3 : 1, p.x, p.y, p.cop);
  }
  for (const c of cars) {
    if (c === player.car || c.dead || !pointInCar(c, player.x + cs * reach * 0.8, player.y + sn * reach * 0.8, 2)) continue;
    if (w.id === 'bate') { damageCar(c, 7); spark(player.x + cs * reach, player.y + sn * reach); c.lastHit = 'player'; }
    hit = true;
  }
  if (hit) { Sfx.thump(); shake(1.5); } else Sfx.noise(0.08, 900, 'bandpass', 0.15);
}

function updateWeapons(dt, shoot, aim, punch) {
  player.fireCd -= dt; player.aimT -= dt; player.swingT = Math.max(0, (player.swingT || 0) - dt);
  player.aiming = aim;
  if (punch && player.fireCd <= 0) { player.fireCd = WEAPONS[0].cd; meleeHit(WEAPONS[0]); return; }
  if (!shoot || player.fireCd > 0) return;
  let w = weapon();
  if (!w.melee && arsenal.ammo[w.id] <= 0) { toast('Sin munición'); cycleWeapon(-1); w = weapon(); }
  player.fireCd = w.cd;
  if (w.melee) { meleeHit(w); return; }
  player.aimT = 0.5;
  const g = groundPx(player.x, player.y) + (player.z || 0);
  if (w.throw) { throwGrenade(player.x, player.y, player.a, g); if (!SETTINGS.infAmmo) arsenal.ammo.granada--; player.swingT = 0.32; return; }
  const sp = w.spread * (aim ? 0.4 : 1);
  const aimA = aimAssist(player.a);
  for (let k = 0; k < w.pellets; k++) fireBullet(player.x, player.y, aimA + rr(-sp, sp), 'player', w.life, w.dmg, k > 0);
  if (w.pellets > 1) { Sfx.noise(0.3, 700, 'lowpass', 0.8); shake(3); }
  if (!SETTINGS.infAmmo) arsenal.ammo[w.id]--;
  crime(1, player.x, player.y, copNear(player.x, player.y, 500));
}

// ---------------- Locales reales: pedir algo ----------------
const SHOP_MENU = {
  Bar: ['una caña y una tapa', 4, 30], Cafetería: ['un café con trenza de Huesca', 5, 35], Restaurante: ['el menú del día', 14, 100],
  'Comida rápida': ['una hamburguesa', 8, 55], Heladería: ['un helado', 3, 20], Panadería: ['una trenza de Huesca', 6, 40], Pastelería: ['un pastel ruso', 7, 45],
  Supermercado: ['un bocadillo de longaniza', 4, 35], Alimentación: ['un bocadillo de longaniza', 4, 35], Ultramarinos: ['un bocadillo de jamón', 5, 35],
  Frutería: ['una bolsa de melocotones', 3, 20], Carnicería: ['un bocadillo de longaniza', 4, 35], Vinos: ['un vino del Somontano', 6, 25],
  Farmacia: ['un botiquín', 25, 100], Hotel: ['una noche de descanso', 45, 100],
  Moda: ['ropa nueva (la Policía te reconoce menos)', 40, 0, 'ropa'], Peluquería: ['un corte de pelo', 12, 0, 'pelo'], Deportes: ['un bate de béisbol', 35, 0, 'bate'],
};
let shopCd = {};
function nearestShop() {
  if (!player.onFoot || player.dead || player.busted || typeof bizGrid === 'undefined') return null;
  const k0 = Math.floor(player.x / 800), k1 = Math.floor(player.y / 800);
  let best = null, bd = 4.2 * PXM;
  for (let j = k1 - 1; j <= k1 + 1; j++) for (let i = k0 - 1; i <= k0 + 1; i++) for (const bi of bizGrid.get(i + ',' + j) || []) {
    const b = business[bi];
    if (!SHOP_MENU[b.cat]) continue;
    const d = dist(b.x, b.y, player.x, player.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function buyAt(b) {
  const [item, price, hp, fx] = SHOP_MENU[b.cat];
  if ((shopCd[b.name] || 0) > game.time) { toast(b.name + ': vuelve dentro de un rato'); return; }
  if (player.money < price) { toast('No te llega: ' + item + ' cuesta ' + price + ' €'); return; }
  if (!fx && player.hp >= 100) { toast('No tienes hambre ahora'); return; }
  if (fx === 'bate' && arsenal.own.bate) { toast('Ya tienes un bate'); return; }
  player.money -= price; shopCd[b.name] = game.time + 25;
  if (hp) player.hp = Math.min(100, player.hp + hp);
  if (fx === 'ropa') { player.col = pick(SHIRT.filter((c) => c !== player.col)); if (player.wanted > 0) { player.wanted--; player.heat = WANT_HEAT[player.wanted]; } refreshPlayerLook(); }
  if (fx === 'pelo') { player.hair = pick(HAIR.filter((c) => c !== player.hair)); refreshPlayerLook(); }
  if (fx === 'bate') giveWeapon('bate', 0);
  Sfx.pickup();
  toast(b.name + ': ' + item + ' (−' + price + ' €)' + (hp ? ' · +' + Math.min(hp, 100) + ' salud' : ''));
}
function refreshPlayerLook() { if (typeof playerObj !== 'undefined' && playerObj) { scene.remove(playerObj.root); playerObj = null; } }

// Subir o bajar, o pedir si estás en la puerta de un local
function interact() {
  if (game.state === 'match') { humanPass(); return; }
  if (game.state !== 'play' || player.dead || player.busted) return;
  const fz = matchZone();
  if (player.onFoot && fz && inZone(player, fz)) { startMatch(); return; }
  const s = player.onFoot ? nearestShop() : null;
  if (s) {
    // si hay un vehículo justo al lado, tiene prioridad
    const veh = cars.some((c) => !c.dead && dist(c.x, c.y, player.x, player.y) < c.t.w / 2 + 14);
    if (!veh) { buyAt(s); return; }
  }
  enterExit();
}

// ---------------- Talleres y casa ----------------
function serviceZones(dt) {
  const P = player.car || player;
  let inT = null, inC = null;
  for (const z of ZONES) {
    if (!inZone(P, z)) continue;
    if (z.kind === 'taller' && player.car) inT = z;
    if (z.kind === 'casa') inC = z;
  }
  const c = player.car;
  if (inT && Math.abs(c.fwd) < 160 && !c.t.air) {
    if (!game.inTaller && (player.wanted > 0 || c.hp < c.t.hp)) {
      const free = mission && mission.def.id === 'concejal' && inT === ZONES[0];
      if (player.money >= 100 || free) {
        if (!free) player.money -= 100;
        player.wanted = 0; player.heat = 0; c.hp = c.t.hp; c.burn = 0;
        if (!free) c.col = pick(c.t.cols.length > 1 ? c.t.cols.filter((k) => k !== c.col) : c.t.cols);
        for (const o of cars) if (o.ai) o.ai.chase = false;
        toast(free ? inT.name + ': el dorado queda irreconocible' : inT.name + ': ¡como nuevo y sin estrellas! (−100 €)');
        Sfx.pickup();
      } else toast(inT.name + ' cuesta 100 €');
    }
    game.inTaller = true;
  } else game.inTaller = false;
  if (inC) {
    if (!game.inCasa) {
      if (player.wanted > 0) toast('Con la Policía detrás no puedes entrar en casa');
      else { player.hp = 100; save(); Sfx.pickup(); banner('Partida guardada', 'Casa de Nacho · salud al máximo'); }
    }
    game.inCasa = true;
  } else game.inCasa = false;
}

// Talleres en negocios reales de reparación de coches, la casa de Nacho y el helipuerto
function setupServices() {
  ZONES[0].kind = 'taller';
  // solo talleres mecánicos de verdad (en OSM la categoría también incluye tapicerías, fontanerías…)
  const tall = business.filter((b) => (b.cat === 'Taller' || b.cat === 'Concesionario') && /^Talleres (?!Eléc)|Taller Auto|Motor|Automo|Automóv|Chapist|Car Glass/i.test(b.name));
  const picked = [];
  for (const b of tall.sort((a, b2) => hash2(a.x | 0, 3) - hash2(b2.x | 0, 3))) {
    if (picked.length >= 4) break;
    if ([ZONES[0], ...picked].some((z) => dist(z.x, z.y, b.x, b.y) < 800 * PXM)) continue;
    if (dist(b.x, b.y, CITY.x, CITY.y) > 1700 * PXM) continue;
    const p = nearOpen(b.x + Math.cos(b.a) * 6 * PXM, b.y + Math.sin(b.a) * 6 * PXM, [ROAD, PARKING]);
    if (!p || dist(p.x, p.y, b.x, b.y) > 30 * PXM) continue;
    picked.push({ ...p, r: 9 * PXM, name: /^Taller/i.test(b.name) ? b.name : 'Taller ' + b.name, short: 'TALLER', fill: '#4d5258', stroke: '#ff5aa0', kind: 'taller' });
  }
  ZONES.push(...picked);
  // casa de Nacho: un portal del Casco Antiguo, cerca de la calle Cortes
  const home = nearOpen(CITY.x + 70 * PXM, CITY.y - 140 * PXM, [WALK, PLAZA]);
  PLACES.casa = home;
  ZONES.push({ ...home, r: 4 * PXM, name: 'Casa de Nacho', short: 'CASA', fill: '#2f5d8a', stroke: '#ffffff', kind: 'casa' });
  // helipuerto del Hospital San Jorge
  PLACES.helipuerto = nearOpen(PLACES.hospital.x + 40 * PXM, PLACES.hospital.y - 30 * PXM, [PARKING, GROUND, PLAZA, GRASS, PARK]);
  ZONES.push({ ...PLACES.helipuerto, r: 9 * PXM, name: 'Helipuerto', short: 'H', fill: '#3d4248', stroke: '#ffffff', kind: 'heli' });
}
let heliRespawn = 0;
function updateHeli(dt) {
  const h = cars.find((c) => c.type === 'heli');
  if (h && !h.dead) return;
  heliRespawn -= dt;
  if (h && h.dead && heliRespawn > 0) return;
  if (heliRespawn > 0) return;
  if (h) h.remove = true;
  const z = PLACES.helipuerto, c = makeCar('heli', z.x, z.y, -Math.PI / 2);
  c.keep = true; heliRespawn = 60;
}

// Armas y munición repartidas por la ciudad
function seedArsenal() {
  const add = (type, w, v, p, respawn) => p && pickups.push({ type, w, v, x: p.x, y: p.y, respawn: respawn || 120 });
  add('weapon', 'bate', 0, nearOpen(PLACES.alcoraz.x + 30 * PXM, PLACES.alcoraz.y + 10 * PXM, [WALK, PLAZA, PARKING]));
  add('weapon', 'escopeta', 24, nearOpen(PLACES.escondite.x - 20 * PXM, PLACES.escondite.y, [TRACK, FIELD, GRASS, ROAD]));
  add('weapon', 'escopeta', 16, nearOpen(PLACES.taller.x + 25 * PXM, PLACES.taller.y + 15 * PXM, [ROAD, PARKING, GROUND]));
  add('weapon', 'granada', 5, nearOpen(PLACES.servet.x - 40 * PXM, PLACES.servet.y + 30 * PXM, [WALK, PARK, PLAZA]));
  add('weapon', 'granada', 4, nearOpen(PLACES.estacion.x - 60 * PXM, PLACES.estacion.y + 40 * PXM, [WALK, PLAZA, PARKING]));
  for (let i = 0; i < 16; i++) { const p = randomTile([WALK, PLAZA]); add('ammo', 'pistola', 30, p, 90); }
}

// ---------------- Mando (Gamepad API, distribución de PlayStation) ----------------
const Pad = { active: false, lx: 0, ly: 0, rx: 0, ry: 0, r2: 0, l2: 0, b: [], prev: [] };
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null; for (const p of pads) if (p && p.connected) { gp = p; break; }
  Pad.prev = Pad.b;
  if (!gp) { Pad.active = false; Pad.b = []; return; }
  const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v);
  Pad.lx = dz(gp.axes[0] || 0); Pad.ly = dz(gp.axes[1] || 0); Pad.rx = dz(gp.axes[2] || 0); Pad.ry = dz(gp.axes[3] || 0);
  Pad.b = gp.buttons.map((b) => b.pressed);
  Pad.r2 = gp.buttons[7] ? gp.buttons[7].value : 0; Pad.l2 = gp.buttons[6] ? gp.buttons[6].value : 0;
  if (Pad.b.some(Boolean) || Pad.lx || Pad.ly || Pad.rx || Pad.ry) Pad.active = true;
}
const padHit = (i) => Pad.b[i] && !Pad.prev[i];
// ✕0 ○1 □2 △3 L1 4 R1 5 L2 6 R2 7 Create 8 Options 9 L3 10 R3 11
function padActions(dt) {
  if (!Pad.active) return;
  if (game.state === 'menu') { if (padHit(0) || padHit(9)) startGame(); return; }
  if (padHit(9)) togglePause();
  if (game.paused) { if (padHit(0)) togglePause(); return; }
  if (padHit(3)) interact();
  if (padHit(8)) game.bigMap = !game.bigMap;
  if (padHit(11)) cycleView();
  if (player.onFoot) { if (padHit(4)) cycleWeapon(-1); if (padHit(5)) cycleWeapon(1); }
  else if (padHit(4) || padHit(5)) nextRadio(padHit(4) ? -1 : 1);
  if (Pad.rx || Pad.ry) lookBy(Pad.rx * 900 * dt * SETTINGS.camSens / SETTINGS.sens, Pad.ry * 520 * dt * SETTINGS.camSens / SETTINGS.sens);
}

// ---------------- Vistas, radio y sirena ----------------
function cycleView() {
  if (player.car) { cam3.carView = ((cam3.carView || 0) + 1) % 3; toast(['Cámara cerca', 'Cámara lejos', 'Cámara del capó'][cam3.carView]); }
  else { cam3.footView = cam3.footView ? 0 : 1; toast(cam3.footView ? 'Primera persona' : 'Tercera persona'); }
}
function nextRadio(d) {
  if (!player.car || player.car.t.pedal) return;
  const i = RADIOS.indexOf(game.radio);
  game.radio = RADIOS[((i < 0 ? 0 : i) + d + RADIOS.length) % RADIOS.length]; game.radioT = 3;
}
function toggleSiren() {
  const c = player.car;
  if (!c || c.type !== 'policia') return;
  c.siren = !c.siren; toast(c.siren ? 'Sirena encendida: el tráfico se aparta' : 'Sirena apagada');
}

// ---------------- Menú: pestañas, misiones y ajustes ----------------
function setupMenu() {
  const $ = (id) => document.getElementById(id);
  for (const t of document.querySelectorAll('.tab')) t.addEventListener('click', () => {
    const open = t.getAttribute('aria-expanded') !== 'true';
    for (const o of document.querySelectorAll('.tab')) { o.setAttribute('aria-expanded', 'false'); $(o.dataset.p).hidden = true; }
    if (open) { t.setAttribute('aria-expanded', 'true'); $(t.dataset.p).hidden = false; }
  });
  $('mislist').innerHTML = MISSIONS.map((m, i) => '<li' + (i < story.next ? ' class="done"' : '') + '>' + m.title + '</li>').join('');
  for (const el of document.querySelectorAll('.settings')) buildSettings(el);
  applyControlsOpacity();
  const ng = $('newgame');
  if (story.next > 0 || player.money !== 200) { ng.hidden = false; $('play').textContent = 'Continuar'; }
  ng.addEventListener('click', () => {
    if (!confirm('¿Empezar de cero? Se borra la partida guardada.')) return;
    try { localStorage.removeItem('huesca-salvaje-2'); } catch (e) { }
    location.reload();
  });
}

// Ajustes: los mismos controles en el menú principal y en la pausa
const SETTING_DEFS = [
  ['q', 'Calidad gráfica', [['auto', 'Automática'], ['alta', 'Alta (sombras finas y posproceso)'], ['media', 'Media'], ['baja', 'Baja (rápida)']], 'reload'],
  ['sens', 'Sensibilidad del ratón', [0.3, 2.5, 0.1]],
  ['camSens', 'Sensibilidad de la cámara (táctil y mando)', [0.3, 2.5, 0.1]],
  ['invY', 'Invertir eje vertical', 'bool'],
  ['steer', 'Dirección de los vehículos', [['asistida', 'Asistida (se endereza)'], ['semi', 'Semiasistida (gira más)'], ['manual', 'Manual (sin ayudas)']]],
  ['aim', 'Apuntado', [['semi', 'Semiasistido'], ['auto', 'Automático'], ['manual', 'Manual']]],
  ['ctlOp', 'Opacidad de los controles táctiles', [['baja', 'Baja (casi invisibles)'], ['media', 'Media'], ['alta', 'Alta']]],
  ['vol', 'Volumen', [0, 1, 0.05]],
  ['alwaysDay', 'Siempre de día', 'bool'],
  ['noCops', 'Policía: no persigue (para pasear)', 'bool'],
  ['infAmmo', 'Munición ilimitada', 'bool'],
];
function buildSettings(root) {
  root.innerHTML = '';
  for (const [k, label, kind, extra] of SETTING_DEFS) {
    const lab = document.createElement('label'); lab.textContent = label + ' ';
    let inp;
    if (kind === 'bool') { inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!SETTINGS[k]; }
    else if (typeof kind[0] === 'number') { inp = document.createElement('input'); inp.type = 'range'; [inp.min, inp.max, inp.step] = kind; inp.value = SETTINGS[k]; }
    else { inp = document.createElement('select'); for (const [v, t] of kind) inp.add(new Option(t, v)); inp.value = SETTINGS[k]; }
    inp.dataset.k = k;
    inp.addEventListener(inp.type === 'range' ? 'input' : 'change', () => {
      SETTINGS[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : inp.value;
      saveSettings();
      for (const o of document.querySelectorAll('.settings [data-k="' + k + '"]')) if (o !== inp) { if (o.type === 'checkbox') o.checked = inp.checked; else o.value = inp.value; }
      if (k === 'vol' && Sfx.master && !Sfx.muted) Sfx.master.gain.value = 0.56 * SETTINGS.vol;
      if (k === 'ctlOp') applyControlsOpacity();
      if (k === 'noCops' && SETTINGS.noCops) { player.wanted = 0; player.heat = 0; for (const c of cars) if (c.ai) c.ai.chase = false; }
      if (extra === 'reload') for (const n of document.querySelectorAll('.s-note')) n.hidden = false;
    });
    lab.appendChild(inp); root.appendChild(lab);
  }
  const note = document.createElement('p'); note.className = 'note s-note'; note.hidden = true; note.textContent = 'La calidad nueva se aplica al recargar la página.'; root.appendChild(note);
  const row = document.createElement('label'); row.textContent = 'Partida guardada ';
  const del = document.createElement('button'); del.className = 'ghost'; del.textContent = 'Borrar'; del.style.cssText = 'font-size:14px;padding:6px 14px;min-height:36px';
  del.addEventListener('click', () => { if (!confirm('¿Borrar la partida guardada? Se empieza de cero.')) return; try { localStorage.removeItem('huesca-salvaje-2'); } catch (e) { } location.reload(); });
  row.appendChild(del); root.appendChild(row);
}
function applyControlsOpacity() { const t = document.getElementById('touch'); if (t) t.style.opacity = { baja: 0.3, media: 0.7, alta: 1 }[SETTINGS.ctlOp] || 0.7; }

// Pausa: mapa, ir a…, pantalla completa y ajustes
const GOTO = [['Estación', 'estacion'], ['Catedral', 'catedral'], ['Plaza López Allué', 'allue'], ['Plaza de Navarra', 'navarra'], ['Círculo Oscense', 'casino'], ['Parque Miguel Servet', 'servet'], ['Plaza de Toros', 'toros'], ['El Alcoraz', 'alcoraz'], ['Hospital San Jorge', 'hospital'], ['Comisaría', 'comisaria'], ['Casa de Nacho', 'casa']];
function setupPauseMenu() {
  const $ = (id) => document.getElementById(id);
  const list = $('goto-list');
  for (const [name, k] of GOTO) if (PLACES[k]) {
    const b = document.createElement('button'); b.textContent = name;
    b.addEventListener('click', () => goTo(k)); list.appendChild(b);
  }
  for (const z of ZONES) if (z.kind === 'taller') { const b = document.createElement('button'); b.textContent = z.name; b.addEventListener('click', () => goTo(z)); list.appendChild(b); }
  const toggle = (btn, panel) => btn.addEventListener('click', () => {
    const open = panel.hidden;
    for (const [b2, p2] of [[$('p-goto'), list], [$('p-sets'), $('pause-set')]]) { p2.hidden = true; b2.setAttribute('aria-expanded', 'false'); }
    panel.hidden = !open; btn.setAttribute('aria-expanded', String(open));
  });
  toggle($('p-goto'), list); toggle($('p-sets'), $('pause-set'));
  $('p-map').addEventListener('click', () => { togglePause(); if (game.state === 'play') game.bigMap = true; });
  $('p-full').addEventListener('click', () => {
    try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { toast('Este navegador no deja poner la pantalla completa'); }
  });
}
function goTo(k) {
  if (game.state !== 'play') { toast('Primero termina el partido'); return; }
  if (player.wanted > 0) { toast('Con la Policía detrás no puedes viajar'); return; }
  if (mission) { toast('No puedes viajar durante una misión'); return; }
  const p = typeof k === 'string' ? PLACES[k] : k;
  const q = nearOpen(p.x + 12, p.y + 12, player.car ? [ROAD, PARKING, PLAZA] : [WALK, PLAZA, ROAD, PARK]);
  if (player.car) { const c = player.car; c.x = q.x; c.y = q.y; c.vx = c.vy = c.fwd = 0; if (c.t.air) c.h3 = groundPx(q.x, q.y); }
  player.x = q.x; player.y = q.y;
  cam.x = q.x; cam.y = q.y;
  for (const c of cars) if (!c.keep && c !== player.car) c.remove = true;
  for (const pd of peds) pd.remove = true;
  for (let i = 0; i < 9; i++) updateChunks(q.x * M, q.y * M);
  togglePause();
  toast('Has llegado: ' + (typeof k === 'string' ? GOTO.find((g) => g[1] === k)[0] : k.name));
}

// Ayuda al apuntar: gira el disparo hacia el objetivo más cercano
function aimAssist(a) {
  if (SETTINGS.aim === 'manual') return a;
  const cone = SETTINGS.aim === 'auto' ? 1.0 : 0.22, range = (SETTINGS.aim === 'auto' ? 32 : 26) * PXM;
  let best = null, bs = 1e9;
  const cand = [];
  for (const p of peds) if (p.state !== 'down') cand.push(p);
  if (player.wanted > 0) for (const c of cars) if (c.driver === 'cop' && !c.dead) cand.push(c);
  for (const t of cand) {
    const dx = t.x - player.x, dy = t.y - player.y, d = Math.hypot(dx, dy);
    if (d > range || d < 4) continue;
    const da = Math.abs(angDiff(a, Math.atan2(dy, dx)));
    if (da > cone) continue;
    const sc = da * 60 + d * 0.02 - (t.cop ? 0.5 : 0);
    if (sc < bs) { bs = sc; best = t; }
  }
  if (!best) return a;
  const ta = Math.atan2(best.y - player.y, best.x - player.x);
  if (SETTINGS.aim === 'auto') player.a = ta;
  return ta;
}
