// Mundo de bloques en el cliente: mallas por chunks con oclusión ambiental,
// sombras suaves "de cielo" y luz cálida de lámparas, todo horneado en vértices.
import * as THREE from 'three';
import { BLOCKS, isOpaque } from '../../shared/blocks.js';
import { CHUNK } from '../../shared/constants.js';
import { hash3 } from '../../shared/rng.js';

const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.8, tile: 1, axis: 0 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.8, tile: 1, axis: 0 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0, tile: 0, axis: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.58, tile: 2, axis: 1 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9, tile: 1, axis: 2 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.9, tile: 1, axis: 2 },
];
const AO_CURVE = [0.5, 0.68, 0.84, 1.0];

const VERT = /* glsl */ `
attribute vec4 aLight;
uniform float uTime;
varying vec2 vUv;
varying vec4 vL;
varying float vDepth;
void main() {
  vUv = uv;
  vL = aLight;
  if (aLight.w > 1.5) {
    if (aLight.w < 2.5) vUv.y -= uTime * 1.1;
    else vUv += vec2(uTime * 0.05, uTime * 0.035);
  }
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uSky;
uniform vec3 uLamp;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uAlphaTest;
uniform float uOpacity;
varying vec2 vUv;
varying vec4 vL;
varying float vDepth;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < uAlphaTest) discard;
  vec3 col;
  if (vL.w > 0.5 && vL.w < 1.5) {
    col = t.rgb * (0.85 + 0.25 * max(uLamp.r, uSky.r));
  } else {
    float sky = mix(0.58, 1.0, vL.y);
    vec3 light = uSky * sky + uLamp * vL.z * vL.z;
    col = t.rgb * vL.x * light;
  }
  float f = smoothstep(uFogNear, uFogFar, vDepth);
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, t.a * uOpacity);
  #include <colorspace_fragment>
}`;

// Uniformes compartidos por todos los materiales de bloques (día/noche, niebla).
export const voxelUniforms = {
  uTime: { value: 0 },
  uSky: { value: new THREE.Color(1, 1, 1) },
  uLamp: { value: new THREE.Color(0.3, 0.24, 0.15) },
  uFogColor: { value: new THREE.Color('#ffe6f0') },
  uFogNear: { value: 40 },
  uFogFar: { value: 110 },
};

export function makeVoxelMaterial(map, { alphaTest = 0.5, opacity = 1, transparent = false, depthWrite = true } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...voxelUniforms,
      map: { value: map },
      uAlphaTest: { value: alphaTest },
      uOpacity: { value: opacity },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent,
    depthWrite,
  });
}

