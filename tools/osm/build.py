"""Convierte los datos de OpenStreetMap de Huesca (raw/*.osm) en src/huesca-data.js.

Uso:  python3 tools/osm/download.py   (una vez, descarga raw/)
      python3 tools/osm/build.py

Datos © colaboradores de OpenStreetMap, licencia ODbL.
"""
import base64
import glob
import json
import math
import os
import random
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src', 'huesca-data.js')
S, W, N, E = 42.122, -0.438, 42.158, -0.385
LAT0 = (S + N) / 2
MX = 111320 * math.cos(math.radians(LAT0))
MY = 110540
WM = (E - W) * MX          # ancho del mundo en metros
HM = (N - S) * MY          # alto del mundo en metros
CELL = 2.0                 # metros por casilla de colisión
GW, GH = int(math.ceil(WM / CELL)), int(math.ceil(HM / CELL))
Q = 2                      # cuantización de coordenadas: 0,5 m
CENTER = None

# Tipos de casilla (deben coincidir con src/map.js)
GRASS, ROAD, WALK, BLD, WATER, PARK, PLAZA, PITCH, GROUND, FIELD, PARKING, TRACK, FENCE, RAIL = range(14)


def proj(lat, lon):
    return ((lon - W) * MX, (N - lat) * MY)


# ---------------- Lectura ----------------
nodes, ways, rels = {}, {}, {}
for f in sorted(glob.glob(os.path.join(HERE, 'raw', '*.osm'))):
    for ev, el in ET.iterparse(f):
        if el.tag == 'node':
            tags = {t.get('k'): t.get('v') for t in el.findall('tag')}
            nodes[el.get('id')] = (proj(float(el.get('lat')), float(el.get('lon'))), tags)
            el.clear()
        elif el.tag == 'way':
            ways[el.get('id')] = ([n.get('ref') for n in el.findall('nd')], {t.get('k'): t.get('v') for t in el.findall('tag')})
            el.clear()
        elif el.tag == 'relation':
            rels[el.get('id')] = ([(m.get('type'), m.get('ref'), m.get('role')) for m in el.findall('member')], {t.get('k'): t.get('v') for t in el.findall('tag')})
            el.clear()
print('nodos', len(nodes), 'vías', len(ways), 'relaciones', len(rels))


def way_pts(nds):
    return [nodes[n][0] for n in nds if n in nodes]


def rings_from_rel(members):
    """Une las vías 'outer' de un multipolígono en anillos cerrados."""
    segs = [list(ways[r][0]) for t, r, role in members if t == 'way' and r in ways and role in ('outer', '')]
    rings = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == cur[-1]: cur += s[1:]
                elif s[-1] == cur[-1]: cur += s[::-1][1:]
                elif s[-1] == cur[0]: cur = s[:-1] + cur
                elif s[0] == cur[0]: cur = s[::-1][:-1] + cur
                else: continue
                segs.pop(i); changed = True; break
        if len(cur) >= 4: rings.append(cur)
    return rings


def dp(pts, eps):
    if len(pts) < 3: return pts
    ax, ay = pts[0]; bx, by = pts[-1]
    dx, dy = bx - ax, by - ay
    L = math.hypot(dx, dy)
    best, bi = -1, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = abs(dy * px - dx * py + bx * ay - by * ax) / L if L > 1e-9 else math.hypot(px - ax, py - ay)
        if d > best: best, bi = d, i
    if best > eps:
        return dp(pts[:bi + 1], eps)[:-1] + dp(pts[bi:], eps)
    return [pts[0], pts[-1]]


def simplify_ring(pts, eps):
    if len(pts) < 5: return pts
    # partir el anillo por el punto más lejano al inicio para que DP funcione
    far = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    a = dp(pts[:far + 1], eps); b = dp(pts[far:], eps)
    return a[:-1] + b


def inside_bbox(pts, m=50):
    return any(-m < x < WM + m and -m < y < HM + m for x, y in pts)


def enc(pts):
    out, px, py = [], 0, 0
    for i, (x, y) in enumerate(pts):
        qx, qy = int(round(x * Q)), int(round(y * Q))
        if i == 0: out += [qx, qy]
        else: out += [qx - px, qy - py]
        px, py = qx, qy
    return out


