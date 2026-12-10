// Historia: Nacho vuelve a Huesca después de tres años en Zaragoza
// Lugares reales de Huesca (posiciones sacadas de OpenStreetMap)
const story = { next: 0 };
let mission = null;
const PLACES = {};
const ZONES = [];
const OPEN = [WALK, PLAZA, ROAD, PARKING, GROUND];
function setupPlaces() {
  const at = (name, types) => nearOpen(poiPos(name).x, poiPos(name).y, types || OPEN);
  const m = (x, y) => ({ x: x * PXM, y: y * PXM });
  PLACES.catedral = poiPos('Iglesia Catedral de la Transfiguración del Señor');
  CITY = { x: PLACES.catedral.x, y: PLACES.catedral.y + 200 * PXM };
  PLACES.allue = at('Plaza de López Allué', [PLAZA, WALK]);
  PLACES.plazaCat = at('Plaza de la Catedral', [PLAZA, WALK, ROAD]);
  PLACES.navarra = at('Plaza de Navarra', [PLAZA, WALK, ROAD]);
  PLACES.olimpia = at('Teatro Olimpia', [WALK, PLAZA]);
  PLACES.casino = at('Edificio del Círculo Oscense', [WALK, PLAZA]);
  PLACES.estacion = at('Estación Intermodal de Huesca', [WALK, PLAZA, PARKING]);
  PLACES.hospital = at('Hospital San Jorge', [WALK, ROAD, PARKING]);
  PLACES.alcoraz = at('Estadio El Alcoraz', [WALK, ROAD, PARKING]);
  PLACES.servet = at('Parque Miguel Servet', [WALK, PARK, PLAZA]);
  PLACES.comisaria = at('Comisaría Provincial de Policía', [WALK, PLAZA]);
  PLACES.toros = poiPos('Plaza de Toros de Huesca');
  // Lugares inventados para el juego, en sitios reales
  PLACES.taller = nearOpen(1985 * PXM, 3035 * PXM, [ROAD, PARKING, GROUND]);   // zona de talleres de La Encarnación
  PLACES.escondite = nearOpen(4030 * PXM, 700 * PXM, [TRACK, FIELD, GRASS, ROAD]); // camino de Montearagón
  ZONES.length = 0;
  ZONES.push({ ...PLACES.taller, r: 13 * PXM, name: 'Taller Pinta y Pinta', short: 'PINTA Y PINTA', fill: '#5a5d63', stroke: '#f2c200' });
  ZONES.push({ ...PLACES.escondite, r: 16 * PXM, name: 'Masía del Saso', short: 'MASÍA', fill: '#a8734a', stroke: '#5b3a1e' });
  PLACES.race = HDATA.race.map(([x, y]) => nearOpen(x * PXM, y * PXM, [ROAD, PLAZA, WALK]));
}
const inZone = (p, z) => dist(p.x, p.y, z.x, z.y) < z.r;

