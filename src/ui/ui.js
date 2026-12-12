// Piezas básicas de la interfaz: avisos, carteles, ventanas y pantallas.
import { h } from '../core/util.js';

export class UI {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.toasts = h('div', { class: 'toasts pass' });
    root.appendChild(this.toasts);
    this.modals = [];
    this.screenEl = null;
  }

  sfx(n) {
    this.audio?.sfx(n);
  }

  toast(text, kind = '', ms = 2600) {
    const t = h('div', { class: `toast ${kind}` }, text);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => {
      t.style.transition = 'opacity .4s, transform .4s';
      t.style.opacity = '0';
      t.style.transform = 'translateY(-8px)';
      setTimeout(() => t.remove(), 450);
    }, ms);
  }

  // Carteles grandes: uno a la vez, en fila.
  banner(text, ms = 1800, sub = '') {
    this.bannerQ = this.bannerQ || [];
    this.bannerQ.push({ text, ms, sub });
    if (!this.bannerBusy) this.nextBanner();
  }

  nextBanner() {
    const it = this.bannerQ.shift();
    if (!it) {
      this.bannerBusy = false;
      return;
    }
    this.bannerBusy = true;
    const b = h('div', { class: 'banner' }, it.text, it.sub ? h('div', { style: { fontSize: '0.4em', marginTop: '6px' } }, it.sub) : null);
    this.root.appendChild(b);
    setTimeout(() => {
      b.style.transition = 'opacity .45s';
      b.style.opacity = '0';
      setTimeout(() => {
        b.remove();
        this.nextBanner();
      }, 450);
    }, it.ms);
  }

  get modalOpen() {
    return this.modals.length > 0;
  }

  // Ventana con encabezado, pestañas opcionales y contenido re-dibujable.
  modal({ title, tabs = null, tab = null, render, onClose, narrow = false, closable = true }) {
    const ui = this;
    const back = h('div', { class: 'modal-back' });
    const box = h('div', { class: `modal ${narrow ? 'narrow' : ''}` });
    const head = h('div', { class: 'modal-head' }, h('h2', {}, title));
    let closeFn;
    if (closable) head.appendChild(h('button', { class: 'modal-close', onclick: () => closeFn(), 'aria-label': 'Cerrar' }, '✕'));
    box.appendChild(head);
    let current = tab || (tabs ? tabs[0].key : null);
    let tabsEl = null;
    if (tabs) {
      tabsEl = h('div', { class: 'tabs' });
      box.appendChild(tabsEl);
    }
    const body = h('div', { class: 'modal-body' });
    box.appendChild(body);
    back.appendChild(box);
    back.addEventListener('pointerdown', (e) => {
      if (e.target === back && closable) closeFn();
    });
    const api = {
      el: box,
      body,
      get tab() {
        return current;
      },
      setTab(k) {
        current = k;
        api.refresh();
      },
      refresh() {
        if (tabsEl) {
          tabsEl.innerHTML = '';
          for (const t of tabs) {
            tabsEl.appendChild(
              h('button', { class: `tab ${t.key === current ? 'on' : ''}`, onclick: () => { ui.sfx('ui'); api.setTab(t.key); } }, t.label)
            );
          }
        }
        const scroll = body.scrollTop;
        body.innerHTML = '';
        render(body, current, api);
        body.scrollTop = scroll;
      },
      close: () => closeFn(),
      closed: false,
    };
    closeFn = () => {
      if (api.closed) return;
      api.closed = true;
      back.remove();
      this.modals = this.modals.filter((m) => m !== api);
      this.sfx('close');
      onClose?.();
    };
    this.root.appendChild(back);
    this.modals.push(api);
    this.sfx('open');
    api.refresh();
    return api;
  }

  closeAll() {
    for (const m of [...this.modals]) m.close();
  }

  confirm(text, { yes = 'Sí', no = 'No', title = '¿Seguro?' } = {}) {
    return new Promise((resolve) => {
      let done = false;
      const m = this.modal({
        title,
        narrow: true,
        render: (body) => {
          body.appendChild(h('p', { style: { fontSize: '18px', textAlign: 'center', margin: '6px 0 16px' } }, text));
          body.appendChild(
            h('div', { class: 'menu-row' },
              h('button', { class: 'btn', onclick: () => { done = true; m.close(); resolve(false); } }, no),
              h('button', { class: 'btn pink', onclick: () => { done = true; m.close(); resolve(true); } }, yes)
            )
          );
        },
        onClose: () => !done && resolve(false),
      });
    });
  }

  prompt(title, { value = '', placeholder = '', max = 200, multiline = false, ok = 'Listo' } = {}) {
    return new Promise((resolve) => {
      let done = false;
      const m = this.modal({
        title,
        narrow: true,
        render: (body) => {
          const input = multiline
            ? h('textarea', { class: 'field', maxlength: max, placeholder })
            : h('input', { class: 'field', maxlength: max, placeholder });
          input.value = value;
          body.appendChild(input);
          body.appendChild(
            h('div', { class: 'menu-row', style: { marginTop: '12px' } },
              h('button', { class: 'btn', onclick: () => { done = true; m.close(); resolve(null); } }, 'Cancelar'),
              h('button', { class: 'btn pink', onclick: () => { done = true; const v = input.value.trim(); m.close(); resolve(v); } }, ok)
            )
          );
          setTimeout(() => input.focus(), 50);
        },
        onClose: () => !done && resolve(null),
      });
    });
  }

  // Pantalla completa (menús principales)
  screen(el) {
    this.clearScreen();
    this.screenEl = el;
    el.classList.add('screen');
    document.body.appendChild(el);
  }
  clearScreen() {
    if (this.screenEl) {
      this.screenEl.remove();
      this.screenEl = null;
    }
  }
}