# ---------------- Clasificación ----------------
ROAD_CLS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'link', 'track', 'pedestrian', 'footway', 'cycleway', 'path', 'steps']
WIDTH = {'motorway': 12, 'trunk': 10.5, 'primary': 10, 'secondary': 9, 'tertiary': 8, 'unclassified': 6.5, 'residential': 6.5, 'living_street': 5, 'service': 4.5, 'link': 6.5, 'track': 3.5, 'pedestrian': 5, 'footway': 2.4, 'cycleway': 2.4, 'path': 2, 'steps': 2.4}
DRIVE = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'link'}
SIDEWALK = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'link'}

AREA_TYPES = ['urban', 'park', 'grass', 'forest', 'farmland', 'orchard', 'scrub', 'water', 'pitch', 'ground', 'parking', 'plaza', 'cemetery', 'pool', 'track']
AREA_TILE = {'urban': GROUND, 'park': PARK, 'grass': PARK, 'forest': PARK, 'farmland': FIELD, 'orchard': FIELD, 'scrub': FIELD, 'water': WATER, 'pitch': PITCH, 'ground': GROUND, 'parking': PARKING, 'plaza': PLAZA, 'cemetery': PARK, 'pool': WATER, 'track': PITCH}
AREA_ORDER = ['urban', 'farmland', 'orchard', 'scrub', 'ground', 'forest', 'grass', 'cemetery', 'park', 'parking', 'pitch', 'track', 'plaza', 'water', 'pool']


def area_type(t):
    lu, le, na, am, hw = t.get('landuse'), t.get('leisure'), t.get('natural'), t.get('amenity'), t.get('highway')
    if na == 'water' or t.get('waterway') == 'riverbank' or lu in ('reservoir', 'basin'): return 'water'
    if le == 'swimming_pool': return 'pool'
    if le in ('park', 'garden', 'playground', 'dog_park', 'common') or lu in ('village_green', 'recreation_ground'): return 'park'
    if lu in ('grass', 'meadow') or na in ('grassland',): return 'grass'
    if lu in ('forest',) or na in ('wood', 'tree_row'): return 'forest'
    if lu in ('farmland', 'allotments', 'farmyard', 'greenfield'): return 'farmland'
    if lu in ('orchard', 'vineyard'): return 'orchard'
    if na in ('heath', 'scrub', 'sand') or lu == 'brownfield': return 'scrub'
    if le in ('pitch', 'stadium'): return 'pitch'
    if le == 'track': return 'track'
    if lu == 'cemetery' or am == 'grave_yard': return 'cemetery'
    if am == 'parking': return 'parking'
    if (hw == 'pedestrian' and t.get('area') == 'yes') or t.get('place') == 'square' or (hw == 'pedestrian' and t.get('type') == 'multipolygon'): return 'plaza'
    if lu in ('industrial', 'retail', 'railway', 'construction', 'commercial') or am in ('school', 'fuel'): return 'ground'
    if lu in ('residential',): return 'urban'
    return None


BLD_KINDS = ['house', 'church', 'hospital', 'police', 'school', 'industrial', 'public', 'station', 'sport', 'bull']


def bld_height(t):
    # Altura en decímetros (0 = desconocida, el juego la estima)
    try:
        if 'height' in t: return max(25, min(900, round(float(t['height'].replace(',', '.').split()[0].rstrip('m')) * 10)))
        if 'building:levels' in t: return max(25, min(900, round((float(t['building:levels'].replace(',', '.').split(';')[0]) * 3.1 + 1) * 10)))
    except ValueError: pass
    return 0


def bld_kind(t):
    b, am, nm = t.get('building', ''), t.get('amenity', ''), t.get('name', '')
    if 'Toros' in nm: return 'bull'
    if b in ('church', 'cathedral', 'chapel', 'monastery') or am in ('place_of_worship', 'monastery') or 'Iglesia' in nm or 'Catedral' in nm or 'Basílica' in nm: return 'church'
    if b == 'hospital' or am == 'hospital' or 'Hospital' in nm: return 'hospital'
    if am == 'police' or 'Policía' in nm or 'Comisaría' in nm: return 'police'
    if b in ('school', 'university', 'college', 'kindergarten') or am in ('school', 'university', 'college'): return 'school'
    if b in ('industrial', 'warehouse', 'hangar', 'farm_auxiliary', 'barn', 'garage', 'garages', 'shed', 'storage_tank'): return 'industrial'
    if b in ('train_station', 'transportation') or 'Estación' in nm: return 'station'
    if b in ('sports_hall', 'stadium', 'grandstand', 'sports_centre') or 'Estadio' in nm or 'Pabellón' in nm: return 'sport'
    if b in ('public', 'civic', 'government', 'office', 'commercial', 'retail', 'hotel') or nm: return 'public'
    return 'house'


