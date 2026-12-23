// Campo de Provas (1.1.0): placas com o nome de cada coisa deitadas no chao, para conferir modelo por modelo.
import * as THREE from 'three';

function labelTexture(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(15,18,24,0.82)';
  x.beginPath(); x.roundRect(4, 4, 504, 120, 22); x.fill();
  x.strokeStyle = 'rgba(255,214,80,0.95)'; x.lineWidth = 6; x.stroke();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `bold ${sub ? 50 : 60}px system-ui, sans-serif`;
  x.fillText(text, 256, sub ? 50 : 66);
  if (sub) { x.font = '30px system-ui, sans-serif'; x.fillStyle = '#ffd650'; x.fillText(sub, 256, 98); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Placa deitada no chao em (x, y, z), virada para quem vem pela pista (rumo `yaw`). */
function sign(group, text, x, y, z, yaw, w = 9, sub = '') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: labelTexture(text, sub), transparent: true, depthWrite: false }));
  m.rotation.order = 'YXZ';
  m.rotation.set(-Math.PI / 2, -yaw, 0); // deitada, com o texto ao longo da pista
  m.position.set(x, y + 0.12, z);
  m.renderOrder = 2;
  group.add(m);
  return m;
}

export function buildLabSigns(track, parent) {
  const group = new THREE.Group();
  group.name = 'lab-signs';
  parent.add(group);
  const L = track.length;
  // um nome na frente de cada objeto da galeria (mais perto da pista)
  for (const p of track.scenery?.props || []) {
    if (!p.label) continue;
    const near = track.nearest(p.x, p.z, -1, {});
    const pt = track.pointAt(near.s);
    const toRoad = Math.sign(near.d) || 1;
    const off = 5 + Math.min(6, (p.r ?? 2));
    const x = p.x - pt.nx * toRoad * off, z = p.z - pt.nz * toRoad * off;
    const y = track.terrain ? track.terrain.heightAt(x, z) : p.y;
    sign(group, p.label, x, y, z, Math.atan2(pt.tz, pt.tx));
  }
  // zonas de pessoas e bichos com nome (def.living.*[i].label) e os trechos do LAB
  const liv = track.def.living || {};
  for (const list of Object.values(liv)) {
    if (!Array.isArray(list)) continue;
    for (const z of list) {
      const name = z.label || z.sp;
      if (!name) continue;
      const s = ((z.from + z.to) / 2) * L, pt = track.pointAt(s);
      const d = -(track.def.halfWidth + 5);
      const x = pt.x + pt.nx * d, zz = pt.z + pt.nz * d;
      sign(group, name, x, track.terrain ? track.terrain.heightAt(x, zz) : 0, zz, Math.atan2(pt.tz, pt.tx), 8);
    }
  }
  for (const [name, at] of track.def.labSigns || []) {
    const pt = track.pointAt(at * L);
    sign(group, name, pt.x, track.elevAt(at * L), pt.z, Math.atan2(pt.tz, pt.tx), 22, 'Campo de Provas');
  }
  return group;
}
