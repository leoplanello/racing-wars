// Arvores-armadilha (sim/traps.js): em pe na beira da pista, tremem com sombra no chao durante o aviso,
// caem atravessadas na pista e voltam a ficar em pe quando o tronco some.
import { iconImage } from '/shared/icons.js';
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

/** Textura da sombra: tronco fino e copa larga na ponta, bordas bem suaves (alfa). */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.filter = 'blur(5px)';
  x.fillStyle = '#fff';
  x.beginPath(); x.ellipse(95, 32, 92, 5, 0, 0, Math.PI * 2); x.fill(); // tronco
  x.beginPath(); x.ellipse(205, 32, 44, 22, 0, 0, Math.PI * 2); x.fill(); // copa
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Icone sobre a arvore que da para derrubar: circulo ambar com a arvore. */
function iconTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(12,12,12,.78)'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
  x.lineWidth = 8; x.strokeStyle = '#ffb000'; x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const img = iconImage('tree', '#ffb000'); // desenho SVG (sem emoji): entra quando a imagem carrega
  img.onload = () => { x.drawImage(img, 28, 26, 72, 72); t.needsUpdate = true; };
  return t;
}

export function buildTraps(game, parent) {
  const sites = game.traps?.sites || [];
  const track = game.track;
  const items = [];
  if (!sites.length) return { update() {}, event() {} };
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d2f, roughness: 0.9, flatShading: true });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: shadowTexture(), transparent: true, opacity: 0, depthWrite: false });
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  const kind = track.theme?.kind;
  const pineGeo = new THREE.ConeGeometry(1, 1, 8);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1f4a33, roughness: 0.9, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 0.8, flatShading: true });
  const frondGeo = new THREE.BoxGeometry(5.5, 0.12, 1.1).translate(2.75, 0, 0);
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.85, side: THREE.DoubleSide });
  if (kind === 'coast') barkMat.color.set(0x8a6a48);
  const iconMat = new THREE.SpriteMaterial({ map: iconTexture(), depthTest: false, transparent: true });
  for (const t of sites) {
    const gy = track.terrain?.contains(t.bx, t.bz) ? track.terrain.heightAt(t.bx, t.bz) : t.y;
    const H = Math.max(10, t.len + 1.5);
    const pivot = new THREE.Group();
    pivot.position.set(t.bx, gy, t.bz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, H, 8), barkMat);
    trunk.position.y = H / 2; trunk.castShadow = true; trunk.receiveShadow = true;
    pivot.add(trunk);
    if (kind === 'snow') { // pinheiro com neve: cones escuros empilhados e ponta branca
      for (const [y, r, h] of [[H * 0.45, 3.6, H * 0.4], [H * 0.66, 2.8, H * 0.34], [H * 0.85, 1.9, H * 0.28]]) {
        const c = new THREE.Mesh(pineGeo, pineMat);
        c.position.y = y; c.scale.set(r, h, r); c.castShadow = true;
        pivot.add(c);
        const sn = new THREE.Mesh(pineGeo, snowMat);
        sn.position.y = y + h * 0.28; sn.scale.set(r * 0.55, h * 0.45, r * 0.55);
        pivot.add(sn);
      }
    } else if (kind === 'coast') { // coqueiro: folhas compridas abertas no topo
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2, f = new THREE.Mesh(frondGeo, palmMat);
        f.position.set(Math.cos(a) * 1.6, H + 0.2, Math.sin(a) * 1.6);
        f.rotation.set(0, -a, 0.55); f.castShadow = true;
        pivot.add(f);
      }
      const nut = new THREE.Mesh(crownGeo, barkMat); nut.position.y = H - 0.4; nut.scale.setScalar(0.9); pivot.add(nut);
    } else {
      for (const [y, s, ox] of [[H * 0.78, 3.4, 0], [H * 0.92, 2.6, 0.9], [H * 0.66, 2.4, -1.1], [H * 1.02, 2, -0.4]]) {
        const c = new THREE.Mesh(crownGeo, leafMat);
        c.position.set(ox, y, ox * 0.6); c.scale.setScalar(s); c.castShadow = true;
        pivot.add(c);
      }
    }
    parent.add(pivot);
    // sombra no chao onde o tronco vai cair
    const first = t.circles[0], last = t.circles[t.circles.length - 1];
    const lx = last.x - first.x, lz = last.z - first.z, len = Math.hypot(lx, lz) + 3;
    // sombra suave com a forma da arvore deitada (tronco fino + copa larga na ponta), cresce enquanto ela inclina
    const sg = new THREE.PlaneGeometry(len, 7);
    sg.translate(len / 2, 0, 0); // origem no pe da arvore: escala ao longo do comprimento a partir dali
    const shadow = new THREE.Mesh(sg, shadowMat.clone());
    shadow.rotation.x = -Math.PI / 2;
    shadow.rotation.z = -Math.atan2(lz, lx);
    shadow.position.set(first.x - (lx / (len - 3)) * 1.5, t.y + 0.09, first.z - (lz / (len - 3)) * 1.5);
    shadow.scale.x = 0.01;
    shadow.renderOrder = 2;
    parent.add(shadow);
    const dir = new THREE.Vector3(lx, 0, lz).normalize();
    const down = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(dir.x, -0.02, dir.z).normalize());
    const icon = new THREE.Sprite(iconMat);
    icon.scale.setScalar(4.2);
    icon.position.set(t.bx, gy + H + 4, t.bz);
    icon.renderOrder = 5;
    icon.userData.h0 = H + 4;
    icon.visible = false;
    parent.add(icon);
    items.push({ t, pivot, shadow, down, icon, fallK: 0, shake: 0 });
  }
  return {
    update(dt, time) {
      // icone: aparece na arvore que algum piloto humano (ou bot) ja pode derrubar
      const ready = new Set();
      for (const c of game.cars) if (c.alive && (c.bar || 0) >= 1) { const s = game.traps.siteAhead(c); if (s) ready.add(s); }
      for (const it of items) {
        it.icon.visible = ready.has(it.t);
        if (it.icon.visible) it.icon.position.y = it.pivot.position.y + it.icon.userData.h0 + Math.sin(time * 4) * 0.4;
        const st = it.t.state;
        if (st === 'warn') {
          const k = Math.min(1, it.t.t / 1.0); // 0 -> 1 durante o aviso
          // inclina para a pista (ate ~14 graus) tremendo; a sombra alonga junto
          const lean = 0.24 * k * k + 0.03 * Math.sin(time * 38) * Math.min(1, it.t.t * 2);
          it.pivot.quaternion.identity().slerp(it.down, lean / (Math.PI / 2));
          it.shadow.scale.x = 0.25 + 0.75 * k;
          it.shadow.material.opacity = 0.18 + 0.4 * k;
          it.fallK = 0;
        } else if (st === 'down') {
          it.fallK = Math.min(1, it.fallK + dt / 0.45);
          const k = it.fallK * it.fallK; // acelera na queda
          it.pivot.quaternion.identity().slerp(it.down, k);
          it.shadow.scale.x = 1;
          it.shadow.material.opacity = Math.max(0, it.shadow.material.opacity - dt * 2);
        } else {
          it.fallK = 0;
          it.pivot.quaternion.identity();
          it.shadow.material.opacity = 0;
          it.shadow.scale.x = 0.01;
        }
      }
    },
    event() {},
  };
}
