// Invitaciones a minijuegos: uno propone, el otro acepta y arrancan a la vez.
// Quien invita es el "anfitrión" del minijuego (manda el estado autoritativo).
import { MODES } from '../minigames/registry.js';
import { h } from '../core/util.js';

export class Invites {
  constructor(island) {
    this.island = island;
    this.game = island.game;
    this.pending = null;
    this.incoming = null;
    this.pendingTimer = null;
  }

  partnerOnline() {
    const s = this.game.session;
    return s.isOnline && s.status === 'online' && s.partnerOnline();
  }

  partnerName() {
    return this.game.session.partner()?.name || 'tu pareja';
  }

  propose(key, { auto = false } = {}) {
    const g = this.game;
    const M = MODES[key];
    if (!M) {
      g.ui.toast('¡Muy pronto en la isla! ✨');
      return;
    }
    if (g.mode || this.pending) return;
    const info = M.info;
    const together = this.partnerOnline();
    const opts = info.options.filter((o) => (o.together ? together : !o.onlyTogether));
    const m = g.ui.modal({
      title: `${info.icon} ${auto && info.autoTitle ? info.autoTitle : info.name}`,
      narrow: true,
      render: (body) => {
        const desc = auto && info.autoText ? info.autoText : info.desc;
        if (desc) body.appendChild(h('p', { class: 'center', style: { margin: '0 0 12px' } }, desc));
        const list = h('div', { class: 'list' });
        for (const o of opts) {
          list.appendChild(
            h('button', {
              class: `btn wide ${o.together ? 'pink' : 'sky'}`,
              style: { flexDirection: 'column', gap: '2px' },
              onclick: () => {
                m.close();
                this.choose(key, o);
              },
            }, o.label, o.sub ? h('small', { style: { fontSize: '12px', opacity: 0.8, fontWeight: 700 } }, o.sub) : null)
          );
        }
        if (auto) list.appendChild(h('button', { class: 'btn wide', onclick: () => m.close() }, 'Hoy no, gracias'));
        body.appendChild(list);
        if (!together && info.options.some((o) => o.together)) {
          body.appendChild(h('p', { class: 'muted center', style: { fontSize: '13px', marginTop: '10px' } }, g.session.isOnline ? 'Cuando tu pareja esté en la isla podrán jugar juntos 💞' : 'Crea una sala para jugar con tu pareja 💞'));
        }
        const rec = info.recordText?.(g.world.data);
        if (rec) body.appendChild(h('p', { class: 'muted center', style: { fontSize: '13px', margin: '8px 0 0' } }, rec));
      },
    });
  }

  choose(key, o) {
    const g = this.game;
    if (o.together) {
      const id = Math.random().toString(36).slice(2, 8);
      this.pending = { id, key, opt: o.key };
      g.session.relay({ k: 'inv', id, mg: key, opt: o.key, name: g.profile.name });
      this.waitModal = g.ui.modal({
        title: 'Invitación enviada 💌',
        narrow: true,
        onClose: () => {
          if (this.pending && this.pending.id === id) {
            g.session.relay({ k: 'invCancel', id });
            this.pending = null;
            clearTimeout(this.pendingTimer);
          }
        },
        render: (body) => {
          body.append(
            h('div', { class: 'center', style: { fontSize: '44px' } }, '💌'),
            h('p', { class: 'center' }, `Esperando a que ${this.partnerName()} acepte…`),
            h('div', { class: 'menu-row' }, h('button', { class: 'btn small', onclick: () => this.waitModal?.close() }, 'Cancelar'))
          );
        },
      });
      clearTimeout(this.pendingTimer);
      this.pendingTimer = setTimeout(() => {
        if (this.pending?.id === id) {
          this.waitModal?.close();
          g.ui.toast('No hubo respuesta… inténtenlo otra vez 💤');
        }
      }, 30000);
    } else {
      this.launch(key, o.key, { host: true, seed: Math.floor(Math.random() * 1e9), partnerId: null });
    }
  }

