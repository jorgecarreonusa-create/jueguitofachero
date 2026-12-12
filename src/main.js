// Punto de entrada del juego.
import './styles.css';
import { Game } from './game/game.js';

function start() {
  try {
    const game = new Game();
    game.boot().catch((e) => {
      console.error(e);
      showFatal(e);
    });
  } catch (e) {
    console.error(e);
    showFatal(e);
  }
}

function showFatal(e) {
  const msg = document.getElementById('boot-msg');
  if (msg) msg.textContent = /WebGL/i.test(String(e?.message)) ? 'Tu navegador no pudo abrir los gráficos 3D. Prueba con Chrome o Safari actualizados.' : 'Ups, algo falló al cargar. Recarga la página 🙏';
}

if (import.meta.env.DEV && new URLSearchParams(location.search).has('vitrina')) import('./dev/vitrina.js').then((m) => m.vitrina());
else start();
