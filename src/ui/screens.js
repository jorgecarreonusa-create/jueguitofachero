// Pantallas principales: quién eres, menú, unirse con código, conectando.
import { h, isIOS } from '../core/util.js';
import { settingsPanel, backupPanel } from './panels.js';

export function goFullscreen() {
  const el = document.documentElement;
  try {
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
    }
  } catch {}
}

function cloud() {
  return h('div', { class: 'boot-cloud' }, h('span'), h('span'), h('span'));
}

export class Screens {
  constructor(game) {
    this.game = game;
  }

  who() {
    const g = this.game;
    let chosen = null;
    const nameInput = h('input', { class: 'field', maxlength: 16, placeholder: 'Tu nombre', style: { textAlign: 'center' } });
    const pick = (who, name) => {
      g.audio.sfx('pop');
      chosen = who;
      nameInput.value = name;
      for (const b of cards.querySelectorAll('button')) b.classList.toggle('sel', b.dataset.who === who);
      okBtn.disabled = false;
    };
    const card = (who, name, cls, emoji) => {
      const b = h('button', { class: `btn ${cls}`, style: { minHeight: '92px', flexDirection: 'column', minWidth: '150px', fontSize: '22px' }, onclick: () => pick(who, name) }, h('span', { style: { fontSize: '34px' } }, emoji), name);
      b.dataset.who = who;
      return b;
    };
    const cards = h('div', { class: 'menu-row' }, card('jorge', 'Sheggy', 'sky', '🎾'), card('nayo', 'Nayo', 'pink', '🐩'), card('otro', 'Otra persona', 'lav', '✨'));
    const okBtn = h('button', { class: 'btn mint', disabled: true, onclick: () => {
      const name = nameInput.value.trim().slice(0, 16) || (chosen === 'jorge' ? 'Sheggy' : chosen === 'nayo' ? 'Nayo' : 'Jugador');
      g.createProfile(chosen || 'otro', name);
      goFullscreen();
      this.main();
    } }, '¡Listo!');
    const el = h('div', {},
      h('h1', { class: 'title-big' }, 'Isla Nube'),
      h('p', { class: 'subtitle' }, '¡Hola! ¿Quién va a jugar en este teléfono?'),
      cards,
      h('div', { class: 'menu-col', style: { marginTop: '14px' } }, nameInput, okBtn)
    );
    g.ui.screen(el);
  }

  main() {
    const g = this.game;
    const p = g.profile;
    const last = p.lastRoom && p.lastRoom.code;
    const col = h('div', { class: 'menu-col' });
    if (last) {
      col.appendChild(h('button', { class: 'btn pink', onclick: () => { g.audio.sfx('pop'); goFullscreen(); g.startOnline(false, last); } }, `💞 Volver a la sala ${last}`));
    }
    col.appendChild(h('button', { class: `btn ${last ? 'lav' : 'pink'}`, onclick: () => { g.audio.sfx('pop'); goFullscreen(); g.startOnline(true); } }, '💌 Crear sala para jugar juntos'));
    col.appendChild(h('button', { class: 'btn sky', onclick: () => { g.audio.sfx('pop'); this.join(); } }, '🔑 Unirme con código'));
    col.appendChild(h('button', { class: 'btn mint', onclick: () => { g.audio.sfx('pop'); goFullscreen(); g.startSolo(); } }, '🏝️ Jugar en mi isla (solo)'));
    const small = h('div', { class: 'menu-row', style: { marginTop: '4px' } },
      h('button', { class: 'btn small', onclick: () => settingsPanel(g) }, '⚙️ Ajustes'),
      h('button', { class: 'btn small', onclick: () => backupPanel(g) }, '💾 Respaldo'),
      document.fullscreenEnabled ? h('button', { class: 'btn small', onclick: goFullscreen }, '⛶ Pantalla completa') : null
    );
    const tip = isIOS() && !navigator.standalone
      ? h('p', { class: 'muted center', style: { fontSize: '13px', maxWidth: '520px', margin: '10px auto 0' } }, 'Tip: en Safari toca “Compartir” → “Agregar a inicio” para jugar en pantalla completa como una app.')
      : null;
    const el = h('div', { style: { gap: '6px' } },
      h('h1', { class: 'title-big' }, 'Isla Nube'),
      h('p', { class: 'subtitle' }, `Hola, ${p.name} ✨`),
      h('div', { style: { display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' } }, col),
      small,
      tip
    );
    g.ui.screen(el);
  }

  join() {
    const g = this.game;
    const input = h('input', { class: 'field code', maxlength: 5, placeholder: 'ABCD', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' });
    input.addEventListener('input', () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '');
    });
    const go = () => {
      const code = input.value.trim().toUpperCase();
      if (code.length < 4) {
        g.ui.toast('El código tiene 4 letras');
        g.audio.sfx('error');
        return;
      }
      goFullscreen();
      g.startOnline(false, code);
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    const el = h('div', {},
      h('h1', { class: 'title-big', style: { fontSize: '36px' } }, 'Unirme a una sala'),
      h('p', { class: 'subtitle' }, 'Escribe el código que te pasó tu pareja'),
      h('div', { class: 'menu-col' },
        input,
        h('button', { class: 'btn pink', onclick: go }, '¡Entrar!'),
        h('button', { class: 'btn small', onclick: () => this.main() }, '← Volver')
      )
    );
    g.ui.screen(el);
    setTimeout(() => input.focus(), 100);
  }

  connecting() {
    const g = this.game;
    this.connEl = h('div', { class: 'waking' },
      cloud(),
      (this.connTitle = h('h2', {}, 'Conectando…')),
      (this.connText = h('p', {}, 'Buscando la isla en las nubes')),
      h('div', { class: 'menu-row', style: { marginTop: '16px' } },
        h('button', { class: 'btn small', onclick: () => { g.session.stop(); g.pendingEnter = false; this.main(); } }, 'Cancelar'),
        h('button', { class: 'btn small mint', onclick: () => { g.session.stop(); g.pendingEnter = false; g.startSolo(); } }, 'Jugar solo mientras')
      )
    );
    g.ui.screen(this.connEl);
  }

  onStatus(st) {
    if (!this.connEl || !this.connEl.isConnected) return;
    if (st === 'waking') {
      this.connTitle.textContent = 'Despertando la isla…';
      this.connText.textContent = 'El servidor gratuito se duerme cuando nadie juega. Puede tardar hasta un minuto en despertar ☁️';
    } else if (st === 'connecting' || st === 'reconnecting') {
      this.connTitle.textContent = 'Conectando…';
    } else if (st === 'online') {
      this.connTitle.textContent = '¡Conectado!';
      this.connText.textContent = 'Sincronizando la isla…';
    }
  }
}
