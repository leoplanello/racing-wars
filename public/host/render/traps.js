// Arvores-armadilha (sim/traps.js): em pe na beira da pista, tremem com sombra no chao durante o aviso,
// caem atravessadas na pista e voltam a ficar em pe quando o tronco some.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export function buildTraps(game, parent) {
  const sites = game.traps?.sites || [];
  const track = game.track;
  const items = [];
  if (!sites.length) return { update() {}, event() {} };
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d2f, roughness: 0.9, flatShading: true });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  for (const t of sites) {
    const gy = track.terrain?.contains(t.bx, t.bz) ? track.terrain.heightAt(t.bx, t.bz) : t.y;
    const H = Math.max(10, t.len + 1.5);
    const pivot = new THREE.Group();
    pivot.position.set(t.bx, gy, t.bz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, H, 8), barkMat);
    trunk.position.y = H / 2; trunk.castShadow = true; trunk.receiveShadow = true;
    pivot.add(trunk);
    for (const [y, s, ox] of [[H * 0.78, 3.4, 0], [H * 0.92, 2.6, 0.9], [H * 0.66, 2.4, -1.1], [H * 1.02, 2, -0.4]]) {
      const c = new THREE.Mesh(crownGeo, leafMat);
      c.position.set(ox, y, ox * 0.6); c.scale.setScalar(s); c.castShadow = true;
      pivot.add(c);
    }
    parent.add(pivot);
    // sombra no chao onde o tronco vai cair
    const first = t.circles[0], last = t.circles[t.circles.length - 1];
    const lx = last.x - first.x, lz = last.z - first.z, len = Math.hypot(lx, lz) + 3;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.2), shadowMat.clone());
    shadow.rotation.x = -Math.PI / 2;
    shadow.rotation.z = -Math.atan2(lz, lx);
    shadow.position.set((first.x + last.x) / 2, t.y + 0.09, (first.z + last.z) / 2);
    shadow.renderOrder = 2;
    parent.add(shadow);
    const dir = new THREE.Vector3(lx, 0, lz).normalize();
    const down = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(dir.x, -0.02, dir.z).normalize());
    items.push({ t, pivot, shadow, down, fallK: 0, shake: 0 });
  }
  const q = new THREE.Quaternion();
  return {
    update(dt, time) {
      for (const it of items) {
        const st = it.t.state;
        if (st === 'warn') {
          it.shadow.material.opacity = Math.min(0.5, it.shadow.material.opacity + dt * 0.6);
          const a = 0.035 * Math.sin(time * 38) * Math.min(1, it.t.t * 2);
          q.setFromAxisAngle(new THREE.Vector3(-it.down.z, 0, it.down.x).normalize(), a);
          it.pivot.quaternion.copy(q);
          it.fallK = 0;
        } else if (st === 'down') {
          it.fallK = Math.min(1, it.fallK + dt / 0.45);
          const k = it.fallK * it.fallK; // acelera na queda
          it.pivot.quaternion.identity().slerp(it.down, k);
          it.shadow.material.opacity = Math.max(0, it.shadow.material.opacity - dt * 2);
        } else {
          it.fallK = 0;
          it.pivot.quaternion.identity();
          it.shadow.material.opacity = 0;
        }
      }
    },
    event() {},
  };
}