roads, areas, blds, wlines, rails, pois = [], [], [], [], [], []
# Barreras: 0 valla, 1 muro, 2 muralla, 3 seto, 4 valla metálica (vías y pistas deportivas)
FENCE_T = {'fence': 0, 'wall': 1, 'city_wall': 2, 'hedge': 3}
fences, rail_all, rail_areas, pitch_rings, gates, bizraw, bld_rings = [], [], [], [], [], [], []
# Negocios: categoría -> rótulo
BIZ = {'bar': 'Bar', 'pub': 'Bar', 'cafe': 'Cafetería', 'restaurant': 'Restaurante', 'fast_food': 'Comida rápida', 'ice_cream': 'Heladería',
       'bakery': 'Panadería', 'pastry': 'Pastelería', 'confectionery': 'Pastelería', 'pharmacy': 'Farmacia', 'bank': 'Banco', 'clothes': 'Moda', 'shoes': 'Zapatería',
       'hairdresser': 'Peluquería', 'beauty': 'Estética', 'supermarket': 'Supermercado', 'convenience': 'Alimentación', 'greengrocer': 'Frutería',
       'butcher': 'Carnicería', 'tobacco': 'Estanco', 'jewelry': 'Joyería', 'optician': 'Óptica', 'electronics': 'Electrónica', 'mobile_phone': 'Telefonía',
       'furniture': 'Muebles', 'car_repair': 'Taller', 'car': 'Concesionario', 'books': 'Librería', 'stationery': 'Papelería', 'florist': 'Floristería',
       'hardware': 'Ferretería', 'sports': 'Deportes', 'toys': 'Juguetería', 'gift': 'Regalos', 'travel_agency': 'Viajes', 'estate_agent': 'Inmobiliaria',
       'hotel': 'Hotel', 'office': 'Oficina', 'kiosk': 'Quiosco', 'wine': 'Vinos', 'deli': 'Ultramarinos', 'pet': 'Mascotas', 'dry_cleaning': 'Tintorería',
       'laundry': 'Lavandería', 'bicycle': 'Bicicletas', 'computer': 'Informática', 'music': 'Música', 'cosmetics': 'Perfumería', 'perfumery': 'Perfumería',
       'variety_store': 'Bazar', 'dentist': 'Dentista', 'clinic': 'Clínica', 'veterinary': 'Veterinario', 'post_office': 'Correos', 'nightclub': 'Discoteca',
       'cinema': 'Cine', 'fuel': 'Gasolinera', 'department_store': 'Grandes almacenes', 'mall': 'Centro comercial', 'tattoo': 'Tatuajes', 'photo': 'Fotografía'}
BIZ_AMEN = {'bar', 'pub', 'cafe', 'restaurant', 'fast_food', 'ice_cream', 'pharmacy', 'bank', 'dentist', 'clinic', 'veterinary', 'post_office', 'nightclub', 'cinema', 'fuel'}
BIZ_CATS = sorted(set(BIZ.values()) | {'Tienda'})


def biz_cat(t):
    if t.get('amenity') in BIZ_AMEN: return BIZ[t['amenity']]
    if t.get('tourism') in ('hotel', 'hostel', 'guest_house'): return 'Hotel'
    if 'shop' in t: return BIZ.get(t['shop'], 'Tienda')
    if 'office' in t: return BIZ.get(t['office'], 'Oficina')
    if 'craft' in t: return BIZ.get(t['craft'], 'Taller')
    return None
names, name_idx = [], {}


def nid(n):
    if not n: return -1
    if n not in name_idx: name_idx[n] = len(names); names.append(n)
    return name_idx[n]


def centroid(pts):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return sum(xs) / len(xs), sum(ys) / len(ys)


def add_poi(t, pts):
    nm = t.get('name')
    if not nm or not pts: return
    if not (area_type(t) == 'plaza' or t.get('building') or t.get('amenity') in ('hospital', 'police', 'place_of_worship', 'theatre', 'townhall', 'university', 'bus_station', 'school', 'marketplace') or t.get('leisure') in ('park', 'stadium') or t.get('place') == 'square' or (t.get('highway') == 'pedestrian' and t.get('area') == 'yes') or t.get('tourism') in ('museum', 'attraction') or t.get('historic')):
        return
    cx, cy = centroid(pts)
    if 0 < cx < WM and 0 < cy < HM:
        pois.append([nm, round(cx, 1), round(cy, 1), bld_kind(t) if t.get('building') else (area_type(t) or 'poi')])


