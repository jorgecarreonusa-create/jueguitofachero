// HUD de la isla: estrellitas, nivel, pareja, botones táctiles y barra rápida.
import { h } from '../core/util.js';
import { BLOCKS } from '../../shared/blocks.js';
import { levelProgress, EMOTES, isUnlocked, questsFor, questProgress } from '../game/progression.js';

export class Hud {
  constructor(island) {
    this.island = island;
    this.game = island.game;
    const g = this.game;
    this.el = h('div', { class: 'pass', style: { position: 'absolute', inset: 0, zIndex: 5 } });
    g.uiRoot.appendChild(this.el);

    // arriba
    this.starsChip = h('div', { class: 'chip' }, '⭐ ', (this.starsTxt = h('span', {}, '0')));
    this.levelChip = h('div', { class: 'chip', style: { flexDirection: 'column', alignItems: 'stretch', gap: '2px', padding: '5px 12px' } },
      (this.levelTxt = h('span', { style: { fontSize: '13px' } }, 'Isla nv. 1')),
      h('div', { class: 'bar', style: { width: '86px', height: '7px', marginTop: '0' } }, (this.levelBar = h('div', { style: { width: '0%' } })))
    );
    this.partnerChip = h('div', { class: 'chip', onclick: () => island.showRoomCode() }, (this.partnerDot = h('span', { class: 'dot' })), (this.partnerTxt = h('span', {}, 'Solo')));
    this.timeChip = h('div', { class: 'chip' }, (this.timeTxt = h('span', {}, '☀️')));
    this.questChip = h('div', { class: 'chip', onclick: () => island.openPanel('misiones') }, '📜 ', (this.questTxt = h('span', {}, '0/3')));
    this.statusChip = h('div', { class: 'chip', style: { display: 'none' } }, h('span', { class: 'dot warn' }), (this.statusTxt = h('span', {}, 'Reconectando…')));
    const chips = h('div', { class: 'hud-chips' }, this.starsChip, this.levelChip, this.partnerChip, this.timeChip, this.questChip, this.statusChip);
    this.mailBadge = h('span', { class: 'badge', style: { display: 'none' } }, '1');
    this.btns = h('div', { class: 'hud-buttons' },
      h('button', { class: 'round-btn', title: 'Buzón', onclick: () => island.openPanel('buzon') }, '💌', this.mailBadge),
      (this.emoteBtn = h('button', { class: 'round-btn', title: 'Emotes', onclick: () => this.toggleEmotes() }, '😊')),
      h('button', { class: 'round-btn', title: 'Foto', onclick: () => island.photoMode() }, '📷'),
      (this.camBtn = h('button', { class: 'round-btn', title: 'Cámara', onclick: () => island.toggleCamera() }, '👁️')),
      h('button', { class: 'round-btn', title: 'Menú', onclick: () => island.openPanel('menu') }, '☰')
    );
    this.top = h('div', { class: 'hud-top' }, chips, this.btns);
    this.el.appendChild(this.top);

    // mira
    this.cross = h('div', { class: 'crosshair' });
    this.el.appendChild(this.cross);

    // botones de acción
    this.pad = h('div', { class: 'action-pad' });
    this.jumpBtn = h('div', { class: 'abtn jump' }, '⤴', h('small', {}, 'Saltar'));
    this.actBtn = h('div', { class: 'abtn act' }, (this.actIcon = h('span', {}, '⛏️')), (this.actLbl = h('small', {}, 'Romper')));
    this.altBtn = h('div', { class: 'abtn alt' }, '⛏️');
    this.pad.append(this.jumpBtn, this.actBtn, this.altBtn);
    g.input.bindButton(this.jumpBtn, 'jump');
    g.input.bindButton(this.actBtn, 'act');
    g.input.bindButton(this.altBtn, 'alt');
    this.el.appendChild(this.pad);

    // botón de interacción
    this.interactBtn = h('button', { class: 'interact-btn', style: { display: 'none' } }, '');
    this.interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      island.interact();
    });
    this.el.appendChild(this.interactBtn);

    // barra rápida
    this.hotbar = h('div', { class: 'hotbar' });
    this.el.appendChild(this.hotbar);
    this.slots = [];
    for (let i = 0; i < 7; i++) {
      const s = h('div', { class: 'slot' });
      s.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        island.selectSlot(i);
      });
      this.slots.push(s);
      this.hotbar.appendChild(s);
    }
    const more = h('div', { class: 'slot more' }, '🎒');
    more.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      island.openPanel('inventario');
    });
    this.hotbar.appendChild(more);
    this.emoteWheel = null;
    this.lastKey = '';
  }

  show(v) {
    this.el.style.display = v ? '' : 'none';
  }

  toggleEmotes() {
    if (this.emoteWheel) {
      this.emoteWheel.remove();
      this.emoteWheel = null;
      return;
    }
    const d = this.game.world.data;
    const wheel = h('div', { class: 'emote-wheel' });
    for (const e of EMOTES) {
      const ok = isUnlocked(d, 'emote:' + e.key);
      wheel.appendChild(
        h('button', {
          style: ok ? {} : { opacity: 0.35 },
          onclick: () => {
            if (!ok) {
              this.game.ui.toast('Desbloquéalo en la tienda 🛍️');
              return;
            }
            this.island.doEmote(e.key);
            this.toggleEmotes();
          },
        }, e.icon, h('small', {}, e.name))
      );
    }
    this.emoteWheel = wheel;
    this.el.appendChild(wheel);
  }

  setStatus(st) {
    const show = st === 'reconnecting' || st === 'waking' || st === 'connecting';
    this.statusChip.style.display = show ? '' : 'none';
    this.statusTxt.textContent = st === 'waking' ? 'Despertando la isla…' : 'Reconectando…';
  }

  setInteract(label) {
    if (label) {
      if (this.interactBtn.textContent !== label) this.interactBtn.textContent = label;
      this.interactBtn.style.display = '';
    } else this.interactBtn.style.display = 'none';
  }

  refreshHotbar() {
    const p = this.game.profile;
    const key = p.hotbar.join(',') + '|' + p.hotbar.map((id) => p.inv[id] || 0).join(',') + '|' + this.island.sel;
    if (key === this.lastKey) return;
    this.lastKey = key;
    p.hotbar.forEach((id, i) => {
      const s = this.slots[i];
      s.innerHTML = '';
      s.classList.toggle('sel', i === this.island.sel);
      if (!id) {
        s.appendChild(h('span', {}, '✋'));
        return;
      }
      s.appendChild(h('img', { src: this.island.iconFor(id), alt: BLOCKS[id]?.name || '' }));
      s.appendChild(h('span', { class: 'n' }, String(p.inv[id] || 0)));
      if (!(p.inv[id] > 0)) s.style.opacity = '0.45';
      else s.style.opacity = '';
    });
    const id = p.hotbar[this.island.sel];
    if (!id) {
      this.actIcon.textContent = '⛏️';
      this.actLbl.textContent = 'Romper';
      this.altBtn.style.display = 'none';
    } else {
      this.actIcon.textContent = '🧱';
      this.actLbl.textContent = 'Poner';
      this.altBtn.style.display = '';
    }
  }

  update() {
    const g = this.game, d = g.world.data;
    this.starsTxt.textContent = String(d.stars);
    const lp = levelProgress(d.islandXp);
    this.levelTxt.textContent = `Isla nv. ${lp.lv}`;
    this.levelBar.style.width = `${Math.round(lp.frac * 100)}%`;
    const s = g.session;
    if (s.mode === 'online') {
      const p = s.partner();
      this.partnerDot.className = `dot ${p && p.online ? 'on' : ''}`;
      this.partnerTxt.textContent = p ? `${p.name}${p.online ? '' : ' (fuera)'}` : `Sala ${s.code || '…'}`;
    } else {
      this.partnerDot.className = 'dot';
      this.partnerTxt.textContent = 'Modo solo';
    }
    this.timeTxt.textContent = this.island.timeLabel();
    const q = questsFor();
    let done = 0;
    for (const x of q.daily) if (questProgress(d, x, 'd') >= x.n) done++;
    this.questTxt.textContent = `${done}/3`;
    const unread = this.island.unreadNotes();
    this.mailBadge.style.display = unread ? '' : 'none';
    this.mailBadge.textContent = String(unread);
    this.refreshHotbar();
  }

  dispose() {
    this.el.remove();
  }
}
