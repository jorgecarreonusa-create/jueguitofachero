# Decisiones de diseño y técnicas

Aquí quedan anotadas las decisiones que se tomaron al construir **Isla Nube**,
con el porqué de cada una. Sirve para entender el proyecto si alguien lo
retoma después.

## Nombre y estilo

- **Nombre: "Isla Nube".** El nombre provisional era bueno: corto, tierno y en
  español. No se parece a ningún juego existente.
- **Estilo:** bloques con esquinas suaves, paleta pastel (rosa, celeste,
  lavanda, crema, menta) con acentos cálidos, contornos y sombras suaves. Todo
  (texturas, modelos, íconos, sonidos y música) se genera con código; no hay
  archivos de imagen ni de audio externos.
- **Tipografía:** fuentes redondeadas del sistema (`ui-rounded`, Nunito, Arial
  Rounded) para no descargar fuentes; toda la interfaz está en español.

## Personas y detalles personales

- Los jugadores por defecto son **Sheggy** (Jorge) y **Nayo**, con avatares
  parecidos a ellos: Nayo con cabello negro largo y lacio, blusa de puntitos y
  aretes de aro dorados; Sheggy con cabello despeinado, lentes rectangulares y
  ropa negra. Los nombres y la ropa se pueden cambiar.
- **Mascotas reales:** Odi (poodle blanco colochito, de Nayo), **Teo** (su
  hijo, poodle de pelo ondulado un poco más morenito, que sigue a Odi) y Chuy
  (yorkie café clarito y gris, de Sheggy).
- **Fechas:** 16 de mayo de 2026 (primer beso), 15 de julio de 2026 (novios),
  30 de diciembre (cumpleaños de Nayo) y 19 de abril (cumpleaños de Sheggy).
  La isla celebra esos días, los mesiversarios (cada día 15) y cada 100 días
  juntos, y el menú muestra cuántos días llevan.
- **Gustos de Nayo:** rosas rojas y tulipanes rosas (bloques y ramos), su
  comida favorita (fettuccine Alfredo, helado de galleta, brownies,
  chocolates, rollitos picantes con queso crema), un clóset con mucha ropa
  elegante y la playera de su fundación **Manitos de Amor**, con el logo
  dibujado por código a partir del de Instagram, a pedido de Jorge.
- **Asado mexicano y hondureño:** tacos de asada y de chorizo, elotes,
  cebollitas, pollo con nopales, baleadas, plátano con quesillo y chorizo
  catracho con chimol.
- El repositorio es público; Jorge confirmó que está bien que estos detalles y
  el logo queden ahí.

## Propiedad intelectual

- Todos los personajes, criaturas y nombres son originales: los **Gruñones**
  (Nubarrones, Gomitas y el Gran Nubarrón), **Malvi** (nubecita), **Pompón**
  (borreguito lavanda), **Tita** (ajolote rosa), el **Lucero** de la isla, etc.
- Jorge pidió personajes "basados" en los de una marca conocida para la carrera
  de carritos. Se hicieron personajes propios en el mismo estilo tierno
  general, junto con sus mascotas reales, porque basarlos en personajes de una
  marca rompería la regla de propiedad intelectual del proyecto.
- Productos de marca se nombran de forma genérica: "zuecos de hoyitos",
  "rollitos de fuego con queso crema". La carrera de carritos es un diseño
  propio, sin pistas, objetos ni nombres de otros juegos.
- La prueba `tests/unit.mjs` revisa que el código no mencione marcas ni
  personajes existentes.

## Tecnología

- **Cliente:** Vite 8 + Three.js 0.187 (instalados con npm, sin CDN),
  JavaScript con módulos ES. Se eligió JavaScript en vez de TypeScript para
  compilar más rápido y mantenerlo simple; el código compartido entre
  servidor y cliente está en `shared/`.
- **Servidor:** Node.js + `ws`. Sirve el juego compilado (`dist/`, con gzip) y
  hace de relé entre los dos jugadores de cada sala.
- **Sin assets externos:** íconos PNG generados por `scripts/icons.js`,
  texturas en canvas, música y efectos con Web Audio.

## Multijugador

- **Relé WebSocket y no P2P:** con datos móviles los teléfonos casi siempre
  están detrás de CGNAT, donde una conexión directa (WebRTC) falla sin un
  servidor TURN, y no hay TURN gratuito confiable. Un relé por WebSocket
  funciona en cualquier red, usa poco ancho de banda (dos jugadores) y además
  sirve el juego desde el mismo lugar.
- **Salas privadas** con código de 4 letras (sin I ni O para no confundirlas
  con 1 y 0), máximo 2 jugadores. Una sala vacía se cierra a los 45 minutos.
- **Autoridad:**
  - *Bloques y datos del mundo:* cada cambio es una operación que el servidor
    ordena y retransmite; servidor y teléfonos aplican la misma función
    (`shared/state.js`), así los dos mundos quedan idénticos.
  - *Avatares:* cada teléfono manda su posición 15 veces por segundo y el otro
    la interpola.
  - *Minijuegos y Gruñones:* el anfitrión de la sala manda en bots, pelota,
    pedidos y enemigos; cada quien manda en su propio personaje o carrito.
    Así se evita que haya dos versiones distintas de la misma partida.
