// Modo foto: captura la escena con un marquito tierno y permite descargarla o compartirla.
import { h, downloadBlob } from '../core/util.js';

const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Arial Rounded MT Bold', system-ui, sans-serif";

function roundRect(g, x, y, w, hh, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + hh, r);
  g.arcTo(x + w, y + hh, x, y + hh, r);
  g.arcTo(x, y + hh, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawHeart(g, x, y, s, color) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, 0.35);
  g.bezierCurveTo(-0.9, -0.25, -0.45, -0.95, 0, -0.45);
  g.bezierCurveTo(0.45, -0.95, 0.9, -0.25, 0, 0.35);
  g.fill();
  g.restore();
}

function drawStar(g, x, y, r, color) {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.restore();
}

// Dibuja la escena y devuelve un canvas con marco.
export function capturePhoto(renderer, scene, camera, { title = 'Isla Nube', sub = '', warm = false } = {}) {
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const maxSide = 1600;
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const pw = Math.round(src.width * k), ph = Math.round(src.height * k);
  const pad = Math.round(pw * 0.035);
  const bottom = Math.round(ph * 0.16);
  const c = document.createElement('canvas');
  c.width = pw + pad * 2;
  c.height = ph + pad + bottom;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, c.width, c.height);
  if (warm) {
    grd.addColorStop(0, '#fff3e3');
    grd.addColorStop(1, '#ffe0cc');
  } else {
    grd.addColorStop(0, '#fff6fb');
    grd.addColorStop(1, '#eef6ff');
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, c.width, c.height);
  g.save();
  roundRect(g, pad, pad, pw, ph, pad * 0.6);
  g.clip();
  g.drawImage(src, 0, 0, src.width, src.height, pad, pad, pw, ph);
  g.restore();
  // decoraciones
  const deco = warm ? ['#e7a36b', '#ffb3c7', '#f2cf6b'] : ['#ffb3c7', '#a9d8ff', '#cdb8f5', '#ffe27a'];
  for (let i = 0; i < 7; i++) {
    const x = pad + ((i + 0.5) / 7) * pw + (Math.sin(i * 7.3) * pw) / 30;
    const y = pad + ph + bottom * (0.2 + 0.15 * Math.sin(i * 3.1));
    if (i % 2) drawHeart(g, x, y, bottom * 0.13, deco[i % deco.length]);
    else drawStar(g, x, y, bottom * 0.07, deco[i % deco.length]);
  }
  g.fillStyle = warm ? '#7a4526' : '#5a4668';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(bottom * 0.34)}px ${FONT}`;
  g.fillText(title, c.width / 2, pad + ph + bottom * 0.5);
  if (sub) {
    g.font = `700 ${Math.round(bottom * 0.2)}px ${FONT}`;
    g.globalAlpha = 0.75;
    g.fillText(sub, c.width / 2, pad + ph + bottom * 0.8);
    g.globalAlpha = 1;
  }
  return c;
}

export function fileStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

// Ventana para ver, descargar o compartir la foto.
export function showPhoto(game, canvas, { name = 'foto', title = '📷 ¡Foto lista!', onClose } = {}) {
  const url = canvas.toDataURL('image/jpeg', 0.9);
  const filename = `isla-nube-${name}-${fileStamp()}.jpg`;
  const getBlob = () => new Promise((res) => canvas.toBlob((b) => res(b), 'image/jpeg', 0.92));
  game.ui.modal({
    title,
    narrow: false,
    onClose,
    render: (body) => {
      body.appendChild(h('img', { src: url, style: { width: '100%', maxHeight: '52vh', objectFit: 'contain', borderRadius: '14px', display: 'block', margin: '0 auto' } }));
      const row = h('div', { class: 'menu-row', style: { marginTop: '10px' } });
      row.appendChild(
        h('button', {
          class: 'btn pink',
          onclick: async () => {
            const b = await getBlob();
            downloadBlob(b, filename);
            game.ui.toast('Foto guardada en Descargas 💾');
          },
        }, '⬇️ Descargar')
      );
      if (navigator.canShare) {
        row.appendChild(
          h('button', {
            class: 'btn sky',
            onclick: async () => {
              try {
                const b = await getBlob();
                const file = new File([b], filename, { type: 'image/jpeg' });
                if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'Isla Nube' });
                else downloadBlob(b, filename);
              } catch {}
            },
          }, '📤 Compartir')
        );
      }
      body.appendChild(row);
    },
  });
}
