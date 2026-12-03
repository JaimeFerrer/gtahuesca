# Huesca Salvaje

Juego de mundo abierto con vista cenital ambientado en una Huesca estilizada. Funciona en el navegador, sin dependencias ni compilación.

## Cómo jugar

Abre `index.html` en el navegador (doble clic vale) o sírvelo con cualquier servidor estático:

```bash
python3 -m http.server 8000
```

y visita `http://localhost:8000`.

### Controles

| Teclado | Acción |
| --- | --- |
| WASD / flechas | Andar y conducir |
| E / F / Intro | Subir o bajar del coche (y robarlo) |
| Espacio | Disparar a pie, freno de mano en coche |
| Clic | Apuntar y disparar |
| Mayús | Correr |
| M | Mapa de Huesca |
| H / R | Claxon / cambiar de radio |
| N / P | Sonido / pausa |

En móvil aparecen un joystick y botones táctiles.

## La ciudad

El mapa es la Huesca real, sacada de [OpenStreetMap](https://www.openstreetmap.org/copyright): unos 5.100 edificios con su forma, más de 4.000 calles con su nombre, anchura y sentido de circulación, el río Isuela, parques, plazas, campos de la Hoya, la vía del tren y miles de árboles. Escala 1:1 (8 píxeles por metro), unos 4,4 × 4 km alrededor del Casco Antiguo.

El tráfico circula por la red de calles real respetando los sentidos únicos, y en pantalla salen el barrio y la calle por donde vas. Las misiones están en sitios reales: Plaza López Allué, Plaza de Navarra, Teatro Olimpia, Plaza de la Catedral, Círculo Oscense, Estación Intermodal, Hospital San Jorge, El Alcoraz y Parque Miguel Servet. El taller "Pinta y Pinta" y la masía del Saso son inventados.

### Regenerar el mapa

```bash
python3 tools/osm/download.py
python3 tools/osm/build.py
```

`download.py` baja los datos de la API de OpenStreetMap a `tools/osm/raw/` (no se sube al repositorio) y `build.py` genera `src/huesca-data.js` (necesita Pillow).

Datos del mapa © colaboradores de OpenStreetMap, con licencia ODbL.

## Misiones

1. **Trenzas calientes**: reparte trenzas de Huesca contrarreloj.
2. **Vuelta al Coso**: dos vueltas al Coso y la Ronda de Montearagón contrarreloj.
3. **El coche del concejal**: roba el deportivo dorado y llévalo al taller.
4. **Albahaca de San Lorenzo**: recoge seis ramitos para la peña.
5. **El gran golpe del Casino**: asalta el Círculo Oscense y huye con cuatro estrellas por el camino de Montearagón.

También hay tráfico con IA, peatones, policía que te persigue por la red de calles, nivel de búsqueda de 1 a 5 estrellas, taller Pinta y Pinta para quitarte la búsqueda, ciclo de día y noche con farolas y faros, y la partida se guarda en el navegador.

## Código

| Archivo | Contenido |
| --- | --- |
| `src/huesca-data.js` | Datos de Huesca generados desde OpenStreetMap |
| `src/map.js` | Carga del mapa real, colisiones, red de calles y barrios |
| `tools/osm/` | Descarga y conversión de los datos de OpenStreetMap |
| `src/entities.js` | Física de coches, IA del tráfico y la policía, peatones, balas |
| `src/missions.js` | Historia y misiones |
| `src/render.js` | Dibujo del mundo, monumentos, noche |
| `src/main.js` | Bucle principal, controles, cámara, HUD y minimapa |
| `src/audio.js` | Sonido sintetizado con WebAudio |
