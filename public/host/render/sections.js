import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Faixa curva no referencial da pista. As duas bordas acompanham o perfil vertical.
export function strip(track, from, to, left, right, height, material) {
  const steps = Math.ceil((to - from) * track.length / 3);
  const geo = new THREE.PlaneGeometry(1, 1, 1, steps);
  const pos = geo.attributes.position;
  for (let i = 0; i <= steps; i++) {
    const s = (from + (to - from) * i / steps) * track.length;
    const p = track.pointAt(s);
    for (let j = 0; j < 2; j++) {
      const d = j ? right : left;
      pos.setXYZ(i * 2 + j, p.x + p.nx * d, track.elevAt(s) + height, p.z + p.nz * d);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

export function buildSections(track, { group, anims, atFrac, gy }) {
  const { canopy, iceFall, kiosks } = track.def.living;
  const glass = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const solid = color => new THREE.MeshStandardMaterial({ color, flatShading: true });
  if (canopy) {
    const { from, to, radius, marine } = canopy;
    const n = Math.ceil((to - from) * track.length / 4);
    const shell = new THREE.PlaneGeometry(1, 1, 12, n);
    const ribs = [];
    for (let i = 0; i <= n; i++) {
      const s = (from + (to - from) * i / n) * track.length;
      const p = track.pointAt(s);
      const arc = [];
      for (let j = 0; j <= 12; j++) {
        const a = j * Math.PI / 12, d = radius * Math.cos(a);
        const v = new THREE.Vector3(p.x + p.nx * d, track.elevAt(s) + radius * Math.sin(a), p.z + p.nz * d);
        shell.attributes.position.setXYZ(i * 13 + j, v.x, v.y, v.z);
        arc.push(v);
      }
      if (i % 4 === 0 || i === n) ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 12, marine ? 0.19 : 0.58, 5));
    }
    const roof = new THREE.Mesh(shell, glass(marine ? 0x007ba3 : 0x83dafa, 0.5));
    const frames = new THREE.Mesh(mergeGeometries(ribs), solid(marine ? 0x245067 : 0xb9f2ff));
    group.add(roof, frames);
    anims.push((t, dt, cars) => {
      const inside = !track.kartView && cars?.some(c => c.alive && c.near && c.near.s > from * track.length - 28 && c.near.s < to * track.length + 28);
      roof.material.opacity = inside ? 0.06 : 0.48;
      frames.visible = !inside;
    });
    if (marine) {
      const fish = new THREE.InstancedMesh(mergeGeometries([
        new THREE.SphereGeometry(1, 8, 6).scale(1.25, 0.55, 0.36),
        new THREE.ConeGeometry(0.65, 0.85, 4).rotateZ(-Math.PI / 2).translate(-1.3, 0, 0),
      ]), solid(0xffffff), 18);
      const obj = new THREE.Object3D();
      for (let i = 0; i < fish.count; i++) fish.setColorAt(i, new THREE.Color(i ? (i % 2 ? 0xffae31 : 0x32f5de) : 0x537790));
      fish.frustumCulled = false;
      group.add(fish);
      anims.push(t => {
        for (let i = 0; i < fish.count; i++) {
          const u = t * 0.32 + i * 1.9, side = i % 2 ? -1 : 1;
          const p = atFrac(from + (to - from) * (0.5 + 0.4 * Math.sin(u)), side * (12 + 2 * Math.cos(u)));
          obj.position.set(p.x, -4.4 + Math.sin(u * 3), p.z);
          obj.rotation.y = -p.yaw + Math.atan2(side * Math.sin(u), 8 * Math.cos(u));
          obj.scale.setScalar(i ? 0.75 : 2.2);
          obj.updateMatrix();
          fish.setMatrixAt(i, obj.matrix);
        }
        fish.instanceMatrix.needsUpdate = true;
      });
      // tubarao cruzando por cima do tubo de vidro, de um lado para o outro (visto de cima e de dentro)
      const shark = new THREE.Mesh(mergeGeometries([
        new THREE.SphereGeometry(1, 10, 7).scale(3.2, 0.9, 0.95),
        new THREE.ConeGeometry(0.55, 1.5, 4).translate(0.2, 1.3, 0).rotateZ(-0.35),
        new THREE.ConeGeometry(0.45, 1.6, 4).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1.6, 0.3).translate(-3.6, 0.2, 0),
        new THREE.ConeGeometry(0.35, 1.4, 4).rotateX(Math.PI / 2).translate(0.6, -0.4, 1.1),
        new THREE.ConeGeometry(0.35, 1.4, 4).rotateX(-Math.PI / 2).translate(0.6, -0.4, -1.1),
      ]), solid(0x5d7486));
      group.add(shark);
      const mid = (from + to) / 2;
      anims.push(t => {
        const u = Math.sin(t * 0.18); // vai e volta atravessando o tubo
        const p = atFrac(mid + 0.004 * Math.cos(t * 0.18), u * 24);
        shark.position.set(p.x, -2.0 + 0.2 * Math.sin(t * 1.3), p.z); // corpo logo acima do vidro (topo -3,4), barbatana fora da agua (-1)
        shark.rotation.set(0, -p.yaw + (Math.cos(t * 0.18) > 0 ? -Math.PI / 2 : Math.PI / 2), 0.08 * Math.sin(t * 3));
      });
    }
  }
  const flow = track.def.current;
  if (flow) {
    const river = strip(track, flow.from, flow.to, -flow.width, flow.width, 0.18, glass(0x20b9e3, 0.63));
    const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 0.06, 0.18), glass(0xd4ffff, 0.88), 55);
    foam.frustumCulled = false;
    group.add(river, foam);
    const m = new THREE.Matrix4();
    anims.push(t => {
      for (let i = 0; i < foam.count; i++) {
        const f = flow.from + (flow.to - flow.from) * ((i * 0.618 + t * 0.065) % 1);
        const p = atFrac(f, 5 * Math.sin(i * 41));
        foam.setMatrixAt(i, m.makeRotationY(-p.yaw).setPosition(p.x, p.y + 0.26, p.z));
      }
      foam.instanceMatrix.needsUpdate = true;
    });
  }
  if (iceFall) {
    const p = atFrac(iceFall.at, iceFall.lat);
    const columns = [];
    for (let i = -14; i <= 14; i++) {
      const h = 36 + 6 * Math.cos(i * 0.31) + 3 * Math.sin(i * 3.5);
      columns.push(new THREE.CylinderGeometry(1.3, 2.2, h, 6).translate(2 * i, h / 2 - 19, Math.sin(i * 2)));
    }
    const falls = new THREE.Mesh(mergeGeometries(columns), solid(0x93e0ff));
    falls.position.set(p.x, p.y, p.z);
    falls.rotation.y = -p.yaw;
    group.add(falls);
  }
  if (kiosks) for (const f of kiosks) {
    const p = atFrac(f, 24), stand = new THREE.Group();
    const timber = solid(0x9c5128);
    const box = (w, h, d, x, y, z, mat) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      stand.add(mesh);
    };
    box(10, 2.5, 4, 0, 1, 0, timber);
    box(11, 0.35, 5, 0, 2.35, 0, solid(0x22cabb));
    for (const x of [-4, 4]) box(0.42, 4, 0.42, x, 4, 0, timber);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 3.5, 4), solid(0xffb342));
    roof.position.y = 7;
    roof.rotation.y = Math.PI / 4;
    stand.add(roof);
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.86, 2.8, 0.2), solid(side < 0 ? 0xe94051 : 0x19bbce));
      board.position.set(side * 6, 2.55, -1);
      board.rotation.z = side * 0.27;
      stand.add(board);
    }
    stand.position.set(p.x, gy(p.x, p.z), p.z);
    stand.rotation.y = -p.yaw;
    group.add(stand);
  }
}
