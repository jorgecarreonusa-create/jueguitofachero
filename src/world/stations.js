// Estaciones fijas de la isla: minijuegos, buzón, campanita y lucero.
import * as THREE from 'three';
import { STATIONS } from '../../shared/constants.js';
import { stationMesh, toonMat, textSprite, disposeObject } from './models.js';

const ACTIONS = {
  padel: '🎾 Jugar pádel',
  asado: '🍖 Hacer un asado',
  escondidas: '👀 Jugar a las escondidas',
  portal: '🧭 Ir de expedición',
  campana: '🔔 Tocar la campanita',
  lucero: '✨ Ver el Lucero',
  buzon: '💌 Abrir el buzón',
  carrera: '☁️ Carrera de nubes',
  karts: '🏎️ Carrera de carritos',
};
const ROT = { padel: Math.PI / 2, asado: Math.PI, portal: Math.PI / 2, escondidas: 0.4, campana: 0, buzon: -0.5, carrera: 0, karts: 0.3 };

export class Stations {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.list = [];
    for (const [key, s] of Object.entries(STATIONS)) {
      const mesh = stationMesh(key);
      if (!mesh) continue;
      const root = new THREE.Group();
      root.position.set(s.x + 0.5, 12, s.z + 0.5);
      root.rotation.y = ROT[key] || 0;
      root.add(mesh);
      if (key !== 'lucero' && key !== 'buzon') {
        const label = textSprite(s.label, { size: 30, scale: 0.0075, bg: 'rgba(255,255,255,0.8)' });
        label.position.set(0, key === 'portal' ? 4.1 : key === 'asado' ? 3.2 : 2.9, 0);
        root.add(label);
      }
      this.group.add(root);
      this.list.push({ key, s, root, mesh, action: ACTIONS[key], pos: new THREE.Vector3(s.x + 0.5, 12, s.z + 0.5) });
    }
    // brillo del lucero y del portal
    const lucero = this.list.find((x) => x.key === 'lucero');
    if (lucero) {
      this.luceroGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xfff6c0 }));
      this.luceroGem.scale.y = 1.4;
      this.luceroGem.position.y = 2.15;
      lucero.root.add(this.luceroGem);
    }
    const portal = this.list.find((x) => x.key === 'portal');
    if (portal) {
      this.portalMat = new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float t; varying vec2 vUv; void main(){ vec2 p = vUv-0.5; float r = length(p)*2.0; if (r>1.0) discard; float a = atan(p.y,p.x);
          float s = sin(a*3.0 + r*10.0 - t*3.0)*0.5+0.5; vec3 c = mix(vec3(1.0,0.78,0.88), vec3(0.8,0.75,1.0), s); c = mix(c, vec3(1.0), (1.0-r)*0.5);
          gl_FragColor = vec4(c, 0.9 - r*0.3);
          #include <colorspace_fragment>
        }`,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), this.portalMat);
      disc.position.y = 1.9;
      portal.root.add(disc);
    }
    this.t = 0;
  }

  nearest(p, radius = 2.8) {
    let best = null, bd = radius;
    for (const st of this.list) {
      const r = radius + (st.s.r || 0) * 0.8;
      const d = Math.hypot(p.x - st.pos.x, p.z - st.pos.z);
      if (d < r && Math.abs(p.y - 12) < 4 && d - (st.s.r || 0) * 0.8 < bd) {
        bd = d - (st.s.r || 0) * 0.8;
        best = st;
      }
    }
    return best;
  }

  get(key) {
    return this.list.find((s) => s.key === key);
  }

  update(dt) {
    this.t += dt;
    if (this.luceroGem) {
      this.luceroGem.rotation.y += dt * 0.8;
      this.luceroGem.position.y = 2.15 + Math.sin(this.t * 1.5) * 0.12;
    }
    if (this.portalMat) this.portalMat.uniforms.t.value = this.t;
  }

  dispose() {
    this.scene.remove(this.group);
    disposeObject(this.group);
  }
}
