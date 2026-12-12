// Cielo en degradado, sol, luna, estrellas, nubes y mar de nubes.
// También controla la luz del día y la noche.
import * as THREE from 'three';
import { voxelUniforms } from './voxel.js';
import { smoothstep } from '../core/util.js';
import { toonMat } from './models.js';

const C = (h) => new THREE.Color(h);
const KEYS = {
  dawn: { top: C('#ffc2da'), hor: C('#ffdcbf'), light: C('#ffe2d0'), li: 0.88 },
  day: { top: C('#8ccfff'), hor: C('#ffe8f3'), light: C('#ffffff'), li: 1.0 },
  dusk: { top: C('#b39af0'), hor: C('#ffb9ab'), light: C('#ffc9b8'), li: 0.82 },
  night: { top: C('#2e2b63'), hor: C('#6d5ca3'), light: C('#a3abf0'), li: 0.5 },
};

function radialSprite(inner, outer, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mix3(out, a, wa, b, wb, c, wc) {
  out.r = a.r * wa + b.r * wb + c.r * wc;
  out.g = a.g * wa + b.g * wb + c.g * wc;
  out.b = a.b * wa + b.b * wb + c.b * wc;
  return out;
}

export class Sky {
  constructor(scene, { center = new THREE.Vector3(32, 0, 32), seaY = -14 } = {}) {
    this.scene = scene;
    this.center = center;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Domo
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: C('#8ccfff') }, hor: { value: C('#ffe8f3') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: C('#fff2c4') } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vDir;
        void main(){ float h = clamp(vDir.y, -1.0, 1.0); float t = smoothstep(-0.05, 0.6, h);
          vec3 col = mix(hor, top, t); float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += sunCol * pow(s, 24.0) * 0.35; col = mix(col, hor * 1.02, smoothstep(0.0, -0.4, h));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 14), this.domeMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // Sol y luna
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialSprite('rgba(255,248,215,1)', 'rgba(255,230,180,0)'), depthWrite: false, fog: false }));
    this.sun.scale.setScalar(70);
    this.group.add(this.sun);
    const moonC = document.createElement('canvas');
    moonC.width = moonC.height = 128;
    const mg = moonC.getContext('2d');
    const grd = mg.createRadialGradient(64, 64, 10, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,240,0.35)');
    grd.addColorStop(1, 'rgba(255,255,240,0)');
    mg.fillStyle = grd;
    mg.fillRect(0, 0, 128, 128);
    mg.fillStyle = '#fffbe8';
    mg.beginPath();
    mg.arc(64, 64, 26, 0, Math.PI * 2);
    mg.fill();
    mg.globalCompositeOperation = 'destination-out';
    mg.beginPath();
    mg.arc(78, 56, 24, 0, Math.PI * 2);
    mg.fill();
    const moonTex = new THREE.CanvasTexture(moonC);
    moonTex.colorSpace = THREE.SRGBColorSpace;
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, depthWrite: false, fog: false, transparent: true }));
    this.moon.scale.setScalar(60);
    this.group.add(this.moon);

    // Estrellas
    const sp = [];
    for (let i = 0; i < 380; i++) {
      const u = Math.random(), v = Math.random() * 0.9 + 0.08;
      const th = u * Math.PI * 2, ph = Math.acos(1 - v);
      sp.push(Math.sin(ph) * Math.cos(th) * 400, Math.cos(ph) * 400, Math.sin(ph) * Math.sin(th) * 400);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xfff8e0, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // Nubes flotando alrededor
    this.clouds = [];
    const puff = new THREE.IcosahedronGeometry(1, 1);
    this.cloudMat = toonMat('#ffffff');
    const cloudGeo = [];
    for (let i = 0; i < 18; i++) {
      const grp = new THREE.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(puff, this.cloudMat);
        const s = 2.2 + Math.random() * 2.4;
        m.scale.set(s * 1.2, s * 0.8, s);
        m.position.set((k - n / 2) * 2.6 + Math.random(), Math.random() * 0.8, Math.random() * 1.5);
        grp.add(m);
      }
      const ang = Math.random() * Math.PI * 2;
      const rad = 48 + Math.random() * 70;
      const y = -6 + Math.random() * 46;
      grp.userData = { ang, rad, y, speed: (0.004 + Math.random() * 0.006) * (Math.random() < 0.5 ? 1 : -1), bob: Math.random() * 6 };
      grp.scale.setScalar(1 + Math.random() * 0.8);
      this.clouds.push(grp);
      this.group.add(grp);
    }
    cloudGeo.push(puff);
    this.puffGeo = puff;

    // Mar de nubes debajo de la isla
    const count = 90;
    this.sea = new THREE.InstancedMesh(puff, this.cloudMat, count);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 170;
      const s = 9 + Math.random() * 12;
      m4.compose(
        new THREE.Vector3(center.x + Math.cos(a) * r, seaY - Math.random() * 6, center.z + Math.sin(a) * r),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)),
        new THREE.Vector3(s * 1.4, s * 0.45, s)
      );
      this.sea.setMatrixAt(i, m4);
    }
    this.sea.frustumCulled = false;
    this.group.add(this.sea);

    // Arcoíris (evento)
    const rb = new THREE.TorusGeometry(70, 3.2, 6, 48, Math.PI);
    const cols = [];
    const pos = rb.attributes.position;
    const rainbow = ['#ffb3c7', '#ffd6a5', '#fff1a8', '#c3f5d4', '#b8e0ff', '#d9c6ff'].map((h) => C(h));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const r = Math.hypot(x, y);
      const t = Math.min(0.999, Math.max(0, (r - 66.8) / 6.4));
      const c = rainbow[Math.floor(t * rainbow.length)];
      cols.push(c.r, c.g, c.b);
    }
    rb.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.rainbow = new THREE.Mesh(rb, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.rainbow.position.set(center.x - 20, -10, center.z - 110);
    this.rainbow.visible = false;
    this.group.add(this.rainbow);
    this.rainbowTarget = 0;

    // Luces para modelos (muebles, personajes)
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffd6e8, 1.2);
    this.dir = new THREE.DirectionalLight(0xffffff, 1.6);
    this.dir.position.set(30, 60, 20);
    scene.add(this.hemi);
    scene.add(this.dir);
    scene.add(this.dir.target);

    scene.fog = new THREE.Fog(0xffe8f3, 45, 140);
    this.fogNear = 45;
    this.fogFar = 140;
    this.tmp = { top: new THREE.Color(), hor: new THREE.Color(), light: new THREE.Color() };
    this.night = 0;
  }

  setFogRange(near, far) {
    this.fogNear = near;
    this.fogFar = far;
  }

  // phase: 0..1 en el ciclo completo; dayFrac: parte que es de día.
  update(dt, phase, dayFrac, camPos) {
    const { top, hor, light } = this.tmp;
    let li;
    let sunElev, moonElev, nightAmt;
    if (phase < dayFrac) {
      const d = phase / dayFrac;
      sunElev = Math.sin(d * Math.PI);
      moonElev = -0.3;
      const wDawn = 1 - smoothstep(0.0, 0.14, d);
      const wDusk = smoothstep(0.84, 1.0, d);
      const wDay = 1 - wDawn - wDusk;
      mix3(top, KEYS.dawn.top, wDawn, KEYS.day.top, wDay, KEYS.dusk.top, wDusk);
      mix3(hor, KEYS.dawn.hor, wDawn, KEYS.day.hor, wDay, KEYS.dusk.hor, wDusk);
      mix3(light, KEYS.dawn.light, wDawn, KEYS.day.light, wDay, KEYS.dusk.light, wDusk);
      li = KEYS.dawn.li * wDawn + KEYS.day.li * wDay + KEYS.dusk.li * wDusk;
      nightAmt = 0;
      this.sunAngle = d;
    } else {
      const n = (phase - dayFrac) / (1 - dayFrac);
      sunElev = -0.3;
      moonElev = Math.sin(n * Math.PI);
      const wIn = 1 - smoothstep(0.0, 0.18, n); // transición desde el atardecer
      const wOut = smoothstep(0.82, 1.0, n); // hacia el amanecer
      const wN = 1 - wIn - wOut;
      mix3(top, KEYS.dusk.top, wIn, KEYS.night.top, wN, KEYS.dawn.top, wOut);
      mix3(hor, KEYS.dusk.hor, wIn, KEYS.night.hor, wN, KEYS.dawn.hor, wOut);
      mix3(light, KEYS.dusk.light, wIn, KEYS.night.light, wN, KEYS.dawn.light, wOut);
      li = KEYS.dusk.li * wIn + KEYS.night.li * wN + KEYS.dawn.li * wOut;
      nightAmt = wN + wIn * 0.5 + wOut * 0.5;
      this.sunAngle = n;
    }
    this.night = nightAmt;
    this.domeMat.uniforms.top.value.copy(top);
    this.domeMat.uniforms.hor.value.copy(hor);
    const cx = this.center.x, cz = this.center.z;
    const ang = (phase < dayFrac ? phase / dayFrac : (phase - dayFrac) / (1 - dayFrac)) * Math.PI;
    const sunDir = new THREE.Vector3(Math.cos(ang), Math.max(-0.3, Math.sin(ang)), 0.35).normalize();
    if (phase < dayFrac) {
      this.domeMat.uniforms.sunDir.value.copy(sunDir);
      this.sun.position.set(cx + sunDir.x * 330, sunDir.y * 330, cz + sunDir.z * 330);
      this.sun.visible = true;
      this.moon.visible = false;
    } else {
      this.domeMat.uniforms.sunDir.value.set(0, -1, 0);
      this.moon.position.set(cx + sunDir.x * 320, Math.max(0.15, sunDir.y) * 320, cz + sunDir.z * 320);
      this.moon.visible = true;
      this.sun.visible = false;
    }
    this.dome.position.set(camPos.x, 0, camPos.z);
    this.stars.position.set(camPos.x, 0, camPos.z);
    this.starMat.opacity = Math.max(0, nightAmt - 0.15);
    this.stars.rotation.y += dt * 0.004;

    // Luz de bloques
    voxelUniforms.uSky.value.copy(light).multiplyScalar(li);
    const lamp = 0.18 + nightAmt * 1.05;
    voxelUniforms.uLamp.value.setRGB(1.0 * lamp, 0.78 * lamp, 0.5 * lamp);
    voxelUniforms.uFogColor.value.copy(hor);
    voxelUniforms.uFogNear.value = this.fogNear;
    voxelUniforms.uFogFar.value = this.fogFar;
    voxelUniforms.uTime.value += dt;
    this.scene.fog.color.copy(hor);
    this.scene.fog.near = this.fogNear;
    this.scene.fog.far = this.fogFar;

    // Luz de modelos
    this.hemi.color.copy(light);
    this.hemi.intensity = 1.25 * li + 0.15;
    this.hemi.groundColor.copy(hor).multiplyScalar(0.8);
    this.dir.color.copy(light);
    this.dir.intensity = 1.5 * li;
    this.dir.position.set(cx + sunDir.x * 50, 40 + Math.abs(sunDir.y) * 30, cz + 30);
    this.dir.target.position.set(cx, 0, cz);
    this.cloudMat.color.copy(light).multiplyScalar(0.5 + li * 0.5).lerp(C('#ffffff'), 0.4);

    // Nubes
    for (const c of this.clouds) {
      const u = c.userData;
      u.ang += u.speed * dt;
      c.position.set(cx + Math.cos(u.ang) * u.rad, u.y + Math.sin(performance.now() * 0.0003 + u.bob) * 0.8, cz + Math.sin(u.ang) * u.rad);
      c.rotation.y = -u.ang;
    }
    // Arcoíris
    const rm = this.rainbow.material;
    rm.opacity += (this.rainbowTarget * 0.55 - rm.opacity) * Math.min(1, dt * 0.8);
    this.rainbow.visible = rm.opacity > 0.01;
  }

  dispose() {
    this.scene.remove(this.group);
    this.scene.remove(this.hemi);
    this.scene.remove(this.dir);
    this.scene.remove(this.dir.target);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
}
