// Arvores-armadilha (sim/traps.js): em pe na beira da pista, tremem com sombra no chao durante o aviso,
// caem atravessadas na pista e voltam a ficar em pe quando o tronco some.
import { iconImage } from '/shared/icons.js';
import * as THREE from 'three';
import { leafyCrownGeometry } from './world.js';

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
function iconTexture(name = 'tree') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(12,12,12,.78)'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
  x.lineWidth = 8; x.strokeStyle = '#ffb000'; x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const img = iconImage(name, '#ffb000'); // desenho SVG (sem emoji): entra quando a imagem carrega
  img.onload = () => { x.drawImage(img, 28, 26, 72, 72); t.needsUpdate = true; };
  return t;
}

const BREAK = 1.3; // altura do corte no tronco (u)
const FALL_K = 30; // aceleracao da queda: ~0,35 s do tranco ate o chao
const chargeGeo = new THREE.BoxGeometry(0.9, 0.6, 0.5);
const chargeMat = new THREE.MeshStandardMaterial({ color: 0x3a2a22, emissive: 0xff2200, emissiveIntensity: 0.2, roughness: 0.6 });

export function buildTraps(game, parent, hooks = {}) {
  const sites = game.traps?.sites || [];
  const track = game.track;
  const items = [];
  if (!sites.length && !track.scenery?.pumps?.length) return { update() {}, event() {}, arm() {} };
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d2f, roughness: 0.9, flatShading: true });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: shadowTexture(), transparent: true, opacity: 0, depthWrite: false });
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  let leafyGeo = null;
  const leafyMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x4f9638, roughness: 0.88 });
  const kind = track.theme?.kind;
  const pineGeo = new THREE.ConeGeometry(1, 1, 8);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1f4a33, roughness: 0.9, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 0.8, flatShading: true });
  const frondGeo = new THREE.BoxGeometry(5.5, 0.12, 1.1).translate(2.75, 0, 0);
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.85, side: THREE.DoubleSide });
  if (kind === 'coast') barkMat.color.set(0x8a6a48);
  const iconMat = new THREE.SpriteMaterial({ map: iconTexture(), depthTest: false, transparent: true });
  const blastMat = new THREE.SpriteMaterial({ map: iconTexture('blast'), depthTest: false, transparent: true });
  const bombIcons = new Map();
  for (const t of sites) {
    const gy = track.terrain?.contains(t.bx, t.bz) ? track.terrain.heightAt(t.bx, t.bz) : t.y;
    const H = Math.max(10, t.len + 1.5);
    // 1.0.0: a carga explode no tronco a BREAK de altura: o toco fica, o resto cai girando na base quebrada
    const pivot = new THREE.Group();
    pivot.position.set(t.bx, gy + BREAK, t.bz);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.95, BREAK, 8), barkMat);
    stump.position.set(t.bx, gy + BREAK / 2, t.bz); stump.castShadow = true; stump.receiveShadow = true;
    parent.add(stump);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.86, H - BREAK, 8), barkMat);
    trunk.position.y = (H - BREAK) / 2; trunk.castShadow = true; trunk.receiveShadow = true;
    pivot.add(trunk);
    // carga presa no tronco (pisca durante o aviso)
    const charge = new THREE.Mesh(chargeGeo, chargeMat.clone());
    charge.position.set(0, -0.15, 0.85); charge.visible = false;
    pivot.add(charge);
    if (kind === 'snow') { // pinheiro com neve: cones escuros empilhados e ponta branca
      for (const [y, r, h] of [[H * 0.45, 3.6, H * 0.4], [H * 0.66, 2.8, H * 0.34], [H * 0.85, 1.9, H * 0.28]]) {
        const c = new THREE.Mesh(pineGeo, pineMat);
        c.position.y = y - BREAK; c.scale.set(r, h, r); c.castShadow = true;
        pivot.add(c);
        const sn = new THREE.Mesh(pineGeo, snowMat);
        sn.position.y = y - BREAK + h * 0.28; sn.scale.set(r * 0.55, h * 0.45, r * 0.55);
        pivot.add(sn);
      }
    } else if (kind === 'coast') { // coqueiro: folhas compridas abertas no topo
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2, f = new THREE.Mesh(frondGeo, palmMat);
        f.position.set(Math.cos(a) * 1.6, H - BREAK + 0.2, Math.sin(a) * 1.6);
        f.rotation.set(0, -a, 0.55); f.castShadow = true;
        pivot.add(f);
      }
      const nut = new THREE.Mesh(crownGeo, barkMat); nut.position.y = H - BREAK - 0.4; nut.scale.setScalar(0.9); pivot.add(nut);
    } else {
      // mesma copa em tufos das arvores do cenario (world.js), na escala desta arvore (a copa de la vai de y 4 a 15)
      const c = new THREE.Mesh(leafyGeo ||= leafyCrownGeometry(), leafyMat);
      c.scale.setScalar(0.95); c.position.y = H + 0.8 - 14.4 * 0.95 - BREAK; c.castShadow = true; // topo da copa logo acima da ponta do tronco
      pivot.add(c);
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
    const rest = Math.PI / 2 + Math.atan2(BREAK, H - BREAK); // deitada: a ponta encosta no chao, o pe apoiado no toco
    const axis = new THREE.Vector3(dir.z, 0, -dir.x); // gira em torno da base quebrada, de pe para a pista
    const icon = new THREE.Sprite(iconMat);
    icon.scale.setScalar(4.2);
    icon.position.set(t.bx, gy + H + 4, t.bz);
    icon.renderOrder = 5;
    icon.userData.h0 = H + 4;
    icon.visible = false;
    parent.add(icon);
    items.push({ t, pivot, shadow, axis, rest, icon, charge, th: 0, w: 0, bounces: 0, landed: false, H });
  }
  return {
    update(dt, time) {
      // icone: aparece na arvore que algum piloto humano (ou bot) ja pode derrubar
      const ready = new Set(), bombs = new Set();
      for (const c of game.cars) if (c.alive && (c.bar || 0) >= 1) { const g = game.traps.targetAhead(c); if (g?.kind === 'tree') ready.add(g.t); else if (g) bombs.add(g.p); }
      // explosivos (barril, bomba, dinamite) que alguem ja pode detonar: icone de explosao em cima; os armados piscam
      for (const [p, sp] of bombIcons) if (!bombs.has(p) && !p.lit) { sp.visible = false; }
      for (const p of bombs) {
        let sp = bombIcons.get(p);
        if (!sp) { sp = new THREE.Sprite(blastMat); sp.scale.setScalar(3.6); sp.renderOrder = 5; parent.add(sp); bombIcons.set(p, sp); }
        sp.visible = true; sp.material = blastMat;
        sp.position.set(p.x, p.y + 5 + Math.sin(time * 4) * 0.35, p.z);
      }
      for (const [p, sp] of bombIcons) if (p.lit) { sp.visible = Math.sin(time * 30) > 0; sp.material = blastMat; sp.scale.setScalar(4.4); sp.position.set(p.x, p.y + 4.2, p.z); }
      else if (sp.scale.x !== 3.6) sp.scale.setScalar(3.6);
      for (const it of items) {
        it.icon.visible = ready.has(it.t);
        if (it.icon.visible) it.icon.position.y = it.pivot.position.y + it.icon.userData.h0 + Math.sin(time * 4) * 0.4;
        const st = it.t.state;
        if (st === 'warn') {
          const k = Math.min(1, it.t.t / 1.0); // 0 -> 1 durante o aviso
          // a carga pisca cada vez mais rapido; a arvore so treme (ainda inteira)
          it.charge.visible = true;
          it.charge.material.emissiveIntensity = Math.sin(time * (10 + 30 * k)) > 0 ? 3 : 0.2;
          it.th = 0.012 * Math.sin(time * 40) * k; it.w = 0;
          it.pivot.quaternion.setFromAxisAngle(it.axis, it.th);
          it.shadow.scale.x = 0.25 + 0.75 * k;
          it.shadow.material.opacity = 0.18 + 0.4 * k;
          it.bounces = 0; it.landed = false;
        } else if (st === 'down') {
          if (it.charge.visible) { it.charge.visible = false; it.th = 0.1; it.w = 2.4; } // explodiu: tranco inicial
          // queda de verdade: barra presa na base, gravidade acelera com o seno do angulo; quica e assenta
          if (!it.landed) {
            const h = Math.min(dt, 1 / 30);
            it.w += FALL_K * Math.sin(Math.min(it.th, Math.PI / 2)) * h;
            it.th += it.w * h;
            if (it.th >= it.rest) {
              it.th = it.rest;
              if (it.bounces === 0) hooks.land?.(it.t, it.H);
              if (it.w > 1.2 && it.bounces < 2) { it.w = -it.w * 0.28; it.bounces++; } else { it.w = 0; it.landed = true; }
            }
          }
          it.pivot.quaternion.setFromAxisAngle(it.axis, it.th);
          it.shadow.scale.x = 1;
          it.shadow.material.opacity = Math.max(0, it.shadow.material.opacity - dt * 2);
        } else {
          it.th = 0; it.w = 0; it.landed = false; it.charge.visible = false;
          it.pivot.quaternion.identity();
          it.shadow.material.opacity = 0;
          it.shadow.scale.x = 0.01;
        }
      }
    },
    event() {},
    arm() {}, // o pisca do explosivo armado vem do proprio update (p.lit)
  };
}