- **Reconexión automática** con espera creciente (0.3 s a 5 s). Si se cae la
  señal o el teléfono cambia de wifi a datos, vuelve solo a la misma sala y
  recibe lo que cambió.
- **Servidor dormido:** si el primer intento tarda, el juego muestra
  "Despertando la isla…" y ofrece jugar solo mientras tanto.

## Guardado

- **Nada se guarda en el servidor** (los hostings gratuitos borran el disco).
  El mundo y el progreso se guardan en `localStorage` de cada teléfono, con
  autoguardado frecuente.
- Al reunirse en una sala, **gana el mundo más reciente** (`updatedAt`) y se
  copia al otro teléfono. Las notas del buzón, el frasco de notitas y los
  regalos que solo estaban en la copia vieja se rescatan y se vuelven a
  enviar.
- **Respaldo:** exportar e importar la partida como archivo desde Ajustes →
  Datos.
- El secreto de la isla se vuelve a colocar cada vez que se carga una isla
  (nueva, guardada o importada), así que sobrevive a guardados,
  importaciones y reinicios, y su zona está protegida.

## Mundo y rendimiento

- Isla de **64 × 64 × 32 bloques**, dividida en chunks de 16. Cada chunk es
  una sola malla con solo las caras visibles; los muebles y adornos usan un
  InstancedMesh por tipo para tener pocas llamadas de dibujo.
- **Calidad Baja / Media / Alta** (resolución 1×, 1.4× y 2×, niebla y
  partículas) con modo automático: mide los fps al empezar y baja un nivel si
  van por debajo de 40.
- Sombras falsas (manchitas bajo los personajes), sin postprocesado.
- **Día de 10 minutos y noche de 3** (se puede cambiar en Ajustes).
- Pantalla horizontal: si el teléfono está vertical se muestra un aviso para
  girarlo.

## Minijuegos

- **Pádel** con paredes de vidrio y rebotes reales, marcador de pádel (15-30-40,
  juegos, set corto), 1 vs 1 o los dos juntos contra bots de 3 niveles.
- **Asado cooperativo** con pedidos crecientes, voltear en su punto y servir
  antes de que se queme.
- **Escondidas con gadgets:** uno se disfraza de mueble o bloque y el otro
  busca con dron y cámaras.
- **Carrera de nubes** (saltos contra el reloj) y **expediciones** a islas
  generadas con semilla.
- **Carrera de carritos** (agregada porque a Nayo le encantaban los juegos de
  carritos de chiquita): pistas sobre las nubes generadas con semilla (la
  misma en los dos teléfonos), 3 vueltas, derrape con miniturbo, flechas de
  turbo y cajitas sorpresa con 4 objetos tiernos (turbo estrellita, burbuja
  pegajosa, nubecita de lluvia y escudo de corazón). Corren contra Odi, Teo,
  Chuy, Malvi, Pompón y Tita, con tres velocidades. Los objetos dependen del
  lugar para que la carrera siempre esté reñida.
- **Noche de defensa** opcional (se puede apagar en Ajustes): los Gruñones se
  convierten en destellos o se van flotando; nada de violencia.

## Publicación

- **Render, plan Free:** soporta Node y WebSockets y se conecta a GitHub. Los
  servicios gratuitos se duermen tras 15 minutos sin uso y tardan cerca de un
  minuto en despertar; mientras haya mensajes por WebSocket (o sea, mientras
  juegan) no se duermen. Incluye 750 horas al mes, suficientes para un
  servicio encendido todo el mes.
- `render.yaml` deja toda la configuración lista (Blueprint), y
  `COMO_PUBLICAR.md` explica cómo hacerlo a mano.
- El trabajo se subió en la rama `juego-completo`; para publicarlo se une a
  `main` con una pull request (pasos en `COMO_PUBLICAR.md`).

## Pruebas

- `npm run test:unit`: el corazón existe en toda isla nueva, se llega
  caminando y saltando, no se puede romper ni tapar, todas las expediciones,
  carreras y pistas de carritos se pueden completar, y no hay marcas.
- `npm test`: dos teléfonos simulados (844×390 y 915×412) crean y unen sala,
  se mueven, ponen un bloque y lo ven los dos, pierden la señal y se
  reconectan, encuentran el corazón y se lee "15 de julio"; además entra y
  sale de todos los minijuegos varias veces revisando fugas de memoria y
  errores en consola.

## Limitaciones conocidas

- Si los dos juegan **por separado sin conectarse** y construyen en sus
  propias copias, al reunirse gana la más reciente y lo construido en la
  otra se pierde (las notas, el frasco y los regalos sí se rescatan). Para no
  perder nada, construyan cuando estén en la misma sala o exporten un respaldo.
- En iPhone, Safari puede borrar los datos de un sitio que no se usa en
  varios días; agregarlo a la pantalla de inicio lo evita en la práctica y el
  respaldo es la red de seguridad.
- El servidor gratuito tarda hasta un minuto en despertar.
- Las pruebas automáticas usan un navegador de escritorio que simula un
  celular (pantalla táctil y tamaño de teléfono). Falta probarlo en
  teléfonos reales.
