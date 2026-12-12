// Muebles y decoraciones: un InstancedMesh por tipo (pocas llamadas de dibujo).
import * as THREE from 'three';
import { BLOCKS, isModel } from '../../shared/blocks.js';
import { furnitureGeometry, toonVC, textSprite, MB, FURNITURE } from './models.js';
import { manitosTexture } from './manitos.js';

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const one = new THREE.Vector3(1, 1, 1);

function freeSign(group, sp) {
  group.remove(sp);
  if (sp.userData.logo) {
    for (const c of sp.children) {
      c.geometry.dispose();
      c.material.dispose();
    }
    return;
  }
  sp.material.map.dispose();
  sp.material.dispose();
}

export class Decor {
  constructor(scene, voxel, data) {
    this.scene = scene;
    this.voxel = voxel;
    this.data = data;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.items = new Map(); // índice de celda -> {id,x,y,z,r}
    this.meshes = new Map(); // clave de modelo -> InstancedMesh
    this.dirty = new Set();
    this.swings = new Map(); // índice -> {pivot, t}
    this.signs = new Map(); // índice -> sprite
    this.scan();
  }

  setData(data) {
    this.data = data;
    this.refreshSigns();
  }

  scan() {
    this.items.clear();
    const v = this.voxel;
    for (let i = 0; i < v.blocks.length; i++) {
      const id = v.blocks[i];
      if (id && isModel(id)) {
        const x = i % v.X, z = Math.floor(i / v.X) % v.Z, y = Math.floor(i / (v.X * v.Z));
        this.items.set(i, { id, x, y, z, r: v.meta[i] & 3 });
      }
    }
    for (const b of BLOCKS) if (b && b.pass === 'model') this.dirty.add(b.key);
    this.rebuildSwings();
    this.refreshSigns();
  }

  onChange(x, y, z) {
    const v = this.voxel;
    if (!v.inBounds(x, y, z)) return;
    const i = v.idx(x, y, z);
    const id = v.blocks[i];
    const old = this.items.get(i);
    const prevId = old ? old.id : 0;
    if (old) {
      this.dirty.add(BLOCKS[old.id].key);
      this.items.delete(i);
    }
    if (id && isModel(id)) {
      this.items.set(i, { id, x, y, z, r: v.meta[i] & 3 });
      this.dirty.add(BLOCKS[id].key);
    }
    if ((prevId && BLOCKS[prevId]?.key === 'columpio') || (id && BLOCKS[id]?.key === 'columpio')) this.rebuildSwings();
    if ((prevId && (BLOCKS[prevId]?.sign || BLOCKS[prevId]?.logo)) || (id && (BLOCKS[id]?.sign || BLOCKS[id]?.logo))) this.refreshSigns();
  }

  rebuild(key) {
    const old = this.meshes.get(key);
    if (old) {
      this.group.remove(old);
      old.dispose();
      this.meshes.delete(key);
    }
    const list = [...this.items.values()].filter((it) => BLOCKS[it.id].key === key);
    if (!list.length) return;
    const geo = furnitureGeometry(key);
    if (!geo) return;
    geo.userData.shared = true;
    const mesh = new THREE.InstancedMesh(geo, toonVC(), list.length);
    list.forEach((it, k) => {
      q.setFromAxisAngle(up, (it.r * Math.PI) / 2);
      // los antojos se apoyan sobre la mesa de abajo
      let y = it.y;
      if (BLOCKS[it.id].food) {
        const below = BLOCKS[this.voxel.get(it.x, it.y - 1, it.z)];
        if (below?.table) y -= 1 - below.table;
      }
      m4.compose(new THREE.Vector3(it.x + 0.5, y, it.z + 0.5), q, one);
      mesh.setMatrixAt(k, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.meshes.set(key, mesh);
    this.group.add(mesh);
  }

  rebuildSwings() {
    for (const s of this.swings.values()) this.group.remove(s.root);
    this.swings.clear();
    if (!this.seatGeo) {
      const m = new MB();
      FURNITURE.columpio_asiento(m);
      this.seatGeo = m.geometry();
      this.seatGeo.translate(-0.5, 0, 0);
    }
    for (const [i, it] of this.items) {
      if (BLOCKS[it.id].key !== 'columpio') continue;
      const root = new THREE.Group();
      root.position.set(it.x + 0.5, it.y + 2.05, it.z + 0.5);
      root.rotation.y = (it.r * Math.PI) / 2;
      const pivot = new THREE.Group();
      pivot.add(new THREE.Mesh(this.seatGeo, toonVC()));
      root.add(pivot);
      this.group.add(root);
      this.swings.set(i, { root, pivot, t: Math.random() * 6, amp: 0.05, occupied: false });
    }
  }

  setSwingOccupied(i, on) {
    const s = this.swings.get(i);
    if (s) s.occupied = on;
  }

  swingAngle(i) {
    const s = this.swings.get(i);
    return s ? s.pivot.rotation.x : 0;
  }

  refreshSigns() {
    for (const sp of this.signs.values()) freeSign(this.group, sp);
    this.signs.clear();
    for (const [i, it] of this.items) {
      if (BLOCKS[it.id].logo) {
        // letrero de Manitos de Amor: el logo por los dos lados
        const g = new THREE.Group();
        for (const side of [1, -1]) {
          const p = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshBasicMaterial({ map: manitosTexture(), toneMapped: false }));
          p.position.z = side * 0.034;
          if (side < 0) p.rotation.y = Math.PI;
          g.add(p);
        }
        g.position.set(it.x + 0.5, it.y + 1.05, it.z + 0.5);
        g.rotation.y = (it.r * Math.PI) / 2;
        g.userData.logo = true;
        this.group.add(g);
        this.signs.set(i, g);
        continue;
      }
      if (!BLOCKS[it.id].sign) continue;
      const text = this.data?.signs?.[`${it.x},${it.y},${it.z}`] || '';
      if (!text) continue;
      const sp = textSprite(text, { size: 30, bg: 'rgba(255,248,238,0.95)', scale: 0.006 });
      sp.position.set(it.x + 0.5, it.y + 1.6, it.z + 0.5);
      this.group.add(sp);
      this.signs.set(i, sp);
    }
  }

  // Asientos cercanos: [{i, pos, yaw, key}]
  seatsNear(p, radius = 2.2) {
    const out = [];
    for (const [i, it] of this.items) {
      const b = BLOCKS[it.id];
      if (!b.seat && !b.sign) continue;
      const cx = it.x + 0.5, cz = it.z + 0.5;
      const d = Math.hypot(p.x - cx, p.z - cz);
      if (d < radius && Math.abs(p.y - it.y) < 2.2) out.push({ i, it, d, b });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  update(dt) {
    if (this.dirty.size) {
      for (const k of this.dirty) this.rebuild(k);
      this.dirty.clear();
    }
    for (const s of this.swings.values()) {
      s.t += dt;
      s.amp += ((s.occupied ? 0.55 : 0.06) - s.amp) * Math.min(1, dt * 0.8);
      s.pivot.rotation.x = Math.sin(s.t * 2.1) * s.amp;
    }
  }

  dispose() {
    for (const m of this.meshes.values()) m.dispose();
    this.scene.remove(this.group);
    for (const sp of this.signs.values()) freeSign(this.group, sp);
    this.seatGeo?.dispose();
  }
}
