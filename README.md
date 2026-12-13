# ☁️ Isla Nube

Un mundo 3D de bloques, tierno y pastel, para jugar en pareja desde el
celular: construir y decorar una isla flotante, jugar minijuegos (pádel,
asado cooperativo, escondidas con gadgets, carrera de nubes, expediciones y
carrera de carritos), defenderla de los Gruñones por la noche y descubrir sus
secretos.

Corre en el navegador del celular (Chrome Android y Safari iPhone), sin
instalar nada, y se puede agregar a la pantalla de inicio.

- **Publicarlo:** [COMO_PUBLICAR.md](COMO_PUBLICAR.md) (paso a paso en Render).
- **Por qué está hecho así:** [DECISIONES.md](DECISIONES.md).

## Desarrollo

Necesitas Node.js 20.19 o más nuevo.

```bash
npm install
npm run dev        # Vite (http://localhost:5173) + servidor de salas (puerto 3000)
npm run build      # compila el juego en dist/
npm start          # sirve dist/ y las salas en http://localhost:3000
```

Pruebas:

```bash
npm run test:unit  # mundo, corazón, pistas, expediciones, marcas
npm test           # dos teléfonos simulados con Playwright (requiere Edge o Chromium)
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `src/core` | audio, controles táctiles, conexión con la sala, guardado |
| `src/game` | la isla, progresión, celebraciones, foto, tutorial |
| `src/world` | bloques, texturas, modelos, cielo, partículas |
| `src/player` | avatar, ropa, mascotas, cámara |
| `src/minigames` | pádel, asado, defensa, escondidas, expediciones, carreras |
| `src/ui` | pantallas, HUD y paneles |
| `shared` | reglas compartidas por servidor y teléfonos (mundo, bloques, pistas) |
| `server` | servidor Node + WebSocket (salas y relé) |
| `tests` | pruebas unitarias y de dos teléfonos |