# Vías
for wid, (nds, t) in ways.items():
    pts = way_pts(nds)
    if len(pts) < 2 or not inside_bbox(pts): continue
    closed = nds[0] == nds[-1] and len(nds) >= 4
    if 'building' in t and closed:
        if t['building'] in ('roof', 'carport', 'no', 'construction', 'ruins'): continue
        ring = simplify_ring(pts[:-1], 0.35)
        if len(ring) >= 3: blds.append([BLD_KINDS.index(bld_kind(t)), bld_height(t)] + enc(ring)); bld_rings.append(ring)
        if t.get('name') and biz_cat(t): bizraw.append((t['name'], biz_cat(t), centroid(pts)))
        add_poi(t, pts); continue
    bt = 'city_wall' if (t.get('barrier') == 'city_wall' or t.get('historic') == 'city_walls') else t.get('barrier')
    if bt in FENCE_T: fences.append([FENCE_T[bt], pts]); continue
    if t.get('name') and biz_cat(t) and closed: bizraw.append((t['name'], biz_cat(t), centroid(pts)))
    hw = t.get('highway')
    if hw and not (closed and t.get('area') == 'yes'):
        cls = 'link' if hw.endswith('_link') else hw
        if cls in ROAD_CLS and t.get('access') != 'private' and t.get('tunnel') not in ('yes',):
            w = WIDTH[cls]
            try:
                if 'width' in t: w = max(2, min(20, float(t['width'].replace(',', '.').split()[0])))
                elif 'lanes' in t and cls in DRIVE: w = max(w * 0.8, int(t['lanes']) * 3.2 + 1)
            except ValueError: pass
            oneway = t.get('oneway') in ('yes', '1', 'true') or (t.get('junction') == 'roundabout') or cls == 'motorway'
            if t.get('oneway') == '-1': oneway = True; nds = nds[::-1]; pts = pts[::-1]
            if oneway and cls in DRIVE and 'width' not in t and 'lanes' not in t: w *= 0.8
            roads.append({'cls': cls, 'name': t.get('name') or t.get('ref') or '', 'w': w, 'oneway': oneway, 'bridge': t.get('bridge') == 'yes', 'nds': nds, 'pts': pts})
        continue
    if t.get('waterway') in ('river', 'stream', 'canal', 'ditch', 'drain'):
        ww = {'river': 9, 'canal': 5, 'stream': 3}.get(t['waterway'], 1.2)
        wlines.append((ww, pts)); continue
    if t.get('railway') == 'rail': rail_all.append(pts)
    if t.get('landuse') == 'railway' and closed: rail_areas.append(pts[:-1])
    if t.get('leisure') == 'pitch' and closed and t.get('sport') not in ('boules', 'petanque') and abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:]))) / 2 > 250:
        pitch_rings.append(pts[:-1])
    if t.get('railway') == 'rail' and t.get('service') not in ('yard',):
        rails.append(pts); continue
    at = area_type(t)
    if at and closed:
        ring = simplify_ring(pts[:-1], 0.8)
        if len(ring) >= 3: areas.append((at, ring))
        add_poi(t, pts)

# Relaciones multipolígono
for rid, (mem, t) in rels.items():
    if t.get('type') not in ('multipolygon', 'building'): continue
    if t.get('type') == 'building':
        continue
    for r in rings_from_rel(mem):
        pts = way_pts(r)
        if len(pts) < 4 or not inside_bbox(pts): continue
        if 'building' in t:
            ring = simplify_ring(pts[:-1], 0.35)
            blds.append([BLD_KINDS.index(bld_kind(t)), bld_height(t)] + enc(ring)); bld_rings.append(ring); add_poi(t, pts)
        else:
            at = area_type(t)
            if at:
                areas.append((at, simplify_ring(pts[:-1], 0.8))); add_poi(t, pts)

# Plaza de toros (relación con nombre que puede no ser multipolígono de edificio)
for rid, (mem, t) in rels.items():
    nm = t.get('name', '')
    if t.get('type') != 'multipolygon' and nm in ('Estadio El Alcoraz', 'Plaza de Toros de Huesca', 'Hospital San Jorge', 'Estación Intermodal de Huesca', 'Edificio del Círculo Oscense', 'Comisaría Provincial de Policía', 'Parque Miguel Servet'):
        pts = []
        for typ, ref, role in mem:
            if typ == 'way' and ref in ways: pts += way_pts(ways[ref][0])
            elif typ == 'node' and ref in nodes: pts.append(nodes[ref][0])
        if pts:
            cx, cy = centroid(pts)
            pois.append([nm, round(cx, 1), round(cy, 1), 'site'])

