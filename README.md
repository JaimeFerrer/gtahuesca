# Huesca Salvaje

Juego de mundo abierto en 3D y tercera persona sobre el mapa real de Huesca. Funciona en el navegador, sin compilación: solo usa [Three.js](https://threejs.org) (incluido en `vendor/`).

**▶ Juega ahora: https://jaimeferrer.github.io/gtahuesca/**

## Cómo jugar

Abre `index.html` en el navegador (doble clic vale) o sírvelo con cualquier servidor estático:

```bash
python3 -m http.server 8000
```

y visita `http://localhost:8000`.

### Controles

| Teclado | Acción |
| --- | --- |
| W / S (o flechas) | Andar, acelerar y frenar |
| A / D | Girar (apuntando, moverse de lado) |
| Ratón | Mirar (clic para capturarlo, Esc para soltarlo) |
| Clic / Ctrl | Disparar, golpear o lanzar una granada |
| Clic derecho | Apuntar de cerca, por encima del hombro |
| Q / E, 1–5, rueda | Cambiar de arma: puños, bate, pistola, escopeta, granadas |
| G | Puñetazo rápido |
| Espacio | Saltar a pie, freno de mano en coche, subir en helicóptero |
| Mayús | Correr (en helicóptero, bajar; también C) |
| F / Intro | Subir o bajar de un vehículo, o pedir en el local que tienes delante |
| V | Cambiar de vista: primera o tercera persona; en coche, cerca, lejos o capó |
| Rueda (en coche) | Acercar o alejar la cámara |
| R / Mayús+R | Emisora siguiente o anterior |
| 2 (en coche patrulla) | Sirena: el tráfico se aparta |
| H | Claxon |
| M / N / P | Mapa / sonido / pausa |

**Mando de PlayStation** (o cualquier mando estándar): stick izquierdo para moverte y conducir, derecho para mirar, R2 disparar o acelerar, L2 apuntar o frenar, ✕ correr o freno de mano, □ saltar, en el helicóptero R2 sube y L2 baja, △ subir o bajar, ○ puñetazo, L1/R1 arma o emisora, R3 vista, Create mapa y Options pausa.

En móvil aparecen un joystick y botones táctiles (disparo, subir/bajar, saltar, arma, vista y bajar en el helicóptero); arrastrando en la pantalla se mueve la cámara.

### Por la ciudad

- **Armas**: empiezas con puños y pistola. El bate, la escopeta, las granadas y la munición están repartidos por la ciudad (El Alcoraz, el Parque Miguel Servet, la Estación…). El bate también se compra en las tiendas de deportes.
- **Vehículos**: además de coches, autobuses y tractores, hay motos, scooters y bicis por las calles, y un helicóptero sanitario en el helipuerto del Hospital San Jorge (H en el mapa).
- **Talleres (T)**: el Pinta y Pinta y varios talleres mecánicos reales reparan el coche, lo pintan y te quitan las estrellas por 100 €.
- **Casa de Nacho (C)**: en el Casco Antiguo. Entrar guarda la partida (misiones, dinero, armas, munición y hora) y te cura.
- **Pedir en los locales**: delante de un bar, cafetería, restaurante, panadería, pastelería, farmacia, hotel, tienda de ropa, peluquería o tienda de deportes real, pulsa F para pedir: una caña y una tapa, un café con trenza de Huesca, el menú del día, un pastel ruso, un botiquín… Cuestan dinero y te curan. La ropa nueva te quita una estrella.
- **Fútbol en El Alcoraz**: en la puerta del estadio (F en el mapa) pulsa F para jugar un partido de 11 contra 11, Azulgranas contra Visitantes, con cámara de televisión. 90 minutos en 4 reales. WASD para moverte, Mayús para correr, E para pasar (sin balón, mantenlo para presionar), Espacio o clic mantenido para cargar el tiro (sin balón, entrada), R pase al hueco, C centro, Q cambiar de jugador y Z para que presione un compañero. Con mando: ✕ pase o presionar, ○ tiro (mantén) o entrada, △ pase al hueco, □ centro, R1 sprint, L1 cambio y R2 que presione un compañero. Cada gol da 50 € y ganar, 300 €.
- **Menú**: continuar o empezar de cero, misiones, controles, ajustes, acerca del mundo y créditos.
- **Pausa**: continuar, mapa, «Ir a…» (viaje rápido a la Estación, la Catedral, el Coso, el Parque, El Alcoraz, los talleres, tu casa…), pantalla completa y ajustes.
- **Ajustes**: calidad gráfica (alta, media o baja), sensibilidad del ratón y de la cámara, invertir el eje vertical, dirección de los vehículos (asistida, semiasistida o manual), apuntado (semiasistido, automático o manual), opacidad de los controles táctiles, volumen, siempre de día, Policía que no persigue (para pasear), munición ilimitada y borrar la partida.

## La ciudad

El mapa es la Huesca real, sacada de [OpenStreetMap](https://www.openstreetmap.org/copyright): unos 5.100 edificios con su forma, más de 4.000 calles con su nombre, anchura y sentido de circulación, el río Isuela, parques, plazas, campos de la Hoya, la vía del tren y miles de árboles. Escala 1:1 (8 píxeles por metro), unos 4,4 × 4 km alrededor del Casco Antiguo.

El tráfico circula por la red de calles real respetando los sentidos únicos, y en pantalla salen el barrio y la calle por donde vas. Las misiones están en sitios reales: Plaza López Allué, Plaza de Navarra, Teatro Olimpia, Plaza de la Catedral, Círculo Oscense, Estación Intermodal, Hospital San Jorge, El Alcoraz y Parque Miguel Servet. El taller "Pinta y Pinta" y la masía del Saso son inventados.

### En 3D

Los edificios se levantan con la planta real de OpenStreetMap y su altura (`height` o `building:levels` cuando el dato existe, unos 4.000 de 5.180; el resto se estima por tipo y por cercanía al centro). El Casco Antiguo tiene tejados de teja. El suelo son texturas generadas al vuelo con las calles, aceras, marcas viales, parques y el río, en trozos de 256 m alrededor del jugador.

Los monumentos están hechos a mano sobre su planta real: la Catedral (fachada gótica con portada, rosetón y torre), el Ayuntamiento renacentista, San Pedro el Viejo con su torre románica, la Basílica de San Lorenzo, el Círculo Oscense con su cúpula, el Teatro Olimpia, el Torreón del Amparo, la Plaza de Toros con su ruedo y gradas, el Palacio de Villahermosa, la Diputación Provincial, el Museo de Huesca con su patio octogonal, las iglesias de Santo Domingo, Santa Clara, San Miguel y el Seminario, la Estación Intermodal y el kiosco de la música del Parque Miguel Servet. Los tramos de muralla que quedan tienen sus torreones almenados. La Plaza López Allué tiene sus porches, la Plaza de Navarra su fuente con surtidores y el Parque Miguel Servet el monumento a Las Pajaritas. De noche se iluminan.

Las personas tienen rodillas y codos articulados, cara, y aspecto variado: complexión y altura, peinados (melena, coleta, moño, calvos, canas), faldas, chaquetas, bolsos, gorras, gafas y barba. Los coches tienen juntas de puertas, tiradores, lamas, antinieblas, escape y llantas con radios, y hay un todoterreno nuevo con barras de techo y rueda de repuesto.

La luz sigue la hora del juego: sol con sombras, atardecer anaranjado, noche con estrellas, ventanas encendidas, farolas y faros. Al norte se ven la Sierra de Guara y el Pirineo nevado.

### Realismo

- **Medidas reales**: un utilitario mide 4,1 × 1,8 m, una berlina 4,75 × 1,85 m, una furgoneta 5,1 × 2 m y el autobús urbano 12 × 2,55 m. Los coches giran con su radio de giro real (5–6 m; el autobús, 10,5 m) y la cámara se aleja según el tamaño del vehículo. Las personas miden alrededor de 1,80 m y los peatones andan a 4,5–6 km/h.
- **Edificios**: plantas de unos 3,15 m y bajos comerciales de 4,2 m con escaparates, portales, cocheras y bares iluminados de noche; ventanas con jambas, alféizares, persianas, contraventanas y balcones de forja en relieve (mapas de normales y de rugosidad); cornisas salientes, tejados a cuatro aguas con alero de 45 cm y pretiles en las azoteas.
- **Calles**: coches aparcados a lo largo de las aceras, semáforos que cambian en los cruces principales, asfalto y tierra con textura de detalle.
- **Relieve real**: el terreno sale del modelo de elevación SRTM (teselas Terrarium de AWS Open Data) con una malla de 10 m. El Casco Antiguo está en su cerro (la Catedral a unos 493 m), el Coso a unos 481 m y la zona de la Estación y El Alcoraz más abajo, a 460–468 m. Los edificios se escalonan en las laderas y los coches notan la pendiente: cuesta abajo aceleran solos.
- **Negocios reales**: más de 1.000 bares, restaurantes, tiendas, bancos, farmacias y oficinas de OpenStreetMap tienen su rótulo con su nombre real en la fachada donde están (las farmacias, con su cruz verde).
- **Zonas valladas**: las vallas, muros y setos de OpenStreetMap y los tramos de la muralla son obstáculos sólidos. Las vías del tren y el recinto de la Estación están vallados y no se pueden pisar (solo se cruzan por los pasos de calle), y las pistas y campos deportivos (como los de la universidad junto a la muralla) tienen su valla.
- **Más vida**: unos 50 coches circulando, otros 50 aparcados y 120 peatones alrededor del jugador (menos en móvil).
- **Gráficos**: posproceso HDR con resplandor (bloom), tonemapping ACES, gradación de color y viñeta; reflejos del cielo en la pintura metalizada de los coches; nubes que se mueven; sombras de 4096 px. En móvil se usa una calidad reducida sin posproceso.

### Regenerar el mapa

```bash
python3 tools/osm/download.py
python3 tools/osm/build.py
python3 tools/osm/terrain.py
```

`terrain.py` baja las alturas del terreno y genera `src/huesca-terrain.js`.

`download.py` baja los datos de la API de OpenStreetMap a `tools/osm/raw/` (no se sube al repositorio) y `build.py` genera `src/huesca-data.js` (necesita Pillow).

Datos del mapa © colaboradores de OpenStreetMap, con licencia ODbL.

## Misiones

1. **Trenzas calientes**: reparte trenzas de Huesca contrarreloj.
2. **Vuelta al Coso**: dos vueltas al Coso y la Ronda de Montearagón contrarreloj.
3. **El coche del concejal**: roba el deportivo dorado y llévalo al taller.
4. **Albahaca de San Lorenzo**: recoge seis ramitos para la peña.
5. **El gran golpe del Casino**: asalta el Círculo Oscense y huye con cuatro estrellas por el camino de Montearagón.

También hay tráfico con IA, peatones, policía que te persigue por la red de calles, nivel de búsqueda de 1 a 5 estrellas, talleres para quitarte la búsqueda, ciclo de día y noche, minimapa que gira con la cámara y velocímetro, y la partida se guarda en el navegador.

## Código

| Archivo | Contenido |
| --- | --- |
| `src/huesca-data.js` | Datos de Huesca generados desde OpenStreetMap |
| `src/map.js` | Carga del mapa real, colisiones, red de calles y barrios |
| `tools/osm/` | Descarga y conversión de los datos de OpenStreetMap |
| `src/entities.js` | Física de coches, IA del tráfico y la policía, peatones, balas |
| `src/missions.js` | Historia y misiones |
| `src/render.js` | Pintado del suelo (texturas del terreno y minimapa) |
| `src/render3d.js` | Escena 3D: edificios, árboles, farolas, coches, peatones, cielo, luz y cámara |
| `src/extras.js` | Armas, locales, talleres, casa, helicóptero, mando, vistas y menú |
| `src/monuments.js` | Monumentos hechos a mano, porches de la Plaza López Allué, fuente de la Plaza de Navarra y Las Pajaritas |
| `src/futbol.js` | Partido de fútbol en El Alcoraz: estadio, IA de los equipos y balón |
| `src/main.js` | Bucle principal, controles, HUD y minimapa |
| `vendor/three.min.js` | Three.js r149 (licencia MIT) |
| `src/audio.js` | Sonido sintetizado con WebAudio |
