// Atores dinamicos: picapes, caixas de item, minas, misseis e ondas Whomp.
import * as THREE from 'three';
import { dedupe } from './tiles.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS } from '/shared/protocol.js';
import { buildTruck, hulkGeometry, BODY_KINDS, buildMine, buildWheel, buildIceCube, buildClawHead } from './models.js';
import { TRAIL, OIL } from '/sim/items.js';
import { WRECKS } from '/sim/game.js';

import { crateTexture, oilTexture, beamTexture, softShadowTexture, glowTexture } from './textures.js';

const WHOMP_R = 16;
const CAR_SCALE = 0.72; // o modelo e desenhado em escala maior; o carro do jogo e ~30% menor

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });

/** Carroceria escolhida pelo piloto; sem escolha, uma por numero de piloto. */
const kindOf = (c) => BODY_KINDS[c.body ?? (c.from ?? c.id) % BODY_KINDS.length];

const updateWorld = THREE.Object3D.prototype.updateMatrixWorld;
/** Peca escondida (modelos dos poderes no teto, gelo, paineis que ja estao no lote) nao recalcula matrizes a cada quadro. */
function sleepHidden(o) { o.updateMatrixWorld = function (force) { if (this.visible) updateWorld.call(this, force); }; }

export class Actors {
  constructor(scene, { shadows = true } = {}) {
    this.scene = scene;
    this.shadows = shadows;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.cars = new Map();
    this.boxes = [];
    this.mines = [];
    this.missiles = [];
    this.shocks = [];
    this.trails = [];
    this.wheelViews = [];
    this.mortarViews = [];
    this.clawViews = [];
    this.cargoViews = [];
    this.cargoNow = []; // 1.1.2: cargas da garra neste quadro (main.js segura pessoas e bichos com living.hold)
    this.laserViews = [];
    this.oilViews = [];
    this.hulkLots = new Map();
    this.hulkMat = std(0xffffff, { roughness: 0.95, metalness: 0.1 });
    this.hulkPose = new THREE.Object3D();
    this.hulkColor = new THREE.Color();
    this.oilMat = std(0xffffff, { map: oilTexture(), transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.35, polygonOffset: true, polygonOffsetFactor: -5 });
    this.oilGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -5 });
    this.beamGeo = new THREE.PlaneGeometry(17, 9).rotateX(-Math.PI / 2);
    this.flameMat = new THREE.SpriteMaterial({ map: glowTexture('255,150,40'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 });
    this.blobMat = new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.boxGeo = new RoundedBoxGeometry(2.4, 2.4, 2.4, 2, 0.12);
    this.boxMat = std(0xffffff, { map: crateTexture(), roughness: 0.82, emissive: 0xffd9a0, emissiveIntensity: 2 }); this.boxMat.emissiveMap = this.boxMat.map; // 1.5.0: acesa por dentro
    // // 0.9.0: caixote de madeira de verdade, sem brilho de brinquedo
    this.caseGeo = new RoundedBoxGeometry(2.9, 1.45, 2.0, 2, 0.22); // estojo de equipamento militar
    this.caseMat = std(0x3b4429, { roughness: 0.5, metalness: 0.25 });
    this.caseBandGeo = new THREE.BoxGeometry(2.96, 0.22, 2.06);
    this.caseBandMat = std(0xc98a12, { roughness: 0.6, emissive: 0x3a2400, emissiveIntensity: 0.5 });
    this.boxGlowMat = new THREE.SpriteMaterial({ map: glowTexture('255,214,70'), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.95 });
    this.glowMat = new THREE.SpriteMaterial({ map: glowTexture('90,185,255'), transparent: true, depthWrite: false, opacity: 0.8 });
  }

  clear() {
    if (this.fleet) {
      for (const mesh of this.fleet) mesh.dispose();
      this.paint.dispose();
      this.fleet = null;
    }
    for (const lot of this.hulkLots.values()) { lot.geometry.dispose(); lot.dispose(); }
    this.hulkLots.clear();
    this.root.clear();
    this.cars.clear();
    this.boxes.length = this.mines.length = this.missiles.length = this.shocks.length = this.trails.length = this.wheelViews.length = this.mortarViews.length = this.clawViews.length = this.laserViews.length = this.oilViews.length = 0;
  }

  // Os painéis saem de batchBody na mesma ordem para todos os carros da mesma carroceria; cada carroceria tem seu lote
  // (`truck.lot`) e os pneus, iguais em todas, ficam na última malha de `fleet`.
  // Itens, fogo e destroços continuam individuais.
  batchFleet(n) {
    const trucks = [...this.cars.values()].map((v) => v.truck);
    this.paint = trucks[0].body.clone();
    this.paint.color.set(0xffffff);
    this.paint.emissive.set(0);
    // o brilho proprio da pintura (emissive = 10% da cor) tambem por instancia, para o lote sair igual ao carro avulso
    const glow = trucks[0].body.emissiveIntensity.toFixed(3);
    this.paint.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${glow};`); };
    this.paint.customProgramCacheKey = () => 'fleetPaint';
    const batch = (truck, part, max) => {
      const painted = part.material === truck.body;
      const mesh = new THREE.InstancedMesh(dedupe(part.geometry), painted ? this.paint : part.material, max);
      mesh.castShadow = part.castShadow;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Crie o atributo antes do aquecimento para compilar a variante com cor.
      if (painted) {
        mesh.setColorAt(0, truck.body.color);
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      this.root.add(mesh);
      return mesh;
    };
    const lots = new Map();
    for (const t of trucks) {
      if (!lots.has(t.kind)) {
        const lot = t.panels.map((part) => batch(t, part, trucks.filter((o) => o.kind === t.kind).length));
        for (const mesh of lot) mesh.instanceMatrix = lot[0].instanceMatrix; // todas as pecas andam com o carro: um envio por quadro, nao um por peca
        lots.set(t.kind, lot);
      }
      t.lot = lots.get(t.kind);
    }
    this.fleet = [...lots.values()].flat();
    this.fleet.push(batch(trucks[0], trucks[0].wheels[0].tire, 4 * n + WRECKS.wheels));
    // sombra da roda: um cilindro com a medida do pneu e dos cravos (os 2.816 triangulos do pneu nao cabem num texel da sombra)
    const tires = this.fleet[this.fleet.length - 1], shade = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.86, 0.86, 0.84, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), 4 * n + WRECKS.wheels);
    shade.castShadow = tires.castShadow; tires.castShadow = shade.frustumCulled = false;
    shade.instanceMatrix = tires.instanceMatrix; shade.count = 0; // so existe no passe de sombra
    shade.onBeforeShadow = () => { shade.count = tires.count; };
    shade.onAfterShadow = () => { shade.count = 0; };
    tires.add(shade);
    this.wheelMatrix = new THREE.Matrix4();
    this.wheelPose = new THREE.Object3D();
    this.wheelPose.scale.setScalar(CAR_SCALE);
  }

  /** Um lote de carcacas por carroceria em uso, criado com a frota para nao travar no primeiro spawn. */
  buildHulks(game) {
    for (const kind of new Set(game.cars.map(kindOf))) this.hulkLot(kind);
  }

  hulkLot(kind) {
    let lot = this.hulkLots.get(kind);
    if (lot) return lot;
    lot = new THREE.InstancedMesh(hulkGeometry(kind), this.hulkMat, WRECKS.max);
    lot.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lot.setColorAt(0, this.hulkColor);
    lot.castShadow = lot.receiveShadow = true;
    lot.count = 0;
    this.hulkLots.set(kind, lot);
    this.root.add(lot);
    return lot;
  }

  /** Carcacas de rodadas passadas (game.hulks): um lote por carroceria, escuras com um resto da pintura. */
  syncHulks(game) {
    const lots = this.hulkLots, pose = this.hulkPose;
    for (const lot of lots.values()) lot.count = 0;
    for (const h of game.hulks) {
      const kind = kindOf(h);
      const lot = this.hulkLot(kind); // a carcaca pode ser de um carro que nao esta mais na frota
      pose.position.set(h.x, h.y, h.z);
      pose.quaternion.set(h.q[0], h.q[1], h.q[2], h.q[3]);
      pose.scale.setScalar(CAR_SCALE * (h.state === 'falling' ? Math.max(0.05, 1 - h.fall * 0.5) : 1));
      pose.updateMatrix();
      lot.setColorAt(lot.count, this.hulkColor.set(COLORS[h.paint ?? h.color].hex).multiplyScalar(0.06).addScalar(0.01));
      lot.setMatrixAt(lot.count++, pose.matrix);
    }
    for (const lot of lots.values()) {
      lot.visible = lot.count > 0;
      if (!lot.count) continue;
      lot.instanceMatrix.needsUpdate = lot.instanceColor.needsUpdate = true;
      lot.computeBoundingSphere();
    }
  }

  writeTruck(truck, wreck) {
    for (const part of truck.panels) part.visible = wreck;
    for (const w of truck.wheels) w.tire.visible = false;
    if (wreck) return;
    truck.group.updateMatrix();
    const m = truck.group.matrix;
    truck.lot[0].setMatrixAt(truck.lot[0].count, m);
    for (const mesh of truck.lot) {
      if (mesh.material === this.paint) {
        const c = truck.body.color, A = mesh.instanceColor.array, j = mesh.count * 3;
        if (A[j] !== Math.fround(c.r) || A[j + 1] !== Math.fround(c.g) || A[j + 2] !== Math.fround(c.b)) { mesh.setColorAt(mesh.count, truck.body.color); mesh.instanceColor.needsUpdate = true; }
      }
      mesh.count++;
    }
    const tires = this.fleet[this.fleet.length - 1];
    for (const { pivot, tire } of truck.wheels) {
      pivot.updateMatrix();
      tire.updateMatrix();
      this.wheelMatrix.multiplyMatrices(m, pivot.matrix).multiply(tire.matrix);
      tires.setMatrixAt(tires.count++, this.wheelMatrix);
    }
  }

  /** Furo de bala num lado da lataria (ate 10 por carro). */
  bulletHole(id) {
    const h = this.cars.get(id)?.holes;
    if (!h || h.count >= 10) return;
    const side = Math.random() < 0.5 ? -1 : 1, o = new THREE.Object3D();
    o.position.set(-2.2 + Math.random() * 4.4, 1.3 + Math.random() * 0.9, side * 1.56);
    o.rotation.y = side < 0 ? Math.PI : 0;
    o.updateMatrix();
    h.setMatrixAt(h.count++, o.matrix);
    h.instanceMatrix.needsUpdate = true;
  }
  clearHoles() { for (const v of this.cars.values()) if (v.holes) v.holes.count = 0; }

  setup(game) {
    this.clear();
    this.track = game.track;
    this.buildHulks(game);
    for (const c of game.cars) {
      const truck = buildTruck(COLORS[c.paint ?? c.color].hex, kindOf(c));
      truck.group.scale.setScalar(CAR_SCALE);
      this.root.add(truck.group);
      let blob = null;
      if (!this.shadows) {
        blob = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.8).rotateX(-Math.PI / 2), this.blobMat);
        this.root.add(blob);
      }
      // cubo de gelo (aparece quando o carro congela); vive dentro do grupo do carro, entao acompanha a posicao e o giro
      const cube = buildIceCube(5.3, 4.1, 3.7);
      cube.position.set(0, 1.75, 0);
      cube.visible = false;
      cube.traverse((o) => { o.renderOrder = 5; });
      truck.group.add(cube);
      // farois no chao (pistas de noite)
      let beam = null;
      if (game.track.theme?.night) {
        beam = new THREE.Mesh(this.beamGeo, this.beamMat);
        beam.position.set(11, 0.22, 0);
        truck.group.add(beam);
      }
      // 1.1.2: furos de bala na lataria (tiroteio do deserto); somem na rodada nova
      const holes = new THREE.InstancedMesh(this.holeGeo ||= new THREE.CircleGeometry(0.2, 8), this.holeMat ||= new THREE.MeshBasicMaterial({ color: 0x0c0c0c }), 10);
      holes.count = 0; holes.frustumCulled = false;
      truck.group.add(holes);
      truck.group.traverse(sleepHidden);
      this.cars.set(c.id, { truck, blob, cube, beam, holes, bounce: Math.random() * 6 });
    }
    // escondidas: so para os shaders do oleo, do laser, da onda magnetica, do gelo e das sombras de 2 lados compilarem na carga (warmShaders)
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.warmMats ||= [this.oilMat, new THREE.MeshBasicMaterial({ ...add, toneMapped: false }), new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide }),
      new THREE.LineBasicMaterial(add), std(0xffffff, { side: THREE.DoubleSide }), std(0xffffff, { flatShading: true }), std(0xffffff, { transparent: true, side: THREE.DoubleSide })];
    for (const mat of this.warmMats) {
      const warm = new (mat.isLineBasicMaterial ? THREE.LineSegments : THREE.Mesh)(this.oilGeo, mat);
      warm.visible = false;
      warm.castShadow = !mat.transparent;
      this.root.add(warm);
    }
    if (game.cars.length >= 3) this.batchFleet(game.cars.length);
    for (const b of game.items.boxes) {
      const g = new THREE.Group();
      const isCase = false; // 1.1.1: todas como caixote de madeira no chao (estilo antigo pedido pelo Leonardo)
      const m = new THREE.Mesh(isCase ? this.caseGeo : this.boxGeo, isCase ? this.caseMat : this.boxMat);
      m.castShadow = true;
      g.add(m);
      if (isCase) { const band = new THREE.Mesh(this.caseBandGeo, this.caseBandMat); band.position.y = 0.1; g.add(band); }
      const glow = new THREE.Sprite(this.boxGlowMat); glow.scale.setScalar(11); g.add(glow); // 1.5.0: a caixa brilha (o caixote e o mesmo)
      this.root.add(g);
      this.boxes.push({ g, m, isCase, yaw: (this.boxes.length * 2.39) % (Math.PI * 2), y: b.y ?? game.track.elevAt(b.s) + (b.h || 0) });
    }
  }

  update(game, time, dt) {
    const track = game.track;
    this.boxGlowMat.opacity = 0.85 + 0.15 * Math.sin(time * 4);
    if (this.fleet) for (const mesh of this.fleet) mesh.count = 0;
    for (const c of game.cars) {
      const v = this.cars.get(c.id);
      if (!v) continue;
      const show = !c.hidden;
      const { truck } = v;
      truck.group.visible = show;
      if (v.blob) v.blob.visible = show && c.state !== 'falling';
      if (!show) continue;
      const g = truck.group;
      const bump = 0; // 1.1.1: sem o balanco senoidal de brinquedo (o carro parecia subir e descer sozinho no plano)
      // c.y e a altitude absoluta (a fisica garante carro acima do chao). Pistas de mapa podem ter piso bem abaixo de zero (MAP56 ~ -52):
      // so as pistas de curva fixa seguram o carro em -8 (afundando no rio)
      g.position.set(c.x, game.track.map ? c.y + bump : Math.max(-8, c.y + bump), c.z);
      if (c.state === 'falling') {
        g.rotation.set(0, -c.h + c.spin, 0, 'YXZ');
        g.rotation.z = c.fall * 1.8;
        g.scale.setScalar(CAR_SCALE * Math.max(0.25, 1 - c.fall * 0.45));
      } else {
        g.scale.setScalar(CAR_SCALE);
        g.quaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]); // orientacao vem da simulacao (rumo, terreno, capotamento)
        if (c.state === 'run') {
          g.rotateX(c.steerSm * Math.min(1, c.speed / 24) * 0.07); // inclina nas curvas
        }
      }
      truck.setWreck(c.state === 'wreck');
      // turbina e aerofolio ficam montados enquanto o nitro estiver ativo, mesmo depois de usado
      // garra disparada: a base fica no teto enquanto o cabo estiver fora
      const clawOut = game.items.claws.some((k) => k.owner === c.id);
      truck.setItem(c.alive ? (c.boost > 0 ? 'nitro' : clawOut ? 'clawOut' : c.item) : null, time);
      if (v.beam) v.beam.visible = c.state !== 'wreck' && !c.air;
      v.cube.visible = c.freeze > 0 && c.state !== 'wreck';
      if (v.cube.visible) v.cube.userData.setOpacity(c.freeze < 0.7 ? 0.55 + 0.27 * Math.abs(Math.sin(time * 28)) : 1); // pisca antes de quebrar
      truck.setSteer(c.steerSm);
      truck.spin((c.speed * dt) / (0.82 * CAR_SCALE));
      if (this.fleet) this.writeTruck(truck, c.state === 'wreck');
      truck.flame.visible = c.boost > 0;
      if (c.boost > 0) truck.flame.scale.set(0.8 + Math.random() * 0.7, 1, 1);
      if (v.blob) {
        const gnd = this._g || (this._g = { y: 0, nx: 0, ny: 1, nz: 0 });
        const gy = track.map ? track.map.groundAt(c.x, c.z, c.y + 0.3, gnd).y : c.near ? track.groundFromNear(c.near, gnd, c.x, c.z).y : 0;
        v.blob.position.set(c.x, gy + 0.1, c.z);
        v.blob.rotation.y = -c.h;
        v.blob.scale.setScalar(Math.max(0.35, 1 - Math.max(0, c.y) * 0.06));
      }
    }
    // Reaproveita as vagas dos pneus dos carros que explodiram.
    // No modo com respawn pode haver mais pneus que vagas. O excedente
    // usa os modelos individuais, sem descartar nenhum corpo da simulação.
    this.syncHulks(game);
    let loose = game.wheels;
    if (this.fleet && loose.length) {
      const tires = this.fleet[this.fleet.length - 1], pose = this.wheelPose;
      const n = Math.min(loose.length, tires.instanceMatrix.count - tires.count);
      for (let i = 0; i < n; i++) {
        const wheel = loose[i];
        if (wheel.dead) continue;
        pose.position.set(wheel.x, wheel.y, wheel.z);
        pose.quaternion.fromArray(wheel.q);
        pose.updateMatrix();
        tires.setMatrixAt(tires.count++, pose.matrix);
      }
      loose = loose.slice(n);
    }
    if (this.fleet) for (const mesh of this.fleet) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    // caixas de item
    game.items.boxes.forEach((b, i) => {
      const v = this.boxes[i];
      if (!v) return;
      v.g.visible = b.active && !(game.track.tourShot && b.h > 0); // caixas do meio do salto: na introducao, sem carro voando, pareciam soltas no ceu
      v.g.position.set(b.x, v.y + (v.isCase ? 0.72 : 1.2), b.z); // no chao, parado (nada de girar no ar)
      v.g.rotation.y = v.yaw;
    });
    // minas
    sync(this.mines, game.items.mines, () => {
      const g = buildMine();
      this.root.add(g);
      return g;
    }, (g, m) => {
      g.position.set(m.x, m.y + 0.55, m.z);
      g.getObjectByName('led').visible = Math.floor(time * 4) % 2 === 0;
    }, (g) => this.root.remove(g));
    // pocas de oleo: abrem depressa, deitadas no terreno, e secam encolhendo
    sync(this.oilViews, game.items.oils, () => {
      const m = new THREE.Mesh(this.oilGeo, this.oilMat);
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    }, (m, o) => {
      const gnd = track.groundAt(o.x, o.z, -1, this._og || (this._og = { y: 0, nx: 0, ny: 1, nz: 0 }));
      m.position.set(o.x, o.y + 0.07, o.z);
      m.quaternion.setFromUnitVectors(this._up || (this._up = new THREE.Vector3(0, 1, 0)), (this._n3 || (this._n3 = new THREE.Vector3())).set(gnd.nx, gnd.ny, gnd.nz).normalize());
      m.scale.setScalar(OIL.radius * 1.15 * Math.min(1, o.age * 5 + 0.2, (OIL.life - o.age) * 0.8 + 0.05));
    }, (m) => this.root.remove(m));
    // rastro do nitro: fogo no chao que tremula e apaga no fim
    sync(this.trails, game.items.trails, () => {
      const spr = new THREE.Sprite(this.flameMat);
      this.root.add(spr);
      return spr;
    }, (spr, t) => {
      const k = t.age / TRAIL.life;
      const fl = 1 + Math.sin(time * 30 + t.x) * 0.18 + Math.sin(time * 47 + t.z) * 0.12;
      spr.position.set(t.x, track.elevAt(track.nearest(t.x, t.z, -1, this._n || (this._n = track.newNear())).s) + 1.1, t.z);
      spr.scale.set(3.4 * fl, 3.4 * fl * (1.3 - 0.5 * k), 1);
      spr.visible = k < 0.97;
    }, (spr) => this.root.remove(spr));
    // pneus soltos (fisica da simulacao)
    sync(this.wheelViews, loose, () => {
      const g = buildWheel();
      g.scale.setScalar(CAR_SCALE);
      this.root.add(g);
      return g;
    }, (g, w) => {
      g.visible = !w.dead;
      g.position.set(w.x, w.y, w.z);
      g.quaternion.set(w.q[0], w.q[1], w.q[2], w.q[3]);
    }, (g) => this.root.remove(g));
    // morteiros de gelo: bola azul em arco (sem marca no chao: a area so aparece quando o gelo cai)
    sync(this.mortarViews, game.items.mortars, () => {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xbfeaff, emissive: 0x5fb8ff, emissiveIntensity: 1.2, roughness: 0.2, flatShading: true }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('120,200,255'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(5);
      g.add(ball, glow);
      this.root.add(g);
      return g;
    }, (g, m) => {
      g.position.set(m.x, m.y, m.z);
      g.rotation.y = m.age * 5;
    }, (g) => { this.root.remove(g); });
    // garras: cabo de aco do carretel no teto do dono ate a garra (aberta voando, fechada quando agarra)
    sync(this.clawViews, game.items.claws, () => {
      const g = new THREE.Group();
      const head = buildClawHead();
      head.scale.setScalar(CAR_SCALE * 1.5);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 6).translate(0, 0.5, 0), std(0xc8ced6, { roughness: 0.35, metalness: 0.5 }));
      cable.castShadow = true;
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('255,220,140'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      spark.scale.setScalar(3);
      g.add(head, cable, spark);
      g.userData = { head, cable, spark, open: 0.9 };
      this.root.add(g);
      return g;
    }, (g, k) => {
      const u = g.userData, ov = this.cars.get(k.owner);
      const tip = this._tip || (this._tip = new THREE.Vector3());
      const anchor = this._anc || (this._anc = new THREE.Vector3());
      tip.set(k.x, k.y, k.z);
      if (ov) { ov.truck.group.updateMatrixWorld(); anchor.set(-1.45, 3.55, 0); ov.truck.group.localToWorld(anchor); } else anchor.copy(tip);
      const dir = this._dir || (this._dir = new THREE.Vector3());
      dir.subVectors(tip, anchor);
      const len = Math.max(0.01, dir.length());
      dir.divideScalar(len);
      // a garra aponta para longe do carretel; o cabo vai do carretel ate o olhal da garra
      u.head.position.copy(tip);
      u.head.quaternion.setFromUnitVectors(this._x || (this._x = new THREE.Vector3(1, 0, 0)), dir);
      u.cable.position.copy(anchor);
      u.cable.quaternion.setFromUnitVectors(this._y || (this._y = new THREE.Vector3(0, 1, 0)), dir);
      u.cable.scale.set(1, Math.max(0.01, len - 0.55), 1);
      const want = k.phase === 'pull' ? 0 : k.phase === 'back' ? 0.35 : 1;
      u.open += (want - u.open) * Math.min(1, dt * 18);
      u.head.userData.setOpen(u.open);
      u.spark.position.copy(tip);
      u.spark.material.opacity = k.phase === 'pull' ? 0.5 + Math.random() * 0.4 : 0;
    }, (g) => this.root.remove(g));
    // 1.1.2: carga da garra (no cabo, no teto do dono, em voo ou caixa no chao). Pessoas e bichos sao os proprios bonecos.
    const now = this.cargoNow;
    now.length = 0;
    for (const k of game.items.claws) if (k.cargo) now.push({ ...k.cargo, x: k.x, y: k.y - 1.1, z: k.z, yaw: k.h, spin: 0 });
    for (const c of game.cars) if (c.cargo) now.push({ ...c.cargo, x: c.x, y: c.y + 2.7, z: c.z, yaw: c.h, spin: 0 });
    for (const p of game.items.throws || []) now.push({ ...p, yaw: Math.atan2(p.vz, p.vx), spin: p.loot ? 0 : p.age * 9 });
    const shown = now.filter((o) => o.kind !== 'critter');
    sync(this.cargoViews, shown, () => {
      const g = new THREE.Group();
      const crate = new THREE.Mesh(this.boxGeo, this.boxMat);
      crate.scale.setScalar(0.62);
      const prop = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0), std(0xffffff, { roughness: 0.6 }));
      crate.castShadow = prop.castShadow = true;
      g.add(crate, prop);
      g.userData = { crate, prop };
      this.root.add(g);
      return g;
    }, (g, o) => {
      const u = g.userData, isBox = o.kind === 'box';
      u.crate.visible = isBox; u.prop.visible = !isBox;
      if (!isBox) {
        const P = CARGO_LOOK[o.prop] || CARGO_LOOK.other;
        u.prop.scale.set(P[1], P[2], P[1]);
        u.prop.material.color.setHex(o.boom ? 0xc8241c : P[0]);
      }
      g.position.set(o.x, o.y + (o.loot ? 0.75 : 0), o.z);
      g.rotation.set(o.spin, -o.yaw, o.spin * 0.6);
    }, (g) => this.root.remove(g));
    // misseis
    sync(this.missiles, game.items.missiles, () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 3, 10).rotateZ(Math.PI / 2), std(0xf4f4f4, { roughness: 0.3 }));
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 10).rotateZ(-Math.PI / 2), std(0xd61f2c));
      nose.position.x = 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 1.7), std(0xd61f2c));
      fin.position.x = -1.2;
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.8, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb020 }));
      fire.position.x = -2.5;
      g.add(body, nose, fin, fire);
      g.children.forEach((c) => (c.castShadow = true));
      this.root.add(g);
      return g;
    }, (g, m) => {
      g.position.set(m.x, (m.near ? track.elevAt(m.near.s) : 0) + 1.8, m.z);
      g.rotation.y = -m.h;
    }, (g) => this.root.remove(g));
    // raios de laser viajantes (nucleo branco + halo magenta)
    sync(this.laserViews, game.items.lasers, () => {
      const g = new THREE.Group();
      const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false };
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 10, 6).rotateZ(Math.PI / 2).translate(-5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: 0.95, ...add }));
      const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.25, 11, 8).rotateZ(Math.PI / 2).translate(-5.2, 0, 0), new THREE.MeshBasicMaterial({ color: 0xff3df0, opacity: 0.55, ...add }));
      g.add(core, halo);
      this.root.add(g);
      return g;
    }, (g, l) => {
      g.position.set(l.x, l.y, l.z);
      g.rotation.y = -l.h;
    }, (g) => this.root.remove(g));
    // ondas magneticas: domo de energia + aneis + raios eletricos
    sync(this.shocks, game.items.shocks, () => {
      const grp = new THREE.Group();
      const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3da2ff, opacity: 0.3, ...add }));
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, opacity: 0.35, wireframe: true, ...add }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdff2ff, opacity: 0.95, ...add }));
      ring.position.y = 0.15;
      const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fb8ff, opacity: 0.45, ...add }));
      ring2.position.y = 0.12;
      const bolts = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe8f6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      bolts.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 6 * 3), 3));
      bolts.frustumCulled = false;
      grp.add(dome, shell, ring, ring2, bolts);
      grp.userData = { dome, shell, ring, ring2, bolts };
      this.root.add(grp);
      return grp;
    }, (grp, s) => {
      const u = grp.userData;
      const k = Math.min(1, s.r / WHOMP_R);
      const fade = Math.max(0, 1 - k * k);
      grp.position.set(s.x, 0.2, s.z);
      u.dome.scale.setScalar(Math.max(0.1, s.r));
      u.dome.scale.y = Math.max(0.1, s.r) * 0.55;
      u.shell.scale.copy(u.dome.scale);
      u.dome.material.opacity = 0.34 * fade;
      u.shell.material.opacity = 0.4 * fade;
      u.ring.scale.setScalar(Math.max(0.1, s.r));
      u.ring2.scale.setScalar(Math.max(0.1, s.r * 0.82));
      u.ring.material.opacity = 0.95 * fade + 0.05;
      u.ring2.material.opacity = 0.5 * fade;
      // raios: segmentos irregulares do centro para a borda, regenerados a cada frame
      const pos = u.bolts.geometry.attributes.position;
      let n = 0;
      for (let b = 0; b < 14; b++) {
        const a = Math.random() * Math.PI * 2;
        let px = 0, pz = 0, py = 0.6;
        const len = s.r * (0.55 + Math.random() * 0.45);
        for (let seg = 0; seg < 3; seg++) {
          const t2 = (seg + 1) / 3;
          const nx = Math.cos(a) * len * t2 + (Math.random() - 0.5) * 1.6;
          const nz = Math.sin(a) * len * t2 + (Math.random() - 0.5) * 1.6;
          const ny = 0.6 + Math.random() * 1.8;
          if (n < 14 * 6) { pos.setXYZ(n++, px, py, pz); pos.setXYZ(n++, nx, ny, nz); }
          px = nx; pz = nz; py = ny;
        }
      }
      for (; n < pos.count; n++) pos.setXYZ(n, 0, 0, 0);
      pos.needsUpdate = true;
      u.bolts.material.opacity = fade;
    }, (grp) => this.root.remove(grp));
  }
}

/** 1.1.2: forma simples de cada objeto que a garra carrega: [cor, raio, altura]. */
const CARGO_LOOK = { cone: [0xff6a1a, 0.45, 1], sign: [0xd3221f, 0.3, 2.4], hydrant: [0xd8392b, 0.5, 1.1], hay: [0xd6b264, 1.1, 1.7], barrel: [0x2f6fb0, 0.65, 1.3], fuelbarrel: [0xc8241c, 0.7, 1.7], umbrella: [0xf25c54, 0.4, 2.2], skull: [0xe8e0cc, 0.7, 1.2], trough: [0x6b4a2e, 0.7, 0.8], busstop: [0x9bd8ff, 1.1, 2.6], tent: [0xe6d6b0, 1.6, 2.2], hitchrail: [0x6b4a2e, 0.6, 1.2], other: [0x8d8f94, 0.7, 1.4] };

function sync(views, data, create, update, remove) {
  while (views.length < data.length) views.push(create());
  while (views.length > data.length) remove(views.pop());
  for (let i = 0; i < data.length; i++) update(views[i], data[i]);
}
