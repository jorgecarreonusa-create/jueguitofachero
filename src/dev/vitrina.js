// Vitrina para revisar modelos (solo desarrollo): abre /?vitrina
import * as THREE from 'three';
import { Avatar } from '../player/avatar.js';
import { buildPet } from '../player/pet.js';
import { DEFAULT_LOOKS, DEFAULT_PETS } from '../core/storage.js';

export function vitrina() {
  document.body.innerHTML = '';
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.setSize(innerWidth, innerHeight);
  document.body.appendChild(r.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9f3ff');
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8e8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 50);
  const q = new URLSearchParams(location.search).get('vitrina') || 'todos';
  const items = [];
  if (q === 'todos' || q === 'avatares') {
    const a = new Avatar(DEFAULT_LOOKS.jorge, 'Sheggy');
    a.root.position.set(-0.75, 0, 0);
    const b = new Avatar(DEFAULT_LOOKS.nayo, 'Nayo');
    b.root.position.set(0.75, 0, 0);
    items.push(a, b);
    scene.add(a.root, b.root);
  }
  if (q === 'todos' || q === 'mascotas') {
    const x0 = q === 'todos' ? 0 : 0;
    for (const [i, P] of [DEFAULT_PETS.jorge, DEFAULT_PETS.nayo].entries()) {
      const m = buildPet(P.kind, P.color, P.accent);
      m.position.set((i ? 0.5 : -0.5) + x0, 0, q === 'todos' ? 1.0 : 0);
      m.rotation.y = i ? -0.35 : 0.35;
      scene.add(m);
    }
  }
  const zoom = q === 'mascotas' ? 2.4 : 5.2;
  const tgt = new THREE.Vector3(0, q === 'mascotas' ? 0.32 : 0.75, 0.3);
  let ang = 0;
  const loop = () => {
    const spin = new URLSearchParams(location.search).get('ang');
    ang = spin ? Number(spin) : ang;
    cam.position.set(tgt.x + Math.sin(ang) * zoom, tgt.y + 0.6, tgt.z + Math.cos(ang) * zoom);
    cam.lookAt(tgt);
    for (const it of items) it.update?.(1 / 60, { speed: 0, onGround: true });
    r.render(scene, cam);
    requestAnimationFrame(loop);
  };
  loop();
  window.__vitrina = { setAng: (a) => (ang = a) };
}