for nid_, ((x, y), t) in nodes.items():
    if t and t.get('name') and (t.get('amenity') in ('hospital', 'police', 'theatre', 'townhall', 'bus_station') or t.get('tourism') in ('museum', 'attraction') or t.get('historic') in ('monument',)):
        if 0 < x < WM and 0 < y < HM: pois.append([t['name'], round(x, 1), round(y, 1), 'poi'])

for nid_, ((x, y), t) in nodes.items():
    if not t: continue
    if t.get('barrier') == 'gate' or t.get('entrance'): gates.append((x, y))
    if t.get('name') and biz_cat(t) and 0 < x < WM and 0 < y < HM: bizraw.append((t['name'], biz_cat(t), (x, y)))

places = [[t['name'], round(x, 1), round(y, 1)] for (x, y), t in nodes.values() if t and t.get('place') in ('suburb', 'neighbourhood', 'quarter') and t.get('name')]
trees = [(x, y) for (x, y), t in nodes.values() if t and t.get('natural') == 'tree' and 0 < x < WM and 0 < y < HM]
cat = [p for p in pois if 'Catedral' in p[0]]
CENTER = (cat[0][1], cat[0][2]) if cat else (WM / 2, HM / 2)
print('carreteras', len(roads), 'edificios', len(blds), 'áreas', len(areas), 'agua', len(wlines), 'pois', len(pois), 'árboles', len(trees))

# ---------------- Grafo de tráfico ----------------
use = defaultdict(int)
for r in roads:
    if r['cls'] in DRIVE:
        for n in r['nds']: use[n] += 1
gnodes, gidx, edges = [], {}, []


def gnode(n):
    if n not in gidx:
        gidx[n] = len(gnodes); gnodes.append(nodes[n][0])
    return gidx[n]


for r in roads:
    if r['cls'] not in DRIVE: continue
    nds = [n for n in r['nds'] if n in nodes]
    # puntos clave: cruces, extremos y puntos de forma simplificados
    keep = {0, len(nds) - 1} | {i for i, n in enumerate(nds) if use[n] > 1}
    pts = [nodes[n][0] for n in nds]
    idxs = sorted(keep)
    for a, b in zip(idxs, idxs[1:]):
        seg = list(range(a, b + 1))
        simp = dp([(pts[i][0], pts[i][1], i) for i in seg], 1.0) if False else None
        # DP con índices
        def dpi(lo, hi):
            ax, ay = pts[lo]; bx, by = pts[hi]
            dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy)
            best, bi = -1, lo
            for i in range(lo + 1, hi):
                px, py = pts[i]
                d = abs(dy * px - dx * py + bx * ay - by * ax) / L if L > 1e-9 else math.hypot(px - ax, py - ay)
                if d > best: best, bi = d, i
            return dpi(lo, bi)[:-1] + dpi(bi, hi) if best > 1.2 else [lo, hi]
        chain = dpi(a, b)
        for i, j in zip(chain, chain[1:]):
            A, B = gnode(nds[i]), gnode(nds[j])
            if A == B: continue
            ci = ROAD_CLS.index(r['cls'])
            w10 = int(round(r['w'] * 10))
            edges.append((A, B, w10, 1 if r['oneway'] else 0, ci, nid(r['name'])))
            if not r['oneway']: edges.append((B, A, w10, 0, ci, nid(r['name'])))

# Quitar aristas fuera del mapa y quedarse con la mayor componente fuertemente conexa
inb = [(-20 < x < WM + 20 and -20 < y < HM + 20) for x, y in gnodes]
edges = [e for e in edges if inb[e[0]] and inb[e[1]]]
out = defaultdict(list); rin = defaultdict(list)
for k, e in enumerate(edges): out[e[0]].append(e[1]); rin[e[1]].append(e[0])
sys.setrecursionlimit(100000)
order, seen = [], set()
for s in range(len(gnodes)):
    if s in seen: continue
    stack = [(s, iter(out[s]))]; seen.add(s)
    while stack:
        v, it = stack[-1]
        nxt = next(it, None)
        if nxt is None: stack.pop(); order.append(v)
        elif nxt not in seen: seen.add(nxt); stack.append((nxt, iter(out[nxt])))
