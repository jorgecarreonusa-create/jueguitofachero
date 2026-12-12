// El corazón de madera tallado a mano, con "15 de julio" grabado.
// Vive siempre en la cuevita detrás de la cascada.
import * as THREE from 'three';
import { heartPath } from './models.js';
import { makeWoodTexture } from './textures.js';
import { HEART } from '../../shared/constants.js';

export const HEART_POS = new THREE.Vector3(HEART.x + 0.5, HEART.y + 1.62, HEART.z + 0.55);
export const HEART_DATE = '15 de julio';

function engravingTexture() {
  const W = 1024, H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // la textura cubre el frente del corazón (coordenadas de la forma)
  const wood = makeWoodTexture(512, 15);
  g.drawImage(wood, 0, 0, W, H);
  // suave brillo cálido al centro
  const glow = g.createRadialGradient(W / 2, H * 0.52, 30, W / 2, H * 0.52, W * 0.5);
  glow.addColorStop(0, 'rgba(255,220,170,0.28)');
  glow.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  // texto tallado: sombra oscura + borde claro (parece hundido en la madera)
  const font = `900 150px ui-rounded, 'Nunito', 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  const lines = ['15 de', 'julio'];
  const ys = [H * 0.47, H * 0.62];
  lines.forEach((t, i) => {
    g.fillStyle = 'rgba(255,226,186,0.85)';
    g.fillText(t, W / 2 + 4, ys[i] + 5);
    g.fillStyle = '#5a321b';
    g.fillText(t, W / 2, ys[i]);
    g.fillStyle = 'rgba(40,20,10,0.35)';
    g.fillText(t, W / 2 - 2, ys[i] - 3);
  });
  // corazoncito tallado y florituras
  g.strokeStyle = '#6b3b20';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(W * 0.3, H * 0.73);
  g.quadraticCurveTo(W * 0.5, H * 0.79, W * 0.7, H * 0.73);
  g.stroke();
  g.fillStyle = '#6b3b20';
  const hx = W / 2, hy = H * 0.31, s = 26;
  g.beginPath();
  g.moveTo(hx, hy + s * 1.2);
  g.bezierCurveTo(hx - s * 2, hy, hx - s * 1.2, hy - s * 1.3, hx, hy - s * 0.4);
  g.bezierCurveTo(hx + s * 1.2, hy - s * 1.3, hx + s * 2, hy, hx, hy + s * 1.2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function sparkleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,240,200,1)');
  grd.addColorStop(0.3, 'rgba(255,220,160,0.6)');
  grd.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(30, 8, 4, 48);
  g.fillRect(8, 30, 48, 4);
  return new THREE.CanvasTexture(c);
}

export class WoodenHeart {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.copy(HEART_POS);
    this.group.rotation.x = -0.08;
    scene.add(this.group);

    const size = 0.56;
    const shape = heartPath(new THREE.Shape(), size);
    const depth = 0.16;
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 24 });
    geo.translate(0, 0, -depth / 2);
    // UV del frente: mapear coordenadas de la forma al cuadro 0..1
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) / size + 1) / 2, 1 - (pos.getY(i) / size + 1) / 2 * 1 + 0);
    }
    // flipY de canvas: v invertida
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    uv.needsUpdate = true;
    this.frontTex = engravingTexture();
    const sideCanvas = makeWoodTexture(256, 3);
    this.sideTex = new THREE.CanvasTexture(sideCanvas);
    this.sideTex.colorSpace = THREE.SRGBColorSpace;
    this.sideTex.wrapS = this.sideTex.wrapT = THREE.RepeatWrapping;
    const matFront = new THREE.MeshLambertMaterial({ map: this.frontTex, emissive: new THREE.Color('#5a2e10'), emissiveIntensity: 0.25 });
    const matSide = new THREE.MeshLambertMaterial({ map: this.sideTex, emissive: new THREE.Color('#5a2e10'), emissiveIntensity: 0.25 });
    this.mesh = new THREE.Mesh(geo, [matFront, matSide]);
    this.group.add(this.mesh);

    // brillo cálido detrás
    const glowC = document.createElement('canvas');
    glowC.width = glowC.height = 128;
    const gg = glowC.getContext('2d');
    const grd = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,210,150,0.55)');
    grd.addColorStop(1, 'rgba(255,190,130,0)');
    gg.fillStyle = grd;
    gg.fillRect(0, 0, 128, 128);
    this.glowTex = new THREE.CanvasTexture(glowC);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.glow.scale.setScalar(3.2);
    this.glow.position.set(0, 0, -0.3);
    this.group.add(this.glow);

    // pocas partículas brillantes alrededor
    const n = 16;
    this.sp = [];
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.sp.push({ a: Math.random() * Math.PI * 2, r: 0.6 + Math.random() * 0.5, y: (Math.random() - 0.5) * 1.1, s: 0.3 + Math.random() * 0.5 });
    this.spGeo = new THREE.BufferGeometry();
    this.spGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.spTex = sparkleTexture();
    this.spMat = new THREE.PointsMaterial({ size: 0.16, map: this.spTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b0 });
    this.points = new THREE.Points(this.spGeo, this.spMat);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // luz cálida suave (solo afecta modelos cercanos)
    this.light = new THREE.PointLight(0xffc890, 1.2, 5, 2);
    this.light.position.set(0, 0.2, 0.8);
    this.group.add(this.light);
    this.t = 0;
  }

  update(dt, camPos) {
    this.t += dt;
    // si está lejos, nos ahorramos el trabajo
    const far = camPos && camPos.distanceToSquared(HEART_POS) > 900;
    this.points.visible = !far;
    this.light.visible = !far;
    if (far) return;
    const arr = this.spGeo.attributes.position.array;
    this.sp.forEach((p, i) => {
      p.a += dt * p.s;
      arr[i * 3] = Math.cos(p.a) * p.r;
      arr[i * 3 + 1] = p.y + Math.sin(this.t * p.s * 2 + i) * 0.12;
      arr[i * 3 + 2] = Math.sin(p.a) * p.r * 0.5 + 0.1;
    });
    this.spGeo.attributes.position.needsUpdate = true;
    this.glow.material.opacity = 0.75 + Math.sin(this.t * 1.6) * 0.2;
    this.group.rotation.z = Math.sin(this.t * 0.7) * 0.015;
  }

  dispose() {
    this.scene.remove(this.group);
    this.mesh.geometry.dispose();
    for (const m of this.mesh.material) m.dispose();
    this.frontTex.dispose();
    this.sideTex.dispose();
    this.glowTex.dispose();
    this.glow.material.dispose();
    this.spGeo.dispose();
    this.spTex.dispose();
    this.spMat.dispose();
  }
}
