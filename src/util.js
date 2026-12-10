// Utilidades generales
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
// Aleatorio con semilla (para generar siempre la misma ciudad)
let _seed = 1;
function srand(s) { _seed = s % 2147483647; if (_seed <= 0) _seed += 2147483646; }
function rnd() { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; }
const R = Math.random;
const rr = (a, b) => a + R() * (b - a);
const pick = (arr) => arr[(R() * arr.length) | 0];
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fmtMoney(n) {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
}
// Ajustes guardados en este navegador (calidad, sensibilidad, volumen)
const SETTINGS = (() => {
  const d = { q: 'auto', sens: 1, camSens: 1, invY: false, steer: 'asistida', ctlOp: 'media', alwaysDay: false, noCops: false, infAmmo: false, aim: 'semi', vol: 0.8 };
  try { Object.assign(d, JSON.parse(localStorage.getItem('huesca-salvaje-ajustes') || '{}')); } catch (e) { }
  return d;
})();
function saveSettings() { try { localStorage.setItem('huesca-salvaje-ajustes', JSON.stringify(SETTINGS)); } catch (e) { } }