comp = {}
for s in reversed(order):
    if s in comp: continue
    comp[s] = s; st = [s]
    while st:
        v = st.pop()
        for u in rin[v]:
            if u not in comp: comp[u] = s; st.append(u)
sizes = defaultdict(int)
for v, c in comp.items(): sizes[c] += 1
big = max(sizes, key=sizes.get)
edges = [e for e in edges if comp.get(e[0]) == big and comp.get(e[1]) == big]
used = sorted({e[0] for e in edges} | {e[1] for e in edges})
remap = {v: i for i, v in enumerate(used)}
gn_out = []
for v in used: gn_out += [int(round(gnodes[v][0] * Q)), int(round(gnodes[v][1] * Q))]
ed_out = []
for a, b, w10, ow, ci, ni in edges: ed_out += [remap[a], remap[b], w10, ow, ci, ni]
print('grafo: nodos', len(used), 'aristas', len(edges))

# ---------------- Rasterizado de colisiones ----------------
img = Image.new('L', (GW, GH), GRASS)
nameimg = Image.new('I', (GW, GH), 0)
d = ImageDraw.Draw(img); dn = ImageDraw.Draw(nameimg)
g = lambda pts: [(x / CELL, y / CELL) for x, y in pts]


def line(dr, pts, w, val):
    dr.line(g(pts), fill=val, width=max(1, int(round(w / CELL))), joint='curve')
    r = w / CELL / 2
    if r >= 1:
        for x, y in g([pts[0], pts[-1]]): dr.ellipse([x - r, y - r, x + r, y + r], fill=val)


for at in AREA_ORDER:
    for t, ring in areas:
        if t == at: d.polygon(g(ring), fill=AREA_TILE[t])
for ww, pts in wlines:
    if ww >= 3: line(d, pts, ww, WATER)
urban = lambda pts: math.hypot(pts[0][0] - CENTER[0], pts[0][1] - CENTER[1]) < 1900
for r in roads:
    if r['cls'] in SIDEWALK and urban(r['pts']): line(d, r['pts'], r['w'] + 5, WALK)
for r in roads:
    if r['cls'] in ('footway', 'cycleway', 'path', 'steps'): line(d, r['pts'], r['w'], WALK)
    elif r['cls'] == 'pedestrian': line(d, r['pts'], r['w'], PLAZA)
    elif r['cls'] == 'track': line(d, r['pts'], r['w'], TRACK)
for r in roads:
    if r['cls'] in DRIVE or r['cls'] == 'service':
        line(d, r['pts'], r['w'], ROAD)
        if r['name']: line(dn, r['pts'], r['w'] + 2, nid(r['name']) + 1)
for b in blds:
    k, flat = b[0], b[2:]
    pts, x, y = [], 0, 0
    for i in range(0, len(flat), 2):
        x += flat[i]; y += flat[i + 1]; pts.append((x / Q, y / Q))
    d.polygon(g(pts), fill=BLD)
for r in roads:
    if r['cls'] in DRIVE: line(d, r['pts'], 3.0, ROAD)

# ---------------- Zonas valladas ----------------
OPEN = (ROAD, WALK, PLAZA, BLD, WATER)
base = img.load()
corr = Image.new('L', (GW, GH), 0); dc = ImageDraw.Draw(corr)
for ring in rail_areas: dc.polygon(g(ring), fill=1)
for pts in rail_all: line(dc, pts, 6, 1)
cm = corr.load()
cell = lambda x, y: (min(GW - 1, max(0, int(x / CELL))), min(GH - 1, max(0, int(y / CELL))))


def clip_runs(pts, ok, step=1.0):
    # parte una polilínea en tramos cuyos puntos cumplen ok(x, y)
    out, cur = [], []
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, by - ay); n = max(1, int(L / step))
        for k in range(n + (1 if (bx, by) == pts[-1] else 0)):
            q = (ax + (bx - ax) * k / n, ay + (by - ay) * k / n)
            if ok(*q): cur.append(q)
            else:
                if len(cur) > 2: out.append(cur)
                cur = []
    if len(cur) > 2: out.append(cur)
    return [dp(r, 0.3) for r in out]


