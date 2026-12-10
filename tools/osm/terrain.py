"""Genera src/huesca-terrain.js con las alturas reales del terreno de Huesca.

Uso:  python3 tools/osm/terrain.py

Baja las teselas de elevación "Terrarium" (Mapzen / AWS Open Data: SRTM y otras
fuentes) que cubren el mapa, las remuestrea a una malla de STEP metros alineada
con el mundo del juego y las suaviza un poco para quitar el ruido del modelo.
"""
import base64
import io
import json
import math
import os
import urllib.request

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src', 'huesca-terrain.js')
CACHE = os.path.join(HERE, 'raw', 'terrain')
S, W, N, E = 42.122, -0.438, 42.158, -0.385   # igual que build.py
LAT0 = (S + N) / 2
MX = 111320 * math.cos(math.radians(LAT0))
MY = 110540
WM, HM = (E - W) * MX, (N - S) * MY
Z = 15
STEP = 10.0          # metros entre muestras
BLUR = 1.6           # suavizado (en muestras)
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'


def tile_xy(lat, lon):
    n = 2 ** Z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def get_tile(x, y):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f'{Z}_{x}_{y}.png')
    if not os.path.exists(p):
        req = urllib.request.Request(URL.format(z=Z, x=x, y=y), headers={'User-Agent': 'huesca-salvaje-terrain'})
        with urllib.request.urlopen(req, timeout=60) as r:
            open(p, 'wb').write(r.read())
    return Image.open(p).convert('RGB')


def blur(v, w, h, sigma):
    r = int(math.ceil(sigma * 3))
    k = [math.exp(-(i * i) / (2 * sigma * sigma)) for i in range(-r, r + 1)]
    t = sum(k); k = [x / t for x in k]
    tmp = [0.0] * (w * h)
    for y in range(h):
        row = v[y * w:(y + 1) * w]
        for x in range(w):
            tmp[y * w + x] = sum(k[i + r] * row[min(w - 1, max(0, x + i))] for i in range(-r, r + 1))
    out = [0.0] * (w * h)
    for y in range(h):
        for x in range(w):
            out[y * w + x] = sum(k[i + r] * tmp[min(h - 1, max(0, y + i)) * w + x] for i in range(-r, r + 1))
    return out


def main():
    x0, y0 = tile_xy(N, W)
    x1, y1 = tile_xy(S, E)
    tx0, ty0, tx1, ty1 = int(x0), int(y0), int(x1), int(y1)
    mosaic = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            mosaic.paste(get_tile(tx, ty), ((tx - tx0) * 256, (ty - ty0) * 256))
    px = mosaic.load()
    mw, mh = mosaic.size

    def elev(fx, fy):
        r, g, b = px[min(mw - 1, max(0, fx)), min(mh - 1, max(0, fy))]
        return r * 256 + g + b / 256 - 32768

    def sample(lat, lon):
        x, y = tile_xy(lat, lon)
        fx, fy = (x - tx0) * 256 - 0.5, (y - ty0) * 256 - 0.5
        ix, iy = math.floor(fx), math.floor(fy)
        ax, ay = fx - ix, fy - iy
        return (elev(ix, iy) * (1 - ax) * (1 - ay) + elev(ix + 1, iy) * ax * (1 - ay)
                + elev(ix, iy + 1) * (1 - ax) * ay + elev(ix + 1, iy + 1) * ax * ay)

    gw, gh = int(math.ceil(WM / STEP)) + 1, int(math.ceil(HM / STEP)) + 1
    vals = []
    for j in range(gh):
        lat = N - j * STEP / MY
        for i in range(gw):
            vals.append(sample(lat, W + i * STEP / MX))
    lo = min(vals)
    # suavizado gaussiano en una imagen de 32 bits (decímetros sobre el mínimo)
    sm = blur([v - lo for v in vals], gw, gh, BLUR)
    q = bytearray()
    for v in sm:
        d = max(0, min(65535, round(v * 10)))
        q += bytes((d & 255, d >> 8))
    data = {'step': STEP, 'gw': gw, 'gh': gh, 'base': round(lo, 1), 'h': base64.b64encode(bytes(q)).decode()}
    with open(OUT, 'w') as f:
        f.write('// Alturas del terreno (decímetros sobre "base", malla de %g m). Generado por tools/osm/terrain.py\n' % STEP)
        f.write('// Datos de elevación: Mapzen Terrarium / AWS Open Data (SRTM y otras fuentes).\n')
        f.write('const TERRAIN = ' + json.dumps(data) + ';\n')
    print('malla', gw, 'x', gh, 'base', round(lo, 1), 'm, desnivel', round(max(sm), 1), 'm ->', OUT)


if __name__ == '__main__':
    main()
