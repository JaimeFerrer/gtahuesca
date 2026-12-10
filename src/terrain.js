// Relieve real de Huesca: altura del suelo (en metros) en cualquier punto del mapa.
// Los datos vienen de src/huesca-terrain.js (malla de TERRAIN.step metros).
const TER = (() => {
  const bin = atob(TERRAIN.h), n = bin.length >> 1, h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) / 10;
  return { h, gw: TERRAIN.gw, gh: TERRAIN.gh, step: TERRAIN.step, base: TERRAIN.base };
})();
// Altura del suelo en metros (x este, z sur, en metros); fuera del mapa se prolonga el borde
function groundM(x, z) {
  const { h, gw, gh, step } = TER;
  let fx = x / step, fz = z / step;
  fx = fx < 0 ? 0 : fx > gw - 1.001 ? gw - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > gh - 1.001 ? gh - 1.001 : fz;
  const i = fx | 0, j = fz | 0, ax = fx - i, az = fz - j, k = j * gw + i;
  return (h[k] * (1 - ax) + h[k + 1] * ax) * (1 - az) + (h[k + gw] * (1 - ax) + h[k + gw + 1] * ax) * az;
}
// Lo mismo con coordenadas 2D del juego (píxeles)
function groundPx(x, y) { return groundM(x / PXM, y / PXM); }
// Pendiente (tanto por uno) en la dirección (cs, sn): positiva cuesta arriba
function slopeAt(x, y, cs, sn) {
  const d = 2 * PXM;
  return (groundPx(x + cs * d, y + sn * d) - groundPx(x - cs * d, y - sn * d)) / 4;
}