const MISSIONS = [
  {
    id: 'trenzas', title: 'Trenzas calientes', giver: 'Tía Pilar', get at() { return PLACES.allue; }, reward: 500,
    intro: '¡Nacho! Tres años en Zaragoza y ni una llamada. Anda, reparte estas trenzas antes de que se enfríen: al Hospital, a la Estación y al Alcoraz.',
    start(m) {
      m.timer = 200;
      m.targets = [
        { ...PLACES.hospital, r: 60, label: 'Hospital San Jorge' },
        { ...PLACES.estacion, r: 60, label: 'Estación Intermodal' },
        { ...PLACES.alcoraz, r: 60, label: 'El Alcoraz' },
      ];
    },
    update(m) {
      for (const t of m.targets) if (!t.done && pIn(t)) { t.done = true; Sfx.pickup(); toast('Trenza entregada en ' + t.label); }
      const left = m.targets.filter((t) => !t.done).length;
      m.obj = 'Reparte las trenzas de Huesca · quedan ' + left;
      if (!left) return 'win';
    },
  },
  {
    id: 'coso', title: 'Vuelta al Coso', giver: 'Paco el Cierzo', get at() { return PLACES.navarra; }, reward: 800, needCar: true,
    intro: 'Dicen que conduces más rápido que el cierzo. Dos vueltas al Coso y la Ronda de Montearagón antes de que acabe el tiempo y los 800 pavos son tuyos.',
    start(m) {
      const lap = PLACES.race.slice();
      // empezar por el punto más cercano a la Plaza de Navarra
      let k0 = 0; lap.forEach((p, i) => { if (dist(p.x, p.y, PLACES.navarra.x, PLACES.navarra.y) < dist(lap[k0].x, lap[k0].y, PLACES.navarra.x, PLACES.navarra.y)) k0 = i; });
      const ord = lap.slice(k0 + 1).concat(lap.slice(0, k0 + 1));
      m.lapN = ord.length;
      m.cps = [...ord, ...ord].map((p) => ({ x: p.x, y: p.y, r: 22 * PXM }));
      m.i = 0; m.timer = 190;
      m.targets = [m.cps[0]];
    },
    update(m) {
      if (pIn(m.cps[m.i])) {
        m.i++; Sfx.tone(700 + m.i * 25, 0.12, 'triangle', 0.18);
        if (m.i >= m.cps.length) return 'win';
      }
      m.targets = [m.cps[m.i]];
      m.obj = 'Vuelta ' + Math.min(2, 1 + Math.floor(m.i / m.lapN)) + ' de 2 · punto ' + ((m.i % m.lapN) + 1) + ' de ' + m.lapN;
      if (player.onFoot) m.obj += ' · ¡sube a un coche!';
    },
  },
  {
    id: 'concejal', title: 'El coche del concejal', giver: 'El Chato', get at() { return PLACES.olimpia; }, reward: 1500,
    intro: 'El concejal de Urbanismo ha aparcado su deportivo dorado en la Plaza de la Catedral. Me lo llevas al taller Pinta y Pinta, en la zona de talleres de La Encarnación. Ni un rasguño.',
    start(m) {
      m.car = makeCar('deportivo', PLACES.plazaCat.x, PLACES.plazaCat.y, 0, '#d4af37');
      m.car.keep = true; m.car.hp = 140; m.timer = 0; m.phase = 0;
      m.targets = [{ x: m.car.x, y: m.car.y, r: 30, car: true }];
    },
    update(m) {
      if (m.car.dead || m.car.burn) return 'fail';
      if (player.car === m.car) {
        if (m.phase === 0) { m.phase = 1; setWanted(2); toast('¡Saltan las alarmas! La Policía te busca'); }
        const z = ZONES[0];
        m.targets = [{ x: z.x, y: z.y, r: z.r }];
        m.obj = 'Lleva el coche dorado al taller Pinta y Pinta';
        if (inZone(player.car, z)) return 'win';
      } else {
        m.targets = [{ x: m.car.x, y: m.car.y, r: 30, car: true }];
        m.obj = m.phase ? 'Vuelve al coche dorado' : 'Roba el coche dorado de la Plaza de la Catedral';
      }
    },
    cleanup(m) { if (m.car) m.car.keep = false; },
  },
  {
    id: 'albahaca', title: 'Albahaca de San Lorenzo', giver: 'Doña Encarna', get at() { return PLACES.servet; }, reward: 1000,
    intro: 'Que llegan las fiestas de San Lorenzo y no tengo albahaca para la peña. Tráeme seis ramitos de los que hay por la ciudad antes del chupinazo.',
    start(m) {
      m.timer = 300; m.targets = [];
      while (m.targets.length < 6) {
        const p = randomTile([WALK, PLAZA], (x, y) => m.targets.every((t) => dist(t.x, t.y, (x + 0.5) * T, (y + 0.5) * T) > 280 * PXM) && dist(player.x, player.y, (x + 0.5) * T, (y + 0.5) * T) > 150 * PXM, 1000 * PXM);
        m.targets.push({ ...p, r: 30, herb: true });
        if (m.targets.length > 5) break;
      }
    },
    update(m) {
      for (const t of m.targets) if (!t.done && pIn(t)) { t.done = true; Sfx.pickup(); toast('¡Ramito de albahaca!'); }
      const left = m.targets.filter((t) => !t.done).length;
      m.obj = 'Recoge albahaca para la peña · quedan ' + left;
      if (!left) return 'win';
    },
  },
  {
    id: 'casino', title: 'El gran golpe del Casino', giver: 'La Baronesa', get at() { return PLACES.casino; }, reward: 10000,
    intro: 'La caja fuerte del Casino guarda la recaudación de todas las fiestas. Entras, la vacías y huyes a la masía del Saso, por el camino de Montearagón. Habrá policía. Mucha.',
    start(m) {
      setWanted(4); toast('¡Alarma en el Casino! Cuatro estrellas');
      player.money += 0;
      const z = ZONES[1];
      m.targets = [{ x: z.x, y: z.y, r: z.r }];
      m.timer = 0;
    },
    update(m) {
      m.obj = 'Huye a la masía del Saso, camino de Montearagón';
      if (inZone(player.car || player, ZONES[1])) return 'win';
    },
  },
];

