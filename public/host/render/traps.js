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

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n);

/** Placa do outdoor: anuncio inventado (sem marca real), cores fortes e letras grandes. */
function adTexture(seed) {
  const ads = [['OFICINA DO ZÉ', 'PNEU • FREIO • SOM', '#d8342a', '#ffd34a'], ['POSTO 24H', 'CAFÉ E PASTEL', '#1f5fae', '#ffffff'], ['SORVETE GELADO', 'LOGO ALI', '#2f9c5a', '#fff3c4'], ['MOTEL ESTRELA', 'TV • AR', '#7a2a8c', '#ffcf3a']];
  const [t1, t2, bg, fg] = ads[seed % ads.length];
  const c = document.createElement('canvas');
  c.width = 512; c.height = 224;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 512, 224);
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 170, 512, 54);
  x.fillStyle = fg; x.textAlign = 'center';
  x.font = 'bold 66px sans-serif'; x.fillText(t1, 256, 100);
  x.font = 'bold 36px sans-serif'; x.fillText(t2, 256, 208);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * 1.1.2: objeto que tomba pela base (fora a arvore). Coordenadas do pivo: base quebrada em y = 0, topo em y = H - BREAK.
 * `dir` = para onde cai (rumo a pista), `tan` = ao longo da pista. Devolve um Group para pendurar no pivo.
 */
