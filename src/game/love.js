// Fechas de Sheggy (Jorge) y Nayo: el primer beso (16 de mayo de 2026, en la
// tablita del corazón de madera) y el día que se hicieron novios (15 de julio
// de 2026). Para probar otra fecha: ?dia=MM-DD o ?dia=AAAA-MM-DD en la dirección.
export const FIRST_KISS = { y: 2026, m: 5, d: 16, label: '16 de mayo de 2026' };
export const NOVIOS = { y: 2026, m: 7, d: 15, label: '15 de julio de 2026' };

export function today() {
  const now = new Date();
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('dia') : null;
  if (q && /^(\d{4}-)?\d{1,2}-\d{1,2}$/.test(q)) {
    const parts = q.split('-').map(Number);
    if (parts.length === 3) return { y: parts[0], m: parts[1], d: parts[2] };
    return { y: now.getFullYear(), m: parts[0], d: parts[1] };
  }
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

const dayNum = (t) => Math.floor(Date.UTC(t.y, t.m - 1, t.d) / 86400000);
export const daysSince = (date, t = today()) => dayNum(t) - dayNum(date);
export function monthsSince(date, t = today()) {
  let n = (t.y - date.y) * 12 + (t.m - date.m);
  if (t.d < date.d) n--;
  return n;
}

// "💗 150 días de novios · 💋 210 días desde el primer beso"
export function loveLine(t = today()) {
  const dn = daysSince(NOVIOS, t), dk = daysSince(FIRST_KISS, t);
  if (dk < 0) return '';
  const kiss = `💋 ${dk} día${dk === 1 ? '' : 's'} desde el primer beso`;
  if (dn < 0) return kiss;
  return `💗 ${dn} día${dn === 1 ? '' : 's'} de novios · ${kiss}`;
}
