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

- Casco Antiguo dentro del Coso (Coso Alto y Coso Bajo), con la Catedral, el Ayuntamiento, San Pedro el Viejo y la Plaza López Allué.
- Plaza de Navarra con su fuente, Teatro Olimpia, Parque Miguel Servet con estanque y templete.
- Estación Intermodal, Estadio El Alcoraz, Hospital San Jorge, Plaza de Toros, Casino, Comisaría, Palacio de Congresos y Campus.
- El río Isuela con sus puentes, la Hoya de Huesca alrededor y el Castillo de Montearagón al noreste.
- Barrios (Santo Domingo, San Lorenzo, Perpetuo Socorro, Pirineos…) y nombres de calles en pantalla.

El trazado es una versión libre para el juego: no reproduce la geografía real calle por calle.

## Misiones

1. **Trenzas calientes**: reparte trenzas de Huesca contrarreloj.
2. **Vuelta al Coso**: dos vueltas al Coso en menos de un minuto.
3. **El coche del concejal**: roba el deportivo dorado y llévalo al taller.
4. **Albahaca de San Lorenzo**: recoge seis ramitos para la peña.
5. **El gran golpe del Casino**: huye con cuatro estrellas hasta Montearagón.

También hay tráfico con IA, peatones, policía que te persigue por la red de calles, nivel de búsqueda de 1 a 5 estrellas, taller Pinta y Pinta para quitarte la búsqueda, ciclo de día y noche con farolas y faros, y la partida se guarda en el navegador.

## Código

| Archivo | Contenido |
| --- | --- |
| `src/map.js` | Generación de la ciudad, calles, monumentos y grafo de tráfico |
| `src/entities.js` | Física de coches, IA del tráfico y la policía, peatones, balas |
| `src/missions.js` | Historia y misiones |
| `src/render.js` | Dibujo del mundo, monumentos, noche |
| `src/main.js` | Bucle principal, controles, cámara, HUD y minimapa |
| `src/audio.js` | Sonido sintetizado con WebAudio |