function fallingModel(kind, H, dir, tan, M, seed) {
  const g = new THREE.Group(), top = H - BREAK;
  const yaw = -Math.atan2(tan.z, tan.x); // eixo x local ao longo da pista
  const add = (geo, mat, x, y, z, rotY = yaw) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = rotY; m.castShadow = true; g.add(m); return m; };
  if (kind === 'pole') { // poste de concreto com braco de luz sobre a pista e cruzeta da fiacao
    add(cyl(0.36, 0.5, top), M.concrete, 0, top / 2, 0);
    add(box(2.8, 0.22, 0.22), M.steel, dir.x * 1.3, top - 0.6, dir.z * 1.3, -Math.atan2(dir.z, dir.x));
    add(box(0.9, 0.25, 0.5), M.lamp, dir.x * 2.6, top - 0.8, dir.z * 2.6, -Math.atan2(dir.z, dir.x));
    add(box(3.2, 0.18, 0.18), M.wood, 0, top - 1.8, 0);
    for (const a of [-1.4, 0, 1.4]) add(cyl(0.09, 0.09, 0.35, 5), M.lamp, tan.x * a, top - 1.6, tan.z * a);
  } else if (kind === 'billboard') { // outdoor: duas pernas de aco e a placa no alto
    for (const a of [-2.6, 2.6]) add(cyl(0.2, 0.24, top - 2), M.steel, tan.x * a, (top - 2) / 2, tan.z * a);
    const ad = new THREE.MeshStandardMaterial({ map: adTexture(seed), roughness: 0.7 });
    add(box(9, 4, 0.25), [M.steel, M.steel, M.steel, M.steel, ad, ad], 0, top - 1.6, 0);
    add(box(9.2, 0.18, 0.9), M.steel, -dir.x * 0.4, top - 3.7, -dir.z * 0.4);
  } else if (kind === 'tank') { // caixa d'agua: torre de quatro pes com travessas e o tanque redondo em cima
    const leg = top - 3.6;
    for (const [a, b] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) add(cyl(0.14, 0.16, leg, 6), M.steel, tan.x * a + dir.x * b, leg / 2, tan.z * a + dir.z * b);
    for (let y = 2; y < leg; y += 3) add(box(2.6, 0.12, 2.6), M.steelDark, 0, y, 0);
    add(cyl(2.1, 2.1, 3.2, 14), M.tank, 0, leg + 1.6, 0);
    add(new THREE.ConeGeometry(2.25, 1.1, 14), M.tank, 0, leg + 3.75, 0);
  } else if (kind === 'scaffold') { // andaime: quatro montantes, travessas, pranchas e tela verde de obra
    for (const [a, b] of [[-2.2, -0.7], [2.2, -0.7], [-2.2, 0.7], [2.2, 0.7]]) add(cyl(0.07, 0.07, top, 5), M.steel, tan.x * a + dir.x * b, top / 2, tan.z * a + dir.z * b);
    for (let y = 2; y < top; y += 2.2) {
      add(box(4.6, 0.12, 1.5), M.plank, 0, y, 0);
      add(box(4.6, 0.06, 0.06), M.steel, -dir.x * 0.7, y + 1, -dir.z * 0.7);
    }
    const net = add(new THREE.PlaneGeometry(4.6, top - 1), M.net, -dir.x * 0.78, top / 2, -dir.z * 0.78);
    net.castShadow = false;
  } else if (kind === 'facade') { // fachada de sobrado: parede de tijolo com janelas, porta e beiral
    add(box(9, top, 0.6), M.brick, 0, top / 2, 0);
    for (let y = 2.2; y < top - 1.5; y += 3.2) for (const a of [-2.8, 0, 2.8]) {
      if (y < 3 && a === 0) { add(box(1.4, 2.4, 0.7), M.wood, tan.x * a, 1.2, tan.z * a); continue; }
      add(box(1.4, 1.6, 0.7), M.glass, tan.x * a, y + 0.6, tan.z * a);
    }
    add(box(9.6, 0.4, 1.4), M.concrete, dir.x * 0.3, top + 0.1, dir.z * 0.3);
  }
  return g;
}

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
  const M = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xa8a49b, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x7d838c, roughness: 0.45, metalness: 0.6 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.5, metalness: 0.5 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xe9e4d2, roughness: 0.4, emissive: 0x6a5a30, emissiveIntensity: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.9 }),
    plank: new THREE.MeshStandardMaterial({ color: 0xb88a4e, roughness: 0.85 }),
    net: new THREE.MeshStandardMaterial({ color: 0x2f8a3e, roughness: 0.9, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    tank: new THREE.MeshStandardMaterial({ color: 0x3f7fb5, roughness: 0.5, metalness: 0.35 }),
    brick: new THREE.MeshStandardMaterial({ color: 0xa4553a, roughness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.15, metalness: 0.4 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.85 }),
    cont: [0xb8382c, 0x1f6fb2, 0x2f8a4e, 0xd18a1e].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.3 })),
    crane: new THREE.MeshStandardMaterial({ color: 0xf2b21b, roughness: 0.5, metalness: 0.3 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.4, metalness: 0.6 }),
  };
  const tireGeo = new THREE.TorusGeometry(0.62, 0.3, 8, 14).rotateX(Math.PI / 2);
  const contGeo = box(7.2, 2.6, 2.6);
  const iconMat = new THREE.SpriteMaterial({ map: iconTexture(), depthTest: false, transparent: true });
  const iconBlast = new THREE.SpriteMaterial({ map: iconTexture('blast'), depthTest: false, transparent: true });
  const blastMat = new THREE.SpriteMaterial({ map: iconTexture('blast'), depthTest: false, transparent: true });
  const bombIcons = new Map();
  for (const t of sites) {
    const gy = track.terrain?.contains(t.bx, t.bz) ? track.terrain.heightAt(t.bx, t.bz) : t.y;
    const H = Math.max(10, t.len + 1.5);
    const kindT = t.kind || 'tree';
    if (kindT === 'tires' || kindT === 'crane') { items.push(specialTrap(t, gy)); continue; }
    // 1.0.0: a carga explode no tronco a BREAK de altura: o toco fica, o resto cai girando na base quebrada
    const pivot = new THREE.Group();
    pivot.position.set(t.bx, gy + BREAK, t.bz);
    const stump = new THREE.Mesh(kindT === 'tree' ? new THREE.CylinderGeometry(0.88, 0.95, BREAK, 8) : kindT === 'facade' ? box(9, BREAK, 0.7) : new THREE.CylinderGeometry(0.6, 0.7, BREAK, 8), kindT === 'tree' ? barkMat : kindT === 'facade' ? M.brick : M.concrete);
    stump.position.set(t.bx, gy + BREAK / 2, t.bz); stump.castShadow = true; stump.receiveShadow = true;
    parent.add(stump);
    const first0 = t.circles[0], last0 = t.circles[t.circles.length - 1];
    const dir0 = new THREE.Vector3(last0.x - first0.x, 0, last0.z - first0.z).normalize();
    const tan0 = new THREE.Vector3(-dir0.z, 0, dir0.x);
    if (kindT === 'facade') stump.rotation.y = -Math.atan2(tan0.z, tan0.x);
    if (kindT !== 'tree') pivot.add(fallingModel(kindT, H, dir0, tan0, M, t.id));
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.86, H - BREAK, 8), barkMat);
    trunk.position.y = (H - BREAK) / 2; trunk.castShadow = true; trunk.receiveShadow = true;
    if (kindT === 'tree') pivot.add(trunk);
    // carga presa no tronco (pisca durante o aviso)
    const charge = new THREE.Mesh(chargeGeo, chargeMat.clone());
    charge.position.set(0, -0.15, 0.85); charge.visible = false;
    pivot.add(charge);
    if (kindT !== 'tree') { /* o modelo ja esta no pivo */ } else if (kind === 'snow') { // pinheiro com neve: cones escuros empilhados e ponta branca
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
    const icon = new THREE.Sprite(kindT === 'tree' ? iconMat : iconBlast);
    icon.scale.setScalar(4.2);
    icon.position.set(t.bx, gy + H + 4, t.bz);
    icon.renderOrder = 5;
    icon.userData.h0 = H + 4;
    icon.visible = false;
    parent.add(icon);
    items.push({ t, pivot, shadow, axis, rest, icon, charge, th: 0, w: 0, bounces: 0, landed: false, H });
  }
  /** Pilha de pneus (estoura e espalha pela pista) e guindaste (o cabo arrebenta e o conteiner despenca). */
  function specialTrap(t, gy) {
    const g = new THREE.Group();
    parent.add(g);
    const c0 = t.circles[0], c1 = t.circles[t.circles.length - 1];
    const icon = new THREE.Sprite(iconBlast);
    icon.scale.setScalar(4.2); icon.renderOrder = 5; icon.visible = false;
    parent.add(icon);
    if (t.kind === 'tires') {
      const pile = [];
      for (let k = 0; k < t.circles.length; k++) {
        const m = new THREE.Mesh(tireGeo, M.tire);
        m.castShadow = true;
        const col = k % 3, lvl = Math.floor(k / 3);
        m.userData.home = new THREE.Vector3(t.bx + t.nz * (col - 1) * 1.4, gy + 0.3 + lvl * 0.6, t.bz - t.nx * (col - 1) * 1.4);
        m.position.copy(m.userData.home);
        g.add(m); pile.push(m);
      }
      icon.position.set(t.bx, gy + 6, t.bz); icon.userData.h0 = 6;
      return { t, special: 'tires', pile, icon, pivot: { position: { y: gy } }, gy };
    }
    // guindaste: torre trelicada na beira, lanca sobre a pista ate o meio do conteiner
    const cx = (c0.x + c1.x) / 2, cz = (c0.z + c1.z) / 2;
    const ox = cx - t.bx, oz = cz - t.bz, reach = Math.hypot(ox, oz);
    const H = 17;
    const mast = new THREE.Mesh(box(1.4, H, 1.4), M.crane); mast.position.set(t.bx, gy + H / 2, t.bz); mast.castShadow = true;
    const jib = new THREE.Mesh(box(reach + 6, 0.9, 0.9), M.crane); jib.castShadow = true;
    jib.position.set(t.bx + ox / 2 - (ox / reach) * 2, gy + H, t.bz + oz / 2 - (oz / reach) * 2);
    jib.rotation.y = -Math.atan2(oz, ox);
    const cab = new THREE.Mesh(box(2.2, 2, 2.2), M.steelDark); cab.position.set(t.bx, gy + H - 1.6, t.bz);
    const weight = new THREE.Mesh(box(2, 1.8, 1.8), M.concrete); weight.position.set(t.bx - (ox / reach) * 5, gy + H - 0.6, t.bz - (oz / reach) * 5);
    const hang = gy + 9;
    const cable = new THREE.Mesh(cyl(0.06, 0.06, 1, 4).translate(0, -0.5, 0), M.cable);
    cable.position.set(cx, gy + H, cz); cable.scale.y = H - hang - 1.3;
    const cont = new THREE.Mesh(contGeo, M.cont[t.id % M.cont.length]); cont.castShadow = true;
    cont.position.set(cx, hang, cz); cont.rotation.y = -Math.atan2(t.nx, -t.nz);
    g.add(mast, jib, cab, weight, cable, cont);
    icon.position.set(cx, hang + 4, cz); icon.userData.h0 = 0;
    return { t, special: 'crane', cont, cable, hang, ground: track.groundAt(cx, cz, -1, { y: 0, nx: 0, ny: 1, nz: 0 }).y + 1.3, icon, pivot: { position: { y: hang + 4 } }, vy: 0 };
  }
  function updateSpecial(it, dt, time) {
    const st = it.t.state;
    if (it.special === 'tires') {
      if (st === 'down') {
        it.k = Math.min(1, (it.k || 0) + dt / 0.6);
        it.pile.forEach((m, i) => {
          const c = it.t.circles[i], h = m.userData.home, e = it.k;
          m.position.set(h.x + (c.x - h.x) * e, h.y + (it.gy + 0.35 - h.y) * e + Math.sin(Math.PI * e) * 4, h.z + (c.z - h.z) * e);
          m.rotation.set(e * 9 + i, e * 4, e * 6 * (i % 2 ? 1 : -1));
          if (e >= 1) m.rotation.set(Math.PI / 2 * (i % 3 === 0 ? 0 : 1), i, 0); // deitado ou de pe, espalhado
        });
        if (it.k >= 1 && !it.landed) { it.landed = true; hooks.land?.(it.t, 4); }
      } else if (st === 'warn') {
        it.pile.forEach((m, i) => { m.position.x = m.userData.home.x + Math.sin(time * 50 + i) * 0.05; });
      } else if (it.k) {
        it.k = 0; it.landed = false;
        it.pile.forEach((m) => { m.position.copy(m.userData.home); m.rotation.set(0, 0, 0); });
      }
      return;
    }
    if (st === 'warn') { it.cont.rotation.z = Math.sin(time * 6) * 0.06 * Math.min(1, it.t.t * 2); it.cont.position.y = it.hang; }
    else if (st === 'down') {
      it.cable.visible = false;
      if (it.cont.position.y > it.ground) { it.vy += 40 * dt; it.cont.position.y = Math.max(it.ground, it.cont.position.y - it.vy * dt); it.cont.rotation.z = 0.08; }
      else if (!it.landed) { it.landed = true; it.cont.rotation.z = 0.03; hooks.land?.(it.t, 8); }
    } else if (it.landed || !it.cable.visible) { it.landed = false; it.vy = 0; it.cable.visible = true; it.cont.position.y = it.hang; it.cont.rotation.z = 0; }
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
        if (it.special) { updateSpecial(it, dt, time); continue; }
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