near_gate = lambda x, y: any(abs(x - gx) < 2.5 and abs(y - gy) < 2.5 for gx, gy in gates_near(x, y))
gate_grid = defaultdict(list)
for gx, gy in gates: gate_grid[(int(gx // 20), int(gy // 20))].append((gx, gy))
gates_near = lambda x, y: [q for i in (-1, 0, 1) for j in (-1, 0, 1) for q in gate_grid[(int(x // 20) + i, int(y // 20) + j)]]
free = lambda x, y: base[cell(x, y)] not in OPEN and not near_gate(x, y)
fence_out = []
for typ, pts in fences:
    for run in clip_runs(pts, free): fence_out.append((typ, run))
# valla metálica a ambos lados de las vías (fuera del recinto) y alrededor del recinto ferroviario
outside = lambda x, y: free(x, y) and not cm[cell(x, y)]
for pts in rail_all:
    for side in (-1, 1):
        off = []
        for i, (x, y) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy) or 1
            off.append((x - dy / L * 4.5 * side, y + dx / L * 4.5 * side))
        for run in clip_runs(off, outside): fence_out.append((4, run))
for ring in rail_areas:
    for run in clip_runs(ring + [ring[0]], free): fence_out.append((4, run))
for ring in pitch_rings:
    for run in clip_runs(ring + [ring[0]], free): fence_out.append((4, run))
# a la rejilla: las vallas son sólidas y las vías no se pueden pisar (salvo pasos a nivel)
mask = Image.new('L', (GW, GH), 0); dm = ImageDraw.Draw(mask)
for typ, run in fence_out:
    w = 1.6 if typ == 2 else 1.0
    dm.line(g(run), fill=1, width=max(1, int(round(w / CELL))))
    dm.line([(x + 0.5, y + 0.5) for x, y in g(run)], fill=1, width=1)
mk = mask.load()
nf = nr = 0
for y in range(GH):
    for x in range(GW):
        v = base[x, y]
        if v in OPEN: continue
        if mk[x, y]: base[x, y] = FENCE; nf += 1
        elif cm[x, y] and v != PARKING: base[x, y] = RAIL; nr += 1
print('vallas', len(fence_out), 'casillas valla', nf, 'casillas vía', nr)

# ---------------- Negocios: rótulo en la fachada más cercana ----------------
bgrid = defaultdict(list)
for bi, ring in enumerate(bld_rings):
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    for gx in range(int(min(xs) // 30), int(max(xs) // 30) + 1):
        for gy in range(int(min(ys) // 30), int(max(ys) // 30) + 1): bgrid[(gx, gy)].append(bi)
used_edges = defaultdict(list)
biz = []
seen_biz = set()
for name, cat, (x, y) in bizraw:
    if (name, round(x), round(y)) in seen_biz: continue
    seen_biz.add((name, round(x), round(y)))
    best = None
    cands = {bi for i in (-1, 0, 1) for j in (-1, 0, 1) for bi in bgrid[(int(x // 30) + i, int(y // 30) + j)]}
    for bi in cands:
        ring = bld_rings[bi]; n = len(ring)
        area = sum(ring[j][0] * ring[(j + 1) % n][1] - ring[(j + 1) % n][0] * ring[j][1] for j in range(n))
        sg = 1 if area > 0 else -1
        for j in range(n):
            (ax, ay), (bx, by) = ring[j], ring[(j + 1) % n]
            ex, ey = bx - ax, by - ay; L = math.hypot(ex, ey)
            if L < 2.5: continue
            t = max(0.0, min(1.0, ((x - ax) * ex + (y - ay) * ey) / (L * L)))
            px, py = ax + ex * t, ay + ey * t
            nx, ny = ey / L * sg, -ex / L * sg
            # la fachada tiene que dar a la calle
            if base[cell(px + nx * 3, py + ny * 3)] in (BLD, FENCE, RAIL): continue
            dd = math.hypot(px - x, py - y)
            if dd < 25 and (best is None or dd < best[0]): best = (dd, bi, j, t, L, px, py, nx, ny, ax, ay, ex / L, ey / L)
    if not best: continue
    dd, bi, j, t, L, px, py, nx, ny, ax, ay, ux, uy = best
    sw = max(2.2, min(6.5, 1.0 + len(name) * 0.32, L - 0.6))
    pos = t * L
    pos = max(sw / 2 + 0.3, min(L - sw / 2 - 0.3, pos))
    # si ya hay un rótulo en esa fachada, se corre al lado
    for _ in range(6):
        hit = [q for q in used_edges[(bi, j)] if abs(q[0] - pos) < (q[1] + sw) / 2 + 0.3]
        if not hit: break
        pos = hit[0][0] + (hit[0][1] + sw) / 2 + 0.35
    if pos + sw / 2 > L - 0.2: continue
    used_edges[(bi, j)].append((pos, sw))
    biz.append([nid(name), BIZ_CATS.index(cat), round(ax + ux * pos, 2), round(ay + uy * pos, 2), round(math.atan2(ny, nx), 3), round(sw, 2)])
print('negocios con rótulo', len(biz), 'de', len(bizraw))


def rle(arr, big=False):
    out = bytearray()
    def varint(v):
        while v >= 128: out.append((v & 127) | 128); v >>= 7
        out.append(v)
    prev, run = arr[0], 0
    for v in arr:
        if v == prev: run += 1
        else: varint(prev); varint(run); prev, run = v, 1
    varint(prev); varint(run)
    return base64.b64encode(bytes(out)).decode()


tiles = list(img.get_flattened_data())
namev = list(nameimg.get_flattened_data())
print('raster', GW, 'x', GH)

# vista previa para revisar
pal = {GRASS: (150, 178, 100), ROAD: (60, 60, 66), WALK: (190, 185, 172), BLD: (176, 98, 70), WATER: (60, 140, 180), PARK: (100, 160, 70), PLAZA: (220, 200, 160), PITCH: (70, 150, 70), GROUND: (170, 165, 155), FIELD: (205, 185, 110), PARKING: (120, 120, 125), TRACK: (170, 140, 100)}
pal[FENCE] = (255, 40, 200); pal[RAIL] = (120, 80, 160)
prev = Image.new('RGB', (GW, GH)); prev.putdata([pal[v] for v in tiles]); prev.save(os.path.join(HERE, 'preview.png'))

# Puntos de la carrera del Coso: anillo alrededor del Casco Antiguo
ring_names = ('Coso Alto', 'Coso Bajo', 'Ronda de Montearagón', 'Plaza de Navarra')
rp = []
for r in roads:
    if r['name'] in ring_names:
        p = r['pts']
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            L = math.hypot(bx - ax, by - ay)
            for k in range(int(L // 10) + 1):
                q = (ax + (bx - ax) * k * 10 / max(L, 1), ay + (by - ay) * k * 10 / max(L, 1))
                if math.hypot(q[0] - CENTER[0], q[1] - CENTER[1]) < 430: rp.append(q)
race = []
if rp:
    cx, cy = centroid(rp)
    byang = defaultdict(list)
    for x, y in rp:
        a = math.atan2(y - cy, x - cx)
        byang[int((a + math.pi) / (2 * math.pi) * 14) % 14].append((x, y))
    for k in range(14):
        if byang[k]:
            px, py = centroid(byang[k])
            x, y = min(byang[k], key=lambda q: (q[0] - px) ** 2 + (q[1] - py) ** 2)
            race.append([round(x, 1), round(y, 1)])

data = {
    'wm': round(WM, 1), 'hm': round(HM, 1), 'cell': CELL, 'gw': GW, 'gh': GH, 'q': Q,
    'bbox': [S, W, N, E],
    'names': names,
    'roads': [[ROAD_CLS.index(r['cls']), nid(r['name']), int(round(r['w'] * 10)), (1 if r['oneway'] else 0) | (2 if r['bridge'] else 0) | (4 if r['cls'] in SIDEWALK and urban(r['pts']) else 0)] + enc(dp(r['pts'], 0.4)) for r in roads],
    'areas': [[AREA_TYPES.index(t)] + enc(ring) for t, ring in sorted(areas, key=lambda a: AREA_ORDER.index(a[0]))],
    'blds': blds,
    'water': [[int(ww * 10)] + enc(dp(p, 0.8)) for ww, p in wlines],
    'rails': [enc(dp(p, 1)) for p in rails],
    'gnodes': gn_out, 'gedges': ed_out,
    'pois': pois, 'places': places,
    'trees': [v for x, y in trees for v in (int(x * Q), int(y * Q))],
    'race': race,
    'fences': [[typ] + enc(run) for typ, run in fence_out],
    'biz': biz, 'bizcats': BIZ_CATS,
    'tiles': rle(tiles), 'tnames': rle(namev),
}
js = '// Datos de Huesca generados por tools/osm/build.py\n// © colaboradores de OpenStreetMap, licencia ODbL (openstreetmap.org/copyright)\nconst HDATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
open(OUT, 'w').write(js)
print('escrito', OUT, len(js) // 1024, 'KB')