function pIn(t) { const P = player.car || player; return dist(P.x, P.y, t.x, t.y) < t.r; }

function updateMissions(dt) {
  if (player.dead || player.busted) return;
  if (!mission) {
    const def = MISSIONS[story.next];
    if (!def) return;
    const P = player.car || player;
    if (dist(P.x, P.y, def.at.x, def.at.y) < 40) {
      if (def.needCar && player.onFoot) { if (!game.hintCd) { toast('Necesitas un coche para esta misión'); game.hintCd = 3; } return; }
      mission = { def, timer: 0, targets: [], obj: '' };
      def.start(mission);
      dialog(def.giver, def.intro, 9);
      banner(def.title, 'Misión ' + (story.next + 1) + ' de ' + MISSIONS.length);
    }
    return;
  }
  const m = mission;
  if (m.timer > 0) { m.timer -= dt; if (m.timer <= 0) return endMission(false, '¡Se acabó el tiempo!'); }
  const r = m.def.update(m, dt);
  if (r === 'win') endMission(true);
  else if (r === 'fail') endMission(false, 'El coche dorado ha quedado para chatarra');
}

function endMission(win, why) {
  const m = mission; mission = null;
  if (m.def.cleanup) m.def.cleanup(m);
  if (win) {
    player.money += m.def.reward;
    story.next++;
    Sfx.win();
    banner('¡Misión superada!', '+' + fmtMoney(m.def.reward));
    if (m.def.id === 'casino') { player.wanted = 0; player.heat = 0; setTimeout(() => dialog('La Baronesa', 'Huesca es tuya, Nacho. Ahora disfruta: la ciudad entera es tu patio de recreo.', 9), 2500); }
    save();
  } else {
    Sfx.fail();
    banner('Misión fallida', why || '');
  }
}
function failMission(why) { if (mission) endMission(false, why); }

function save() {
  const d = { next: story.next, money: player.money, clock: game.clock, own: arsenal.own, ammo: arsenal.ammo };
  try { localStorage.setItem('huesca-salvaje-2', JSON.stringify(d)); } catch (e) { }
}
function load(data) {
  let d = data && data.next !== undefined ? data : null;
  if (!d) try { d = JSON.parse(localStorage.getItem('huesca-salvaje-2') || 'null'); } catch (e) { }
  if (d) {
    story.next = clamp(d.next | 0, 0, MISSIONS.length); player.money = Math.max(0, +d.money || 200);
    if (d.clock >= 0) game.clock = +d.clock % 1440;
    for (const w of WEAPONS) {
      if (d.own && d.own[w.id]) arsenal.own[w.id] = true;
      if (d.ammo && d.ammo[w.id] >= 0) arsenal.ammo[w.id] = Math.min(999, d.ammo[w.id] | 0);
    }
  }
}
