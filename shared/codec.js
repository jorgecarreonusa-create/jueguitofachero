// Compresión simple (RLE) + base64 que funciona igual en navegador y Node.

export function rleEncode(arr) {
  const out = [];
  let i = 0;
  const n = arr.length;
  while (i < n) {
    const v = arr[i];
    let run = 1;
    while (i + run < n && arr[i + run] === v && run < 255) run++;
    out.push(run, v);
    i += run;
  }
  return Uint8Array.from(out);
}

export function rleDecode(bytes, size) {
  const out = new Uint8Array(size);
  let p = 0;
  for (let i = 0; i + 1 < bytes.length && p < size; i += 2) {
    const run = bytes[i], v = bytes[i + 1];
    const end = Math.min(size, p + run);
    out.fill(v, p, end);
    p = end;
  }
  return out;
}

const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256);
for (let i = 0; i < ALPH.length; i++) LOOKUP[ALPH.charCodeAt(i)] = i;

export function toBase64(bytes) {
  let s = '';
  let i = 0;
  const n = bytes.length;
  const parts = [];
  for (; i + 2 < n; i += 3) {
    const t = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    s += ALPH[(t >> 18) & 63] + ALPH[(t >> 12) & 63] + ALPH[(t >> 6) & 63] + ALPH[t & 63];
    if (s.length > 8192) { parts.push(s); s = ''; }
  }
  const rem = n - i;
  if (rem === 1) {
    const t = bytes[i] << 16;
    s += ALPH[(t >> 18) & 63] + ALPH[(t >> 12) & 63] + '==';
  } else if (rem === 2) {
    const t = (bytes[i] << 16) | (bytes[i + 1] << 8);
    s += ALPH[(t >> 18) & 63] + ALPH[(t >> 12) & 63] + ALPH[(t >> 6) & 63] + '=';
  }
  parts.push(s);
  return parts.join('');
}

export function fromBase64(str) {
  let len = str.length;
  while (len > 0 && str[len - 1] === '=') len--;
  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const a = LOOKUP[str.charCodeAt(i)];
    const b = LOOKUP[str.charCodeAt(i + 1)];
    const c = i + 2 < len ? LOOKUP[str.charCodeAt(i + 2)] : 0;
    const d = i + 3 < len ? LOOKUP[str.charCodeAt(i + 3)] : 0;
    const t = (a << 18) | (b << 12) | (c << 6) | d;
    if (p < outLen) out[p++] = (t >> 16) & 255;
    if (p < outLen) out[p++] = (t >> 8) & 255;
    if (p < outLen) out[p++] = t & 255;
  }
  return out;
}

export function packBytes(arr) {
  return toBase64(rleEncode(arr));
}
export function unpackBytes(str, size) {
  return rleDecode(fromBase64(str || ''), size);
}
