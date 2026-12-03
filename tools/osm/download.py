"""Descarga los datos de OpenStreetMap de Huesca por cuadrantes (API 0.6).

Los datos de OpenStreetMap están bajo licencia ODbL (© colaboradores de OpenStreetMap).
"""
import os
import subprocess
import sys
import time

S, W, N, E = 42.122, -0.438, 42.158, -0.385
OUT = os.path.join(os.path.dirname(__file__), 'raw')
os.makedirs(OUT, exist_ok=True)


def fetch(w, s, e, n, depth=0):
    name = os.path.join(OUT, f'{w:.4f}_{s:.4f}_{e:.4f}_{n:.4f}.osm')
    if os.path.exists(name) and os.path.getsize(name) > 1000:
        return
    url = f'https://api.openstreetmap.org/api/0.6/map?bbox={w:.5f},{s:.5f},{e:.5f},{n:.5f}'
    r = subprocess.run(['curl', '-s', '-m', '300', '-w', '%{http_code}', '-o', name + '.tmp', url], capture_output=True, text=True)
    code = r.stdout.strip()
    print(depth, code, url, flush=True)
    if code == '200':
        os.rename(name + '.tmp', name)
        time.sleep(1)
        return
    if os.path.exists(name + '.tmp'):
        os.remove(name + '.tmp')
    if code in ('400', '509', '000') and depth < 4:
        mx, my = (w + e) / 2, (s + n) / 2
        for a in [(w, s, mx, my), (mx, s, e, my), (w, my, mx, n), (mx, my, e, n)]:
            fetch(*a, depth=depth + 1)
        return
    sys.exit('fallo ' + code)


nx, ny = 5, 4
for j in range(ny):
    for i in range(nx):
        fetch(W + (E - W) * i / nx, S + (N - S) * j / ny, W + (E - W) * (i + 1) / nx, S + (N - S) * (j + 1) / ny)
print('hecho')