  onRelay(from, d) {
    const g = this.game;
    switch (d.k) {
      case 'inv': {
        const M = MODES[d.mg];
        if (g.mode || this.island.cine || !M) {
          g.session.relay({ k: 'invNo', id: d.id, busy: true });
          return;
        }
        if (this.pending) {
          // los dos invitaron a la vez: gana la invitación recibida
          const mine = this.pending;
          this.pending = null;
          clearTimeout(this.pendingTimer);
          this.waitModal?.close();
          g.session.relay({ k: 'invCancel', id: mine.id });
        }
        if (this.incoming) {
          this.incoming.answered = true;
          this.incoming.modal.close();
        }
        const o = M.info.options.find((x) => x.key === d.opt);
        g.audio.sfx('bell');
        const inc = { id: d.id, from, answered: false };
        this.incoming = inc;
        inc.modal = g.ui.modal({
          title: `${M.info.icon} ¡Invitación!`,
          narrow: true,
          onClose: () => {
            if (this.incoming === inc && !inc.answered) {
              inc.answered = true;
              g.session.relay({ k: 'invNo', id: d.id });
            }
            if (this.incoming === inc) this.incoming = null;
          },
          render: (body) => {
            body.append(
              h('p', { class: 'center', style: { fontSize: '19px', margin: '4px 0' } }, `${d.name || 'Tu pareja'} te invita a jugar ${M.info.name}`),
              o ? h('p', { class: 'center muted', style: { margin: '4px 0 12px' } }, o.label) : null,
              h('div', { class: 'menu-row' },
                h('button', {
                  class: 'btn mint',
                  onclick: () => {
                    inc.answered = true;
                    inc.modal.close();
                    g.session.relay({ k: 'invOk', id: d.id });
                    g.ui.toast('¡Vamos! ✨', 'mint', 1500);
                  },
                }, '¡Sí, vamos!'),
                h('button', { class: 'btn', onclick: () => inc.modal.close() }, 'Ahora no')
              )
            );
          },
        });
        setTimeout(() => {
          if (this.incoming === inc && !inc.answered) inc.modal.close();
        }, 28000);
        break;
      }
      case 'invCancel':
        if (this.incoming && this.incoming.id === d.id) {
          this.incoming.answered = true;
          this.incoming.modal.close();
          g.ui.toast('La invitación se canceló');
        }
        break;
      case 'invOk': {
        const p = this.pending;
        if (!p || p.id !== d.id) return;
        this.pending = null;
        clearTimeout(this.pendingTimer);
        this.waitModal?.close();
        const seed = Math.floor(Math.random() * 1e9);
        g.session.relay({ k: 'start', id: d.id, mg: p.key, opt: p.opt, seed });
        this.launch(p.key, p.opt, { host: true, seed, partnerId: from });
        break;
      }
      case 'invNo': {
        const p = this.pending;
        if (!p || p.id !== d.id) return;
        this.pending = null;
        clearTimeout(this.pendingTimer);
        this.waitModal?.close();
        g.ui.toast(d.busy ? `${this.partnerName()} está ocupad@ ahorita 💭` : `${this.partnerName()} dijo: ahora no 💤`, '', 2600);
        break;
      }
      case 'start':
        if (g.mode || !MODES[d.mg]) return;
        this.launch(d.mg, d.opt, { host: false, seed: d.seed, partnerId: from });
        break;
      default:
        break;
    }
  }

  launch(key, opt, ctx) {
    const g = this.game;
    const M = MODES[key];
    if (!M) return;
    g.ui.closeAll();
    if (this.island.sitting) this.island.standUp();
    g.startMode(M, { opt, host: ctx.host, seed: ctx.seed, partnerId: ctx.partnerId || null, together: !!ctx.partnerId });
  }

  // Al caer la noche: algunas veces llegan los Gruñones.
  nightfall() {
    const g = this.game, d = this.island.data;
    if (!d.settings.defense || g.mode || this.island.cine || !MODES.defensa) return;
    if (!g.session.isHost()) return;
    if (Math.random() > 0.7) return;
    setTimeout(() => {
      if (!g.mode && !this.island.paused && !g.ui.modalOpen) this.propose('defensa', { auto: true });
    }, 2500);
  }

  dispose() {
    clearTimeout(this.pendingTimer);
  }
}