class GeoBuilder {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.light = [];
    this.index = [];
    this.n = 0;
  }
  quad(p, uvs, lights, flip) {
    const b = this.n;
    for (let i = 0; i < 4; i++) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.uv.push(uvs[i][0], uvs[i][1]);
      this.light.push(lights[i][0], lights[i][1], lights[i][2], lights[i][3]);
    }
    if (flip) this.index.push(b + 1, b + 2, b + 3, b + 1, b + 3, b);
    else this.index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.n += 4;
  }
  build() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(this.light, 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

export class VoxelWorld {
  constructor({ X, Y, Z, blocks, meta, atlas, waterTex, scene, extraLights = [] }) {
    this.X = X;
    this.Y = Y;
    this.Z = Z;
    this.blocks = blocks;
    this.meta = meta;
    this.atlas = atlas;
    this.scene = scene;
    this.extraLights = extraLights;
    this.group = new THREE.Group();
    this.group.name = 'voxels';
    scene.add(this.group);
    this.matSolid = makeVoxelMaterial(atlas.texture, { alphaTest: 0.5 });
    this.matTrans = makeVoxelMaterial(atlas.texture, { alphaTest: 0.02, transparent: true, depthWrite: false });
    this.matWater = makeVoxelMaterial(waterTex, { alphaTest: 0.0, opacity: 0.72, transparent: true, depthWrite: false });
    this.cx = Math.ceil(X / CHUNK);
    this.cz = Math.ceil(Z / CHUNK);
    this.chunks = [];
    for (let i = 0; i < this.cx * this.cz; i++) this.chunks.push({ meshes: [], dirty: true });
    this.height = new Int16Array(X * Z);
    this.light = new Uint8Array(X * Y * Z);
    this.computeAllHeights();
    this.computeLight(false);
  }

  setBlocks(blocks, meta) {
    this.blocks = blocks;
    this.meta = meta;
    this.computeAllHeights();
    this.computeLight(false);
    for (const c of this.chunks) c.dirty = true;
  }

  idx(x, y, z) {
    return (y * this.Z + z) * this.X + x;
  }
  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.X && y < this.Y && z < this.Z;
  }
  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= this.X || y >= this.Y || z >= this.Z) return 0;
    return this.blocks[(y * this.Z + z) * this.X + x];
  }
  getMeta(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.meta[this.idx(x, y, z)];
  }
  opaqueAt(x, y, z) {
    return isOpaque(this.get(x, y, z));
  }
  solidAt(x, y, z) {
    const b = BLOCKS[this.get(x, y, z)];
    return !!(b && b.solid);
  }

  // Para mundos locales (expediciones): cambia y avisa.
  set(x, y, z, id, r = 0) {
    if (!this.inBounds(x, y, z)) return;
    const i = this.idx(x, y, z);
    this.blocks[i] = id;
    this.meta[i] = r;
    this.changed(x, y, z);
  }

  computeAllHeights() {
    for (let z = 0; z < this.Z; z++) for (let x = 0; x < this.X; x++) this.computeHeight(x, z);
  }
  computeHeight(x, z) {
    let h = -1;
    for (let y = this.Y - 1; y >= 0; y--) {
      if (isOpaque(this.blocks[this.idx(x, y, z)])) {
        h = y;
        break;
      }
    }
    this.height[z * this.X + x] = h;
  }
  // Altura del suelo debajo de un punto (para sombras y aparecer)
  groundBelow(x, y, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    for (let yy = Math.min(this.Y - 1, Math.floor(y)); yy >= 0; yy--) if (this.solidAt(xi, yy, zi)) return yy + 1;
    return -10;
  }

  computeLight(markDirty = true) {
    const old = markDirty ? this.light.slice() : null;
    const L = this.light;
    L.fill(0);
    const q = [];
    const push = (x, y, z, lv) => {
      const i = this.idx(x, y, z);
      if (L[i] >= lv) return;
      L[i] = lv;
      q.push(x, y, z, lv);
    };
    for (let i = 0; i < this.blocks.length; i++) {
      const b = BLOCKS[this.blocks[i]];
      if (b && b.light) {
        const x = i % this.X, z = Math.floor(i / this.X) % this.Z, y = Math.floor(i / (this.X * this.Z));
        push(x, y, z, b.light);
      }
    }
    for (const s of this.extraLights) if (this.inBounds(s.x, s.y, s.z)) push(s.x, s.y, s.z, s.level);
    let h = 0;
    while (h < q.length) {
      const x = q[h++], y = q[h++], z = q[h++], lv = q[h++];
      const nl = lv - 2;
      if (nl <= 0) continue;
      const nb = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (const [dx, dy, dz] of nb) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (!this.inBounds(nx, ny, nz)) continue;
        if (isOpaque(this.blocks[this.idx(nx, ny, nz)])) continue;
        push(nx, ny, nz, nl);
      }
    }
    if (old) {
      for (let i = 0; i < L.length; i++) {
        if (L[i] !== old[i]) {
          const x = i % this.X, z = Math.floor(i / this.X) % this.Z;
          this.markDirtyAround(x, z);
        }
      }
    }
  }

  markDirtyAround(x, z) {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    this.markChunk(cx, cz);
    if (lx <= 1) this.markChunk(cx - 1, cz);
    if (lx >= CHUNK - 2) this.markChunk(cx + 1, cz);
    if (lz <= 1) this.markChunk(cx, cz - 1);
    if (lz >= CHUNK - 2) this.markChunk(cx, cz + 1);
    if (lx <= 1 && lz <= 1) this.markChunk(cx - 1, cz - 1);
    if (lx >= CHUNK - 2 && lz <= 1) this.markChunk(cx + 1, cz - 1);
    if (lx <= 1 && lz >= CHUNK - 2) this.markChunk(cx - 1, cz + 1);
    if (lx >= CHUNK - 2 && lz >= CHUNK - 2) this.markChunk(cx + 1, cz + 1);
  }
  markChunk(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= this.cx || cz >= this.cz) return;
    this.chunks[cz * this.cx + cx].dirty = true;
  }

  // Llamar después de cambiar un bloque en los arreglos.
  changed(x, y, z) {
    if (!this.inBounds(x, y, z)) return;
    const id = this.get(x, y, z);
    const hOld = this.height[z * this.X + x];
    this.computeHeight(x, z);
    const hNew = this.height[z * this.X + x];
    this.markDirtyAround(x, z);
    // si cambió la sombra del cielo, se ven afectadas las columnas vecinas (AO suave)
    if (hOld !== hNew) {
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.markDirtyAround(x + dx, z + dz);
    }
    const nb = BLOCKS[id];
    if ((nb && nb.light) || this.nearLight(x, y, z)) this.computeLight(true);
  }

  nearLight(x, y, z) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!this.inBounds(x + dx, y + dy, z + dz)) continue;
          if (this.light[this.idx(x + dx, y + dy, z + dz)] > 0) return true;
        }
    return false;
  }

  skyAt(x, y, z) {
    if (x < 0 || z < 0 || x >= this.X || z >= this.Z) return 1;
    return y > this.height[z * this.X + x] ? 1 : 0;
  }
  lightAt(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.light[this.idx(x, y, z)];
  }

  // Valores de luz por vértice: [ao*shade, cielo, lámpara, bandera]
  vertexLight(nx, ny, nz, face, corner, shadeMul) {
    const a1 = face.axis === 0 ? 1 : 0; // primer eje tangente
    const a2 = face.axis === 2 ? 1 : 2; // segundo eje tangente
    const p = [nx, ny, nz];
    const s1 = corner[a1] ? 1 : -1, s2 = corner[a2] ? 1 : -1;
    const c1 = [...p], c2 = [...p], c3 = [...p];
    c1[a1] += s1;
    c2[a2] += s2;
    c3[a1] += s1;
    c3[a2] += s2;
    const o1 = this.opaqueAt(c1[0], c1[1], c1[2]) ? 1 : 0;
    const o2 = this.opaqueAt(c2[0], c2[1], c2[2]) ? 1 : 0;
    const o3 = this.opaqueAt(c3[0], c3[1], c3[2]) ? 1 : 0;
    const ao = o1 && o2 ? 0 : 3 - (o1 + o2 + o3);
    let sky = this.skyAt(nx, ny, nz), lt = this.lightAt(nx, ny, nz), cnt = 1;
    if (!o1) { sky += this.skyAt(c1[0], c1[1], c1[2]); lt += this.lightAt(c1[0], c1[1], c1[2]); cnt++; }
    if (!o2) { sky += this.skyAt(c2[0], c2[1], c2[2]); lt += this.lightAt(c2[0], c2[1], c2[2]); cnt++; }
    if (!o3 && !(o1 && o2)) { sky += this.skyAt(c3[0], c3[1], c3[2]); lt += this.lightAt(c3[0], c3[1], c3[2]); cnt++; }
    return [AO_CURVE[ao] * shadeMul, sky / cnt, lt / cnt / 14, 0, ao];
  }

  buildChunk(cx, cz) {
    const solid = new GeoBuilder(), trans = new GeoBuilder(), water = new GeoBuilder();
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    const x1 = Math.min(this.X, x0 + CHUNK), z1 = Math.min(this.Z, z0 + CHUNK);
    const atlas = this.atlas;
    for (let y = 0; y < this.Y; y++) {
      for (let z = z0; z < z1; z++) {
        for (let x = x0; x < x1; x++) {
          const id = this.blocks[this.idx(x, y, z)];
          if (!id) continue;
          const b = BLOCKS[id];
          if (!b || b.pass === 'model' || b.pass === 'none') continue;
          if (b.pass === 'cross') {
            this.emitCross(solid, x, y, z, b);
            continue;
          }
          if (b.pass === 'water') {
            this.emitWater(water, x, y, z);
            continue;
          }
          const tiles = atlas.faceTiles(b);
          const target = b.pass === 'trans' ? trans : solid;
          const emissive = b.light >= 8 && b.pass === 'solid';
          for (const f of FACES) {
            const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
            const nid = this.get(nx, ny, nz);
            if (isOpaque(nid)) continue;
            if (b.pass === 'trans' && nid === id) continue;
            if (ny < 0) continue;
            const [u0, v0, u1, v1] = atlas.uv(tiles[f.tile]);
            const pos = [], lights = [];
            for (const c of f.c) {
              pos.push([x + c[0], y + c[1], z + c[2]]);
              const l = this.vertexLight(nx, ny, nz, f, c, f.shade);
              if (emissive) {
                l[0] = 1;
                l[3] = 1;
              }
              lights.push(l);
            }
            const uvs = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
            const flip = lights[0][4] + lights[2][4] < lights[1][4] + lights[3][4];
            target.quad(pos, uvs, lights, flip);
          }
        }
      }
    }
    return { solid: solid.build(), trans: trans.build(), water: water.build() };
  }

  emitCross(gb, x, y, z, b) {
    const [u0, v0, u1, v1] = this.atlas.uv(b.tiles[0]);
    const jx = (hash3(x, y, z, 5) - 0.5) * 0.3, jz = (hash3(x, y, z, 9) - 0.5) * 0.3;
    const sky = this.skyAt(x, y, z), lt = this.lightAt(x, y, z) / 14;
    const emissive = b.light > 0 ? 1 : 0;
    const L = [0.95, sky, lt, emissive];
    const Lb = [0.8, sky, lt, emissive];
    const s = 0.15, e = 0.85;
    const cx = x + jx, cz = z + jz;
    const planes = [
      [[cx + s, y, cz + s], [cx + e, y, cz + e]],
      [[cx + e, y, cz + s], [cx + s, y, cz + e]],
    ];
    for (const [a, c] of planes) {
      const p = [[a[0], y, a[2]], [c[0], y, c[2]], [c[0], y + 1, c[2]], [a[0], y + 1, a[2]]];
      const uvs = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
      gb.quad(p, uvs, [Lb, Lb, L, L], false);
      gb.quad([p[1], p[0], p[3], p[2]], [uvs[0], uvs[1], uvs[2], uvs[3]], [Lb, Lb, L, L], false);
    }
  }

  emitWater(gb, x, y, z) {
    const above = this.get(x, y + 1, z);
    const topH = above === 27 ? 1 : 0.86;
    for (const f of FACES) {
      const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
      const nid = this.get(nx, ny, nz);
      if (nid === 27 || isOpaque(nid)) continue;
      if (f.n[1] === -1 && ny < 0) continue;
      const vertical = f.n[1] === 0;
      const flowDown = vertical && (this.get(x, y - 1, z) === 27 || above === 27);
      const flag = f.n[1] === 1 ? 3 : flowDown ? 2 : 3;
      const pos = [], uvs = [], lights = [];
      for (const c of f.c) {
        const px = x + c[0], py = y + (c[1] ? topH : 0), pz = z + c[2];
        pos.push([px, py, pz]);
        if (f.n[1] !== 0) uvs.push([px * 0.5, pz * 0.5]);
        else uvs.push([(f.n[0] !== 0 ? pz : px) * 0.5, -py * 0.5]);
        const sky = this.skyAt(nx, ny, nz);
        lights.push([f.shade * 0.95 + 0.05, sky, this.lightAt(nx, ny, nz) / 14, flag]);
      }
      gb.quad(pos, uvs, lights, false);
    }
  }

  rebuildChunk(cx, cz) {
    const c = this.chunks[cz * this.cx + cx];
    for (const m of c.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    c.meshes = [];
    const g = this.buildChunk(cx, cz);
    if (g.solid) c.meshes.push(new THREE.Mesh(g.solid, this.matSolid));
    if (g.water) {
      const m = new THREE.Mesh(g.water, this.matWater);
      m.renderOrder = 2;
      c.meshes.push(m);
    }
    if (g.trans) {
      const m = new THREE.Mesh(g.trans, this.matTrans);
      m.renderOrder = 3;
      c.meshes.push(m);
    }
    for (const m of c.meshes) {
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      this.group.add(m);
    }
    c.dirty = false;
  }

  rebuildAll() {
    for (let cz = 0; cz < this.cz; cz++) for (let cx = 0; cx < this.cx; cx++) this.rebuildChunk(cx, cz);
  }

  // Reconstruye pocos chunks por cuadro (los más cercanos primero).
  update(camPos, maxPerFrame = 2) {
    let list = [];
    for (let cz = 0; cz < this.cz; cz++)
      for (let cx = 0; cx < this.cx; cx++) {
        const c = this.chunks[cz * this.cx + cx];
        if (c.dirty) list.push([cx, cz, (cx * CHUNK + 8 - camPos.x) ** 2 + (cz * CHUNK + 8 - camPos.z) ** 2]);
      }
    if (!list.length) return;
    list.sort((a, b) => a[2] - b[2]);
    list = list.slice(0, maxPerFrame);
    for (const [cx, cz] of list) this.rebuildChunk(cx, cz);
  }

  // Rayo por la cuadrícula (DDA). Devuelve el bloque golpeado y la cara.
  raycast(origin, dir, maxDist = 8, opts = {}) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const stepX = Math.sign(dir.x) || 1, stepY = Math.sign(dir.y) || 1, stepZ = Math.sign(dir.z) || 1;
    const tDeltaX = Math.abs(1 / (dir.x || 1e-9)), tDeltaY = Math.abs(1 / (dir.y || 1e-9)), tDeltaZ = Math.abs(1 / (dir.z || 1e-9));
    let tMaxX = (dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX;
    let tMaxY = (dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY;
    let tMaxZ = (dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ;
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 256; i++) {
      const id = this.get(x, y, z);
      if (id) {
        const b = BLOCKS[id];
        const ok = opts.solidOnly ? b.solid || b.opaque : !(b.pass === 'water' && !opts.water);
        if (ok) return { x, y, z, id, nx, ny, nz, dist: t };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0; ny = 0; nz = -stepZ;
      }
      if (t > maxDist) return null;
    }
    return null;
  }

  dispose() {
    for (const c of this.chunks) for (const m of c.meshes) m.geometry.dispose();
    this.scene.remove(this.group);
    this.matSolid.dispose();
    this.matTrans.dispose();
    this.matWater.dispose();
  }
}
