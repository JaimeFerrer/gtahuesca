// Historia: Nacho vuelve a Huesca después de tres años en Zaragoza
const tp = (x, y) => ({ x: x * T, y: y * T });
const story = { next: 0 };
let mission = null;

const MISSIONS = [
  {
    id: 'trenzas', title: 'Trenzas calientes', giver: 'Tía Pilar', at: tp(61.5, 56), reward: 500,
    intro: '¡Nacho! Tres años en Zaragoza y ni una llamada. Anda, reparte estas trenzas antes de que se enfríen: al Hospital, a la Estación y al Alcoraz.',
    start(m) {
      m.timer = 200;
      m.targets = [
        { ...tp(25.5, 28.6), r: 46, label: 'Hospital San Jorge' },
        { ...tp(61, 73.5), r: 46, label: 'Estación' },
        { ...tp(20, 85.6), r: 46, label: 'El Alcoraz' },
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
    id: 'coso', title: 'Vuelta al Coso', giver: 'Paco el Cierzo', at: tp(61.5, 67), reward: 800, needCar: true,
    intro: 'Dicen que conduces más rápido que el cierzo. Dos vueltas al Coso en menos de un minuto y los 800 pavos son tuyos.',
    start(m) {
      const N = 38 * T + 20, E = 68 * T - 20, S = 62 * T - 20, W = 42 * T + 20;
      const lap = [[44 * T, N], [55 * T, N], [66 * T, N], [E, 40 * T], [E, 50 * T], [E, 60 * T], [66 * T, S], [55 * T, S], [44 * T, S], [W, 60 * T], [W, 50 * T], [W, 40 * T]];
      m.cps = [...lap, ...lap, lap[0]].map(([x, y]) => ({ x, y, r: 62 }));
      m.i = 0; m.timer = 62;
      m.targets = [m.cps[0]];
    },
    update(m) {
      if (pIn(m.cps[m.i])) {
        m.i++; Sfx.tone(700 + m.i * 25, 0.12, 'triangle', 0.18);
        if (m.i >= m.cps.length) return 'win';
      }
      m.targets = [m.cps[m.i]];
      m.obj = 'Vuelta ' + Math.min(2, 1 + Math.floor(m.i / 12)) + ' de 2 · punto ' + ((m.i % 12) + 1) + ' de 12';
      if (player.onFoot) m.obj += ' · ¡sube a un coche!';
    },
  },
  {
    id: 'concejal', title: 'El coche del concejal', giver: 'El Chato', at: tp(48, 63.5), reward: 1500,
    intro: 'El concejal de Urbanismo ha aparcado su deportivo dorado en la Plaza de la Catedral. Me lo llevas al taller Pinta y Pinta, en la Avenida de la Paz. Ni un rasguño.',
    start(m) {
      m.car = makeCar('deportivo', 56 * T, 44 * T, 0, '#d4af37');
      m.car.keep = true; m.car.hp = 140; m.timer = 0; m.phase = 0;
      m.targets = [{ x: m.car.x, y: m.car.y, r: 30, car: true }];
    },
    update(m) {
      if (m.car.dead || m.car.burn) return 'fail';
      if (player.car === m.car) {
        if (m.phase === 0) { m.phase = 1; setWanted(2); toast('¡Saltan las alarmas! La Policía te busca'); }
        const z = LM.taller;
        m.targets = [{ x: (z.x + 2.5) * T, y: (z.y + 2.5) * T, r: 70 }];
        m.obj = 'Lleva el coche dorado al taller Pinta y Pinta';
        if (inRect(player.car, z)) return 'win';
      } else {
        m.targets = [{ x: m.car.x, y: m.car.y, r: 30, car: true }];
        m.obj = m.phase ? 'Vuelve al coche dorado' : 'Roba el coche dorado de la Plaza de la Catedral';
      }
    },
    cleanup(m) { if (m.car) m.car.keep = false; },
  },
  {
    id: 'albahaca', title: 'Albahaca de San Lorenzo', giver: 'Doña Encarna', at: tp(30, 65.5), reward: 1000,
    intro: 'Que llegan las fiestas de San Lorenzo y no tengo albahaca para la peña. Tráeme seis ramitos de los que hay por la ciudad antes del chupinazo.',
    start(m) {
      m.timer = 190; m.targets = [];
      while (m.targets.length < 6) {
        const p = randomTile([WALK, PLAZA], (x, y) => m.targets.every((t) => dist(t.x, t.y, (x + 0.5) * T, (y + 0.5) * T) > 18 * T) && dist(player.x, player.y, (x + 0.5) * T, (y + 0.5) * T) > 8 * T);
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
    id: 'casino', title: 'El gran golpe del Casino', giver: 'La Baronesa', at: tp(61.5, 36.6), reward: 10000,
    intro: 'La caja fuerte del Casino guarda la recaudación de todas las fiestas. Entras, la vacías y huyes a la masía de Montearagón. Habrá policía. Mucha.',
    start(m) {
      setWanted(4); toast('¡Alarma en el Casino! Cuatro estrellas');
      player.money += 0;
      const z = LM.escondite;
      m.targets = [{ x: (z.x + 2.5) * T, y: (z.y + 2) * T, r: 80 }];
      m.timer = 0;
    },
    update(m) {
      m.obj = 'Huye a la masía junto al Castillo de Montearagón';
      if (inRect(player.car || player, LM.escondite)) return 'win';
    },
  },
];

function pIn(t) { const P = player.car || player; return dist(P.x, P.y, t.x, t.y) < t.r; }
function inRect(p, z) { return p.x > z.x * T && p.x < (z.x + z.w) * T && p.y > z.y * T && p.y < (z.y + z.h) * T; }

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
  try { localStorage.setItem('huesca-salvaje', JSON.stringify({ next: story.next, money: player.money })); } catch (e) { }
}
function load(data) {
  let d = data && data.next !== undefined ? data : null;
  if (!d) try { d = JSON.parse(localStorage.getItem('huesca-salvaje') || 'null'); } catch (e) { }
  if (d) { story.next = clamp(d.next | 0, 0, MISSIONS.length); player.money = Math.max(0, +d.money || 200); }
}
