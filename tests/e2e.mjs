// Prueba de punta a punta con dos celulares simulados (Playwright):
// crear sala, unirse, moverse con el joystick, poner un bloque con el dedo,
// ver que el otro lo ve, perder la señal y reconectar, el corazón escondido,
// y entrar/salir de todos los minijuegos sin fugas de memoria.
//
//   npm run build && npm test
//
// Usa Chrome o Edge instalados (o el Chromium de Playwright si existe).
import { spawn, execSync } from 'child_process';
import { existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3123;
const URL = `http://localhost:${PORT}/`;
const OUT = join(ROOT, 'test-results');
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0, passes = 0;
function check(name, ok, extra = '') {
  if (ok) passes++;
  else fails++;
  console.log(`${ok ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
}

// ---------- servidor ----------
if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
  console.log('Compilando el juego…');
  execSync('npx vite build', { cwd: ROOT, stdio: 'inherit' });
}
const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
server.stderr.on('data', (d) => process.stderr.write(d));
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(URL)).ok) break;
  } catch {}
  await sleep(200);
}

async function launch() {
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, args });
    } catch {}
  }
  throw new Error('No encontré Chrome, Edge ni Chromium para las pruebas');
}
const browser = await launch();

async function phone(who, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(m.text()));
  await page.goto(URL);
  await page.waitForFunction(() => window.__isla);
  await page.locator(`button[data-who=${who}]`).click();
  await page.getByText('¡Listo!').click();
  await page.waitForFunction(() => window.__isla.profile);
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, errors, cdp };
}
const ev = (P, fn, arg) => P.page.evaluate(fn, arg);

// arrastra el joystick con el dedo (eventos táctiles reales)
async function joystick(P, dx, dy, ms) {
  const x0 = 110, y0 = (P.page.viewportSize().height * 0.7) | 0;
  const pt = (x, y) => [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }];
  await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
  for (let i = 1; i <= 5; i++) {
    await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (dx * i) / 5, y0 + (dy * i) / 5) });
    await sleep(16);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + dx + (Date.now() % 2), y0 + dy) });
    await sleep(60);
  }
  await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

// arrastra en la mitad derecha para mover la cámara
async function look(P, dx, dy) {
  const vp = P.page.viewportSize();
  const x0 = (vp.width * 0.62) | 0, y0 = (vp.height * 0.4) | 0;
  const pt = (x, y) => [{ x, y, id: 2, radiusX: 8, radiusY: 8, force: 1 }];
  await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
  for (let i = 1; i <= 8; i++) {
    await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (dx * i) / 8, y0 + (dy * i) / 8) });
    await sleep(20);
  }
  await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
}

// toca la pantalla justo encima de un bloque del mundo
async function tapBlockTop(P, x, y, z) {
  const s = await ev(P, ([x, y, z]) => {
    const g = window.__isla;
    const v = g.island.ctrl.pos.clone().set(x + 0.5, y + 1, z + 0.5).project(g.camera);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }, [x, y, z]);
  await P.page.touchscreen.tap(s.x, s.y);
}

try {
  // ---------- 1. sala ----------
  const A = await phone('jorge', { width: 844, height: 390 });
  const B = await phone('nayo', { width: 915, height: 412 });
  await ev(A, () => window.__isla.startOnline(true));
  await A.page.waitForFunction(() => window.__isla.session.code, null, { timeout: 15000 });
  const code = await ev(A, () => window.__isla.session.code);
  check('Se crea una sala con código de 4 letras', /^[A-Z]{4}$/.test(code), code);
  await ev(B, (c) => window.__isla.startOnline(false, c), code);
  await B.page.waitForFunction(() => window.__isla.island && window.__isla.session.status === 'online', null, { timeout: 15000 });
  await A.page.waitForFunction(() => window.__isla.island && [...window.__isla.island.remotes.values()].some((r) => r.hasState), null, { timeout: 15000 });
  await sleep(1500);
  for (const P of [A, B]) await ev(P, () => window.__isla.ui.closeAll());
  check('Nayo entra a la sala de Sheggy', (await ev(B, () => window.__isla.session.code)) === code);
  const seeEach = await Promise.all([A, B].map((P) => ev(P, () => [...window.__isla.island.remotes.values()].some((r) => r.avatar.root.visible))));
  check('Los dos se ven en la isla', seeEach.every(Boolean));
  const sameWorld = await Promise.all([A, B].map((P) => ev(P, () => window.__isla.world.worldId)));
  check('Comparten la misma isla', sameWorld[0] === sameWorld[1]);

  // ---------- 2. moverse con el joystick ----------
  const a0 = await ev(A, () => window.__isla.island.ctrl.pos.toArray());
  const seenBefore = await ev(B, () => [...window.__isla.island.remotes.values()][0].pos.toArray());
  await joystick(A, 0, -60, 1200);
  await sleep(700);
  const a1 = await ev(A, () => window.__isla.island.ctrl.pos.toArray());
  const seenAfter = await ev(B, () => [...window.__isla.island.remotes.values()][0].pos.toArray());
  const moved = Math.hypot(a1[0] - a0[0], a1[2] - a0[2]);
  check('Sheggy camina con el joystick', moved > 2, `${moved.toFixed(1)} bloques`);
  const err = Math.hypot(seenAfter[0] - a1[0], seenAfter[2] - a1[2]);
  check('Nayo ve a Sheggy moverse', Math.hypot(seenAfter[0] - seenBefore[0], seenAfter[2] - seenBefore[2]) > 2 && err < 1.2, `diferencia ${err.toFixed(2)}`);

  // ---------- 3. poner un bloque con el dedo ----------
  // mira un poco hacia abajo, como para construir
  const p0 = await ev(A, () => window.__isla.island.rig.pitch);
  await look(A, 0, 70);
  const p1 = await ev(A, () => window.__isla.island.rig.pitch);
  check('Arrastrar a la derecha mueve la cámara', p1 > p0 + 0.15, `${p0.toFixed(2)} → ${p1.toFixed(2)}`);
  // el bloque de la barra rápida: tablones (casilla 2)
  await A.page.locator('.hotbar .slot').nth(1).tap();
  await sleep(300);
  // busca suelo libre frente a Sheggy, al alcance y que no quede tapado por
  // botones (como lo haría una persona)
  const target = await ev(A, () => {
    const g = window.__isla, isl = g.island, c = isl.ctrl, v = isl.mainVoxel;
    for (let d = 2; d <= 5; d += 0.5) {
      for (const side of [0, -1, 1]) {
        const fx = -Math.sin(isl.rig.yaw), fz = -Math.cos(isl.rig.yaw);
        const x = Math.floor(c.pos.x + fx * d - fz * side), z = Math.floor(c.pos.z + fz * d + fx * side);
        const y = v.groundBelow(x + 0.5, 30, z + 0.5) - 1;
        if (v.get(x, y + 1, z) !== 0 || v.get(x, y + 2, z) !== 0) continue;
        const p = c.pos.clone().set(x + 0.5, y + 1, z + 0.5).project(g.camera);
        const sx = ((p.x + 1) / 2) * innerWidth, sy = ((1 - p.y) / 2) * innerHeight;
        if (p.z > 1 || sx < 0 || sy < 0 || sx > innerWidth || sy > innerHeight) continue;
        const under = document.elementFromPoint(sx, sy);
        if (!under || !(under.tagName === 'CANVAS' || under.classList.contains('look-zone'))) continue;
        // que se vea: sin una florecita o un mueble entre la cámara y el suelo
        const o = g.camera.position.clone();
        const hit = isl.pick(o, c.pos.clone().set(x + 0.5, y + 1, z + 0.5).sub(o).normalize());
        if (!hit || hit.x !== x || hit.y !== y || hit.z !== z || hit.ny !== 1) continue;
        return [x, y, z];
      }
    }
    return null;
  });
  if (!target) throw new Error('no encontré suelo libre a la vista para poner un bloque');
  const placedId = await ev(A, () => window.__isla.profile.hotbar[window.__isla.island.sel]);
  await tapBlockTop(A, ...target);
  await sleep(1200);
  const [tx, ty, tz] = target;
  const onA = await ev(A, ([x, y, z]) => window.__isla.island.mainVoxel.get(x, y + 1, z), target);
  const onB = await ev(B, ([x, y, z]) => window.__isla.island.mainVoxel.get(x, y + 1, z), target);
  check('Sheggy pone un bloque tocando el suelo', onA === placedId && onA > 0, `id ${onA}`);
  check('Nayo ve el bloque nuevo', onA > 0 && onB === onA);

  // ---------- 4. se va la señal y vuelve ----------
  await B.ctx.setOffline(true);
  await ev(B, () => window.__isla.session.ws && window.__isla.session.ws.close());
  await sleep(1500);
  const offStatus = await ev(B, () => window.__isla.session.status);
  check('Sin señal, el juego de Nayo avisa que reconecta', ['reconnecting', 'waking', 'connecting'].includes(offStatus), offStatus);
  // mientras tanto Sheggy rompe el bloque que puso
  await ev(A, ([x, y, z]) => window.__isla.session.sendOp({ t: 'b', x, y: y + 1, z, id: 0 }), target);
  await sleep(500);
  await B.ctx.setOffline(false);
  await B.page.waitForFunction(() => window.__isla.session.status === 'online', null, { timeout: 25000 }).catch(() => {});
  await sleep(1500);
  check('Nayo se reconecta sola a la misma sala', (await ev(B, () => [window.__isla.session.status, window.__isla.session.code].join(' '))) === `online ${code}`);
  check('Al volver, Nayo recibe lo que cambió mientras no tenía señal', (await ev(B, ([x, y, z]) => window.__isla.island.mainVoxel.get(x, y + 1, z), target)) === 0);
  check('Sheggy sigue viendo a Nayo', await ev(A, () => [...window.__isla.island.remotes.values()].some((r) => r.online && r.avatar.root.visible)));

  // ---------- 5. el corazón de madera ----------
  const heartBreak = await ev(B, () => {
    const g = window.__isla, H = g.island.heart;
    return { exists: !!H && !!H.group && H.group.visible !== false, inScene: !!H.group.parent };
  });
  check('El corazón de madera está en la isla', heartBreak.exists && heartBreak.inScene);
  const before = await ev(B, () => { const v = window.__isla.island.mainVoxel; return [v.get(47, 13, 20), v.get(48, 12, 16)]; });
  await ev(B, () => {
    const s = window.__isla.session;
    s.sendOp({ t: 'b', x: 47, y: 13, z: 20, id: 3 }); // tapar la entrada
    s.sendOp({ t: 'b', x: 48, y: 12, z: 16, id: 3 });
  });
  await sleep(800);
  const after = await Promise.all([A, B].map((P) => ev(P, () => { const v = window.__isla.island.mainVoxel; return [v.get(47, 13, 20), v.get(48, 12, 16)]; })));
  check('Nadie puede tapar ni romper la cueva del corazón', after.every((a) => a.join() === before.join()));
  // Nayo entra a la cueva: aparece "15 de julio"
  await ev(B, () => {
    const g = window.__isla, HP = g.island.heart.group.position;
    g.island.ctrl.teleport(HP.x, 12, HP.z + 2.2);
    g.island.rig.yaw = 0;
  });
  await B.page.waitForSelector('.special-date', { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  const date = await ev(B, () => {
    const el = document.querySelector('.special-date');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: el.innerText, size: parseFloat(getComputedStyle(el).fontSize), w: r.width, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
  });
  await B.page.screenshot({ path: join(OUT, 'corazon-celular.png') });
  check('Al encontrarlo se lee "15 de julio" en grande', !!date && date.text.includes('15 de julio') && date.size >= 28 && date.inView, date ? `${date.size}px` : 'no apareció');
  await sleep(9000);
  check('El corazón se guarda en el álbum', await ev(B, () => !!window.__isla.world.data.album['especial:corazon'] || Object.keys(window.__isla.world.data.album).some((k) => k.includes('corazon'))));

  check('Sin errores en la consola (sala)', A.errors.length + B.errors.length === 0, [...A.errors, ...B.errors].slice(0, 3).join(' | '));
  await A.ctx.close();
  await B.ctx.close();

  // ---------- 6. minijuegos: entrar y salir sin fugas ----------
  const C = await phone('otro', { width: 844, height: 390 });
  await ev(C, () => window.__isla.startSolo());
  await C.page.waitForFunction(() => window.__isla.island && window.__isla.island.started, null, { timeout: 20000 }).catch(() => {});
  await sleep(2500);
  const runAll = () => ev(C, async () => {
    const g = window.__isla;
    const MODES = g.modes;
    const keys = Object.keys(MODES);
    const done = [];
    for (const key of keys) {
      g.ui.closeAll();
      const opt = MODES[key].info.options.find((o) => !o.onlyTogether);
      if (!opt) continue;
      g.island.invites.launch(key, opt.key, { host: true, seed: 1234 });
      await new Promise((r) => setTimeout(r, 2600));
      const ok = g.mode && g.mode.key === key;
      g.ui.closeAll();
      if (g.mode) g.mode.finish();
      await new Promise((r) => setTimeout(r, 1500));
      done.push(`${key}:${ok ? 'ok' : 'falló'}`);
    }
    return { done, mem: { ...g.renderer.info.memory }, mode: !!g.mode, away: !!g.island.away };
  });
  // la primera vuelta crea cachés que se reutilizan (modelos de muebles,
  // letreros…); después, entrar y salir no debe dejar nada colgado
  const r0 = await runAll();
  const r1 = await runAll();
  const r2 = await runAll();
  check('Todos los minijuegos abren y cierran', r0.done.every((d) => d.endsWith(':ok')) && !r2.mode && !r2.away, r0.done.join(' '));
  check('Sin fugas de memoria al entrar y salir varias veces', r2.mem.geometries <= r1.mem.geometries && r2.mem.textures <= r1.mem.textures, `${JSON.stringify(r1.mem)} → ${JSON.stringify(r2.mem)}`);
  check('Sin errores en la consola (minijuegos)', C.errors.length === 0, C.errors.slice(0, 3).join(' | '));
  await C.ctx.close();
} catch (e) {
  fails++;
  console.log('❌ La prueba se detuvo:', e.message);
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${passes} bien, ${fails} mal`);
process.exit(fails ? 1 : 0);
