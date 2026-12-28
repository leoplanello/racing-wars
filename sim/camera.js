// Camera de perseguicao: fica SEMPRE atras do pelotao, olhando ao longo da pista, mais horizontal (como na v0.3),
// e acompanha as curvas pelo rumo da pista a frente do lider. Toda a matematica (enquadramento, zoom e corte de
// carros) e pura, sem Three, para ser testada.
//
// Regras (1.5.0: a camera e do LIDER):
//  - ela anda pela rota oficial junto com o lider; a base da tela fica ate `spreadMax` atras dele, onde estiver o grupo da frente;
//  - nunca anda para tras: quem ficou longe sai pela base e e eliminado;
//  - a camera gira em volta dele para onde a pista VAI (ponto a frente do lider): vira para a curva antes de ela chegar;
//  - o pelotao inteiro cabe dos lados (centro entre o carro mais a esquerda e o mais a direita);
//  - pelotao espalhado (alguem disparou com nitro) = sobe, afasta e olha mais de cima; junto = desce e chega perto;
//  - vegetacao alta, arvore ou casa na frente de um carro = sobe e olha mais de cima;
//  - acao a frente (destrutivel) entra no quadro; sem acao, um ponto bonito do cenario; nunca as custas de um carro;
//  - quem fica a mais de `spreadMax` do lider sai do enquadramento, escapa pela base e e cortado. Nunca pela frente.

import { tallCover } from './farm.js';

const RAD = Math.PI / 180;

export const CAMERA = {
  pitch: 26 * RAD, // inclinacao para baixo com o pelotao junto (o horizonte fica no topo da tela)
  pitchMax: 34 * RAD, // inclinacao com o pelotao todo espalhado (mais de cima)
  fov: 54, // graus, vertical (base)
  fovBoost: 6, // graus a mais com o pelotao rapido
  fovSpeed0: 34, fovSpeed1: 50, // u/s: velocidade media do pelotao em que o fovBoost comeca e chega ao maximo
  hMin: 14, // altura minima
  hMax: 44, // LIMITE do zoom-out
  spread0: 14, spreadH: 0.24, // pelotao mais comprido que spread0 (u): sobe spreadH por unidade a mais
  spreadMax: 70, // u atras do lider que a camera ainda enquadra: alem disso o carro sai pela base (e sera eliminado)
  yawOff: 0, // 1.2.1: direcao da camera em relacao a pista (rad; + gira para a esquerda do rumo); ajustavel no F3 pela freecam
  sideMax: 60, // idem para quem se perdeu muito para o lado da pista
  leaderNy: -0.54, // altura na tela (-1 base .. +1 topo) do ultimo carro do grupo da frente
  topNy: 0.76, // o carro da frente nunca passa disso (o zoom afasta)
  cutNy: -1.05, // abaixo disso o carro e destruido (ficou para tras)
  cutNx: 2.0, // lateral: so se for muito longe (explorar o cenario e permitido)
  yawLook: 62, // a camera aponta para a pista esta distancia a frente do lider (u): antecipa a curva
  yawTurn: 38 * RAD, // giro maximo em relacao ao rumo da pista sob o ultimo carro
  raceSideNx: 0.8, // limite lateral de todos os carros do enquadramento (|nx|; 1 = borda da tela)
  packWindow: 70, // corrida: carros a mais disso (progresso) dos obrigatorios nao puxam a camera
  carY: 0.6,
  shakeMax: 0.8, // teto do tremor (unidades de mundo)
  // suavizacao (1/s; menor = mais calma). A ancora segue o lider devagar na LATERAL para nao acompanhar o balanco do carro.
  kAlong: 6, // ancora ao longo da pista
  kLat: 2.6, // ancora lateral
  kYaw: 2.4, // rumo da camera
  gapOpen: 0.35, gapClose: 14, // a base abre atras do lider a esta fracao da velocidade dele (nunca recua) e fecha a gapClose u/s
  leadTake: 4, leadHold: 0.35, // outro carro vira o lider da camera ao abrir leadTake u ou depois de leadHold s na frente
  catchUp: 130, // u/s: rapidez maxima da base para alcancar um lider novo muito a frente
  kHUp: 2.5, // zoom out
  kHDown: 0.9, // zoom in (volta para perto mais depressa depois do pelotao espalhado)
  yawDead: 0.015, // rad: diferencas menores que isso nao mexem a camera
  hDead: 0.5, // unidades: o alvo de altura so muda se passar disso
  lead: 1, // compensacao do atraso da ancora (0 = desliga)
  // 1.1.4 (frente da camera da TV): tudo suave, o lider sempre no quadro
  rejoin: 0.8, // quem saiu do enquadramento so volta com folga (fracao de spreadMax): nada de entra-e-sai
  guardNy: 0.9, guardNx: 0.88, guardSpeed: 30, // guarda final no quadro real: o lider alem disso puxa a ancora (ate guardSpeed u/s) e gira a camera
  yawRate: 1.5, // rad/s: giro maximo da camera (curva fechada sem chicote)
  tiltLook: 30, tiltGain: 0.6, tiltMax: 4 * RAD, // declive da pista a frente inclina a camera (subida = olha para cima)
  kGroundUp: 3, kGroundDown: 1.6, // 1/s: a camera sobe com o chao mais rapido do que desce (rampa e queda sem mergulho)
  airDrop: 6, // carro no ar: o chao da camera fica no maximo isto abaixo dele (salto sobre o canion nao derruba a camera)
  clearMin: 4, // render: folga minima sobre o chao, o relevo e os objetos sob a camera
  liftMax: 30, // render: subida maxima por cima de relevo/objetos
  glideK: 2.4, glideMax: 260, // render: largada/reagrupamento deslizam da pose antiga (1/s; acima de glideMax u e corte seco)
  // vegetacao alta (milharal, girassol, trigo: tallCover em sim/farm.js) esconde os carros: a camera sobe ate tallH e inclina
  // ate tallPitch a mais, na proporcao dos carros escondidos; entra e sai aos poucos (kZone 1/s)
  tallH: 24, tallPitch: 9 * RAD, kZone: 1.2,
  occH: 9, occPitch: 9 * RAD, // arvore/casa entre a camera e um carro: sobe e inclina ate isto a mais
  // destrutivel a frente do lider (estrutura de acao grande, arvore/objeto de acao pequena, barril): a camera gira e sobe um
  // pouco para ele entrar no quadro, sem tirar o lider nem o pelotao (poiYaw rad e poiH u no maximo; kPoi 1/s)
  poiYaw: 0.3, poiH: 10, poiNx: 0.8, kPoi: 1.5,
  viewYaw: 0.16, // idem para um ponto bonito do cenario (sim/viewpoints.js), sem subir
  kickFov: 2.5, // render: graus de campo de visao a mais por unidade de tremor (explosao "empurra" a camera)
};

// derivados lidos ao vivo (o painel de debug pode mexer em CAMERA)
const tanHalf = (fov = CAMERA.fov) => Math.tan((fov * RAD) / 2);
/** distancia horizontal atras da ancora por unidade de altura */
const backPerH = (pitch = CAMERA.pitch, fov = CAMERA.fov, ny = CAMERA.leaderNy) => 1 / Math.tan(Math.max(0.12, pitch - Math.atan(ny * tanHalf(fov))));
/** Inclinacao para a altura H: baixa com o zoom minimo, sobe ate pitchMax com o maximo. */
export function pitchFor(H) {
  const f = Math.max(0, Math.min(1, (H - CAMERA.hMin) / Math.max(1e-6, CAMERA.hMax - CAMERA.hMin)));
  const e = f * f * (3 - 2 * f);
  return CAMERA.pitch + (Math.max(CAMERA.pitch, CAMERA.pitchMax ?? CAMERA.pitch) - CAMERA.pitch) * e;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Vegetacao alta sob os carros do enquadramento (media de tallCover): {h: altura minima, p: inclinacao extra}. */
export function tallViewFor(track, cars, out = { h: 0, p: 0 }) {
  let k = 0;
  for (const c of cars) k += tallCover(track, c.x, c.z);
  k = cars.length ? k / cars.length : 0;
  out.h = CAMERA.tallH * k; out.p = CAMERA.tallPitch * k;
  return out;
}
/** Mola criticamente amortecida (sem passar do alvo): devolve [posicao, velocidade] depois de dt. w = rapidez (1/s). */
function spring(x, v, target, w, dt) {
  const e = Math.exp(-w * dt), d = x - target, c = v + w * d;
  return [target + (d + c * dt) * e, (v - w * c * dt) * e];
}

// Colisao da camera (pura, so le a pista). `camBlocked`: o ponto (x,z,y) esta dentro de algo solido (teto, piso 3D, objeto do cenario)
// ou, com `near`, encostado numa parede / muro de borda?
const _cw = { nx: 0, nz: 0 }, _cn = { v: null }, _cq = [];
export function camBlocked(track, x, z, y, near = true, m = 1.0, yRef = y) {
  if (!track) return false;
  if (track.map && track.map.solidAt(x, z, y, m, yRef)) return true; // teto: a camera nunca fica acima dele
  if (!near) return false;
  const sc = track.scenery;
  if (sc && sc.query) {
    for (const c of sc.query(x, z, m + 6, _cq)) {
      if (Math.hypot(c.x - x, c.z - z) < c.r + m && y < (c.top ?? 99) + m) return true;
    }
  }
  if (track.map) return track.map.nearestWall(x, z, y, 0.7, _cw) < 0.7;
  if (track.nearest && track.hardWall) { // pistas de curva: muro nas bordas (baixo, a camera passa por cima)
    const n = _cn.v || (_cn.v = track.newNear());
    track.nearest(x, z, -1, n);
    const g = track.elevAt ? track.elevAt(n.s) : 0;
    if (y < g + 4 && track.hardWall(n.idx, n.d) && Math.abs(n.d) > track.edgeAt(n.idx) - m) return true;
  }
  return false;
}

/**
 * Maior fracao (minF..1) do caminho (x0,y0,z0) -> (x1,y1,z1) em que a camera fica livre. Parede cruzada no caminho, objeto,
 * teto e piso 3D bloqueiam. Perto do alvo (primeiros pontos) so conta teto/piso 3D: o carro encostado numa parede nao cola a camera nele.
 */
export function camFrac(track, x0, y0, z0, x1, y1, z1, minF = 0.05, N = 12) {
  if (!track) return 1;
  let px = x0, pz = z0;
  for (let i = 1; i <= N; i++) {
    const f = i / N, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = y0 + (y1 - y0) * f;
    const crossed = i > 2 && track.map && track.map.segmentWalled(px, pz, x, z);
    if (crossed || camBlocked(track, x, z, y, i > 2, 1.0, y0)) return Math.max(minF, (i - 1) / N - 0.04);
    px = x; pz = z;
  }
  return 1;
}

export function projectWith(cx, cy, cz, yaw, aspect, px, py, pz, out, pitch = CAMERA.pitch, fov = CAMERA.fov) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  // base: frente f, direita r (horizontal), cima u = r x f
  const fx = cyw * cp, fy = -sp, fz = syw * cp;
  const rx = -syw, rz = cyw;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const dx = px - cx, dy = py - cy, dz = pz - cz;
  const d = dx * fx + dy * fy + dz * fz;
  out.d = d;
  if (d <= 1e-6) { out.nx = 0; out.ny = -9; return out; }
  const T = tanHalf(fov);
  out.nx = (dx * rx + dz * rz) / d / (T * aspect);
  out.ny = (dx * ux + dy * uy + dz * uz) / d / T;
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Camera de kart (estilo SRB2Kart), um por jogador na tela dividida. Segue o RUMO do kart, atras e acima dele,
// olhando um pouco a frente. Valores do SRB2Kart v1.6 (p_user.c: P_MoveChaseCamera) em unidades do jogo
// original (kart de raio 16); `scale` converte para o nosso mundo (carro de ~3,3 u). Os filtros do original
// sao por tic (35 Hz): k = -ln(1 - alfa) * 35 por segundo (yaw 0,4; z 0,2; pitch 0,125; pan 0,1).
// So afeta o que se ve: as regras (corte de carros) continuam na ChaseCamera compartilhada.
export const KART_CAM = {
  scale: 0.1,
  dist: 160, // atras do kart
  height: 82, // acima do chao do kart (32 + 50)
  lookAhead: 64, // o ponto de mira fica a frente do kart
  lookZ: 48, // e a esta altura
  fovH: 90, // FOV horizontal em graus
  fov2P: 1.7, // 2 jogadores (celula larga e baixa): alarga o FOV horizontal (tan x 1,7)
  fovMin: 38, fovMax: 85, // limites do FOV vertical
  kYaw: 17.9, kZ: 7.8, kPitch: 4.7, kPan: 3.7,
  panMax: 0.2, // fracao da distancia
  panSlip: 8, // u/s de derrapagem lateral que da o pan maximo
  boostPull: 11 / 16, // com nitro a camera se aproxima ate esta fracao da distancia
  boostIn: 4.4, boostOut: 1, // 1/s (o original: +1/8 por tic para entrar, -1/35 por tic para sair)
  overspeed: 0.029, // fracao da distancia somada por u/s acima da velocidade de cruzeiro (nitro = +52%)
  floor: 1.4, // com opts.ground: altura minima da camera acima do relevo
};

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

/** FOV vertical (graus) de uma celula de proporcao `aspect` com `n` celulas na tela. */
export function kartFovV(aspect, n = 1) {
  const t = (Math.tan((KART_CAM.fovH * RAD) / 2) * (n === 2 ? KART_CAM.fov2P : 1)) / Math.max(0.2, aspect);
  return clampN((2 * Math.atan(t)) / RAD, KART_CAM.fovMin, KART_CAM.fovMax);
}

export class KartCamera {
  constructor() {
    this.x = 0; this.y = 0; this.z = 0;
    this.yaw = 0; // rumo da camera (rad; frente = (cos, sin) em x,z)
    this.pitch = 0.15; // para baixo (rad)
    this.pan = 0; this.boostCam = 0;
    this.vy = 0; // altura de render (y encolhida junto com a distancia)
    this.dFrac = 1; // fracao da distancia ate a camera (encolhe quando ha parede/objeto entre ela e o kart)
    this.ready = false;
  }

  /** Vetor da frente da camera (Three: x, y para cima, z). */
  forward(out = { x: 0, y: 0, z: 0 }) {
    const cp = Math.cos(this.pitch);
    out.x = Math.cos(this.yaw) * cp; out.y = -Math.sin(this.pitch); out.z = Math.sin(this.yaw) * cp;
    return out;
  }

  _place(car, dist) {
    const K = KART_CAM, s = K.scale, fx = Math.cos(this.yaw), fz = Math.sin(this.yaw), rx = -fz, rz = fx;
    this.x = car.x - fx * dist + rx * this.pan;
    this.z = car.z - fz * dist + rz * this.pan;
    return { lx: car.x + fx * K.lookAhead * s + rx * this.pan, lz: car.z + fz * K.lookAhead * s + rz * this.pan, ly: (car.y || 0) + K.lookZ * s };
  }

  /** Maior fracao (0.12..1) da distancia que mantem a camera e o caminho ate o kart livres de paredes, objetos e tetos. */
  _clearFrac(car, dist, track) {
    const fx = Math.cos(this.yaw), fz = Math.sin(this.yaw), rx = -fz, rz = fx, y0 = (car.y || 0) + 1.2;
    return camFrac(track, car.x, y0, car.z, car.x - fx * dist + rx * this.pan, this.y, car.z - fz * dist + rz * this.pan);
  }

  /** Teletransporta para tras do carro (inicio, troca de alvo). */
  snap(car) {
    const K = KART_CAM, s = K.scale;
    this.yaw = car.h; this.pan = 0; this.boostCam = 0; this.dFrac = 1;
    this.y = this.vy = (car.y || 0) + K.height * s;
    const l = this._place(car, K.dist * s);
    this.pitch = Math.atan2(this.y - l.ly, Math.hypot(l.lx - this.x, l.lz - this.z));
    this.ready = true;
  }

  /**
   * Avanca dt segundos seguindo o carro. opts: top (velocidade de cruzeiro, u/s), lookBack (olhar para tras:
   * giro instantaneo de 180 graus), track (paredes e tetos), ground(x, z) (altura do relevo: a camera fica acima).
   */
  update(dt, car, opts = {}) {
    if (!this.ready) this.snap(car);
    const K = KART_CAM, s = K.scale, top = opts.top ?? 42;
    const k = (r) => 1 - Math.exp(-r * dt);
    const target = car.h + (opts.lookBack ? Math.PI : 0);
    if (opts.lookBack) this.yaw = target;
    else this.yaw += wrap(target - this.yaw) * k(K.kYaw);

    const speed = car.speed ?? Math.hypot(car.vx || 0, car.vz || 0);
    const bt = car.boost > 0 ? 1 : 0;
    this.boostCam += (bt - this.boostCam) * k(bt > this.boostCam ? K.boostIn : K.boostOut);
    let dist = K.dist * s * (1 + K.overspeed * Math.max(0, speed - top));
    dist -= K.boostPull * dist * this.boostCam;

    // pan lateral para dentro da curva, a partir da derrapagem (velocidade lateral do carro)
    const lat = -(car.vx || 0) * Math.sin(car.h) + (car.vz || 0) * Math.cos(car.h);
    const panT = -clampN(lat / K.panSlip, -1, 1) * K.panMax * dist;
    this.pan += (panT - this.pan) * k(K.kPan);

    const zT = (car.y || 0) + K.height * s;
    this.y += (zT - this.y) * k(K.kZ);
    // parede/objeto entre o kart e a camera: aproxima na hora, volta devagar
    const fr = opts.track ? this._clearFrac(car, dist, opts.track) : 1;
    this.dFrac = fr < this.dFrac ? fr : this.dFrac + (fr - this.dFrac) * k(3);
    const l = this._place(car, dist * this.dFrac);
    this.vy = (car.y || 0) + 1.2 + (this.y - (car.y || 0) - 1.2) * this.dFrac; // altura de render: acompanha o encurtamento
    if (opts.ground) { const gy = opts.ground(this.x, this.z) + K.floor; if (this.vy < gy) this.vy = gy; } // 1.2: nunca dentro do morro (fora da pista)
    const aim = Math.atan2(this.vy - l.ly, Math.hypot(l.lx - this.x, l.lz - this.z));
    this.pitch += (aim - this.pitch) * k(K.kPitch);
  }
}

/** Ha arvore (com a copa) ou construcao alta neste ponto do ar? */
export function blocksView(sc, x, y, z, q = []) {
  for (const c of sc.query(x, z, 6, q)) {
    const d = Math.hypot(c.x - x, c.z - z);
    if (c.kind === 'tree') { const s = c.r / 1.15, g = c.ref?.y || 0; if (d < 3.6 * s && y > g + 2.5 * s && y < g + 11 * s) return true; }
    else if (c.top > y && c.top < 90 && c.r > 1.5 && d < c.r) return true;
  }
  return false;
}

export class ChaseCamera {
  constructor(aspect = 16 / 9) {
    this.aspect = aspect;
    this.ax = 0; this.az = 0; this.ay = 0; this.yaw = 0; this.H = CAMERA.hMin + 4;
    this.tax = 0; this.taz = 0; this.tay = 0; this.tyaw = 0; this.tH = this.H; this.tHs = this.H;
    this.lvx = 0; this.lvz = 0; this.svx = 0; this.svz = 0; // velocidade do lider (filtrada) para compensar o atraso
    this.fast = 1; // multiplicador da suavizacao (last stand)
    this.shake = 0;
    this.t = 0;
    this.x = 0; this.y = 0; this.z = 0;
    this.track = null; // opcional: a camera de render desvia de paredes, objetos e tetos (`view`)
    this.vx = 0; this.vy = 0; this.vz = 0; this.vFrac = 1;
    this.vH = 0; this.vAy = 0; // velocidades das molas da altura e do chao
    this.tilt = 0; this.tTilt = 0; // inclinacao extra pelo declive da pista a frente (subida = olha mais para cima)
    this.pitch = this.pitchAt(this.H); this.fov = CAMERA.fov; this.tFov = CAMERA.fov;
    this.ryaw = 0; this.rpitch = this.pitch; this.rfov = this.fov; // pose de RENDER (com a subida sobre o relevo e o deslize da largada)
    this.lift = 0; // render: quanto a camera sobe para passar por cima do relevo/objetos
    this.glide = null; // render: diferenca da pose antiga depois de um snap (some aos poucos)
    this.leadCar = null; // lider da ultima chamada de computeTarget (guarda final do enquadramento)
    this.zh = 0; this.zp = 0; this.tZh = 0; this.tZp = 0; // vegetacao alta sob o pelotao (altura minima e inclinacao extra), suavizada
    this.poi = null; this.pw = 0; this.pYaw = 0; this.pH = 0; // destrutivel a frente: peso suave, giro e subida aplicados
    this.any = CAMERA.leaderNy; this.tAny = CAMERA.leaderNy; // altura da ancora na tela (o zoom do sobrevivente usa o meio)
    this.bp = undefined; this.gap = 0; this.bv = 0; // progresso da base, distancia dela ao lider e velocidade
    this._lead = null; this._chal = null; this._chalT = 0; this._lost = 0; // lider da camera e o desafiante a frente dele
    this.occ = 0; this._occN = 0; // fracao dos carros tapados por arvore ou casa
    this.poiSoft = false;
    this.detours = []; // desvios em uso (track.branches), postos pela partida
    this._drop = new Set(); // carros que sairam do enquadramento por nao caber no zoom maximo (histerese para nao voltar e sair)
    this.ready = false;
    this.place();
  }

  /** Inclinacao para a altura H, com o declive da pista. */
  pitchAt(H) { return pitchFor(H) + (this.tilt || 0) + (this.zp || 0); }

  /** Posicao da camera a partir de ancora (ax,az), yaw, altura H acima do chao `ay`. */
  posFor(ax, az, yaw, H, out = {}, ay = 0, fov = this.fov ?? CAMERA.fov) {
    const back = H * backPerH(this.pitchAt(H), fov, this.any);
    out.x = ax - Math.cos(yaw) * back;
    out.z = az - Math.sin(yaw) * back;
    out.y = ay + H;
    return out;
  }
  place() {
    this.posFor(this.ax, this.az, this.yaw, this.H, this, this.ay);
  }

  /** Chao sob (x,z) para a camera de render: relevo e estrada, ignorando tabuleiros ACIMA dela (viaduto que cruza por cima). */
  floorAt(x, z, y) {
    const t = this.track, g = this._fg || (this._fg = { y: 0, nx: 0, ny: 1, nz: 0 });
    if (!t || !t.groundAt) return -1e9;
    let gy = t.groundAt(x, z, -1, g).y;
    if (gy > y - 0.5 && !(t.terrain && t.terrain.contains(x, z) && Math.abs(gy - t.terrain.heightAt(x, z)) < 0.01)) gy = t.terrain && t.terrain.contains(x, z) ? t.terrain.heightAt(x, z) : -1e9;
    return gy;
  }

  /**
   * Pose de RENDER da camera (vx,vy,vz, ryaw, rpitch, rfov): so visual, as regras (enquadramento, corte) usam x,y,z, yaw, pitch, fov.
   * Mapas com teto (SRB2Kart): puxa a camera pela linha ate o ponto de mira enquanto houver parede/teto no caminho.
   * Pistas do jogo: SOBE a camera (sem mudar o enquadramento) quando o relevo, um objeto ou a encosta entre ela e o pelotao ficaria na frente.
   */
  view(dt = 0) {
    const t = this.track;
    const k = (r) => (dt > 0 ? 1 - Math.exp(-r * dt) : 1);
    let x = this.x, y = this.y, z = this.z, pitch = this.pitch;
    if (t && t.map) {
      const y0 = this.ay + 1.2;
      const fr = camFrac(t, this.ax, y0, this.az, this.x, this.y, this.z, 0.05);
      this.vFrac = fr < this.vFrac || dt <= 0 ? fr : this.vFrac + (fr - this.vFrac) * k(3);
      const f = this.vFrac;
      x = this.ax + (this.x - this.ax) * f; z = this.az + (this.z - this.az) * f; y = y0 + (this.y - y0) * f;
    } else if (t) {
      let need = this.floorAt(x, z, y) + CAMERA.clearMin - y;
      const sc = t.scenery, q = this._cq || (this._cq = []);
      if (sc && sc.query) for (const c of sc.query(x, z, 12, q)) if (Math.hypot(c.x - x, c.z - z) < c.r + 2) need = Math.max(need, (c.top ?? 6) + 2 - y);
      // encosta entre a camera e a ancora (so relevo: a estrada nao tapa)
      if (t.terrain) {
        const y0 = this.ay + 1.2;
        for (let i = 1; i <= 6; i++) {
          const f = i / 7, px = this.ax + (x - this.ax) * f, pz = this.az + (z - this.az) * f;
          if (!t.terrain.contains(px, pz)) continue;
          const h = t.terrain.heightAt(px, pz) + 1, ly = y0 + (y - y0) * f;
          if (h > ly) need = Math.max(need, (h - ly) / f);
        }
      }
      need = Math.max(0, Math.min(CAMERA.liftMax, need));
      this.lift += (need - this.lift) * k(need > this.lift ? 6 : 1.2);
      if (this.lift > 0.01) {
        // sobe e inclina o mesmo tanto para a ancora continuar no mesmo lugar da tela
        const back = Math.hypot(this.x - this.ax, this.z - this.az) || 1, h0 = this.y - this.ay;
        y += this.lift;
        pitch += Math.atan2(h0 + this.lift, back) - Math.atan2(h0, back);
      }
      this.vFrac = 1;
    }
    let yaw = this.yaw, fov = this.fov;
    // Só a lente de render muda. Preserve o envelope vertical original, inclusive o último carro.
    if (t?.def?.landmarks && this.leadCar) {
      const s = this.leadCar.progress;
      let open = 0;
      for (const a of t.def.landmarks) {
        const at = a.at * t.length, ahead = t.wrapS(at - s);
        if (ahead > 220 || ahead < 12) continue;
        const p = t.pointAt(at);
        const dx = p.x + p.nx * a.d - x, dz = p.z + p.nz * a.d - z;
        const dist = dx * Math.cos(yaw) + dz * Math.sin(yaw);
        if (dist < 10) continue;
        const angle = Math.atan2(t.elevAt(at) + a.height - y, dist);
        const fade = Math.min(1, (220 - ahead) / 65, (ahead - 12) / 48);
        open = Math.max(open, fade * Math.min(32 * RAD, pitch + angle - fov * RAD / 2 + .09));
      }
      this.scenic = (this.scenic || 0) + (open - (this.scenic || 0)) * k(5);
      pitch -= this.scenic / 2;
      fov += this.scenic / RAD;
    }
    const gl = this.glide;
    if (gl) {
      const e = Math.exp(-CAMERA.glideK * (dt > 0 ? dt : 0));
      for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'fov']) gl[key] *= e;
      x += gl.x; y += gl.y; z += gl.z; yaw += gl.yaw; pitch += gl.pitch; fov += gl.fov;
      if (Math.abs(gl.x) + Math.abs(gl.y) + Math.abs(gl.z) < 0.02 && Math.abs(gl.yaw) < 1e-3) this.glide = null;
    }
    this.vx = x; this.vy = y; this.vz = z; this.ryaw = yaw; this.rpitch = pitch; this.rfov = fov;
  }

  /** Projeta um ponto do mundo. nx,ny em [-1,1] quando visivel; d = profundidade (<=0: atras da camera). */
  project(px, py, pz, out = { nx: 0, ny: 0, d: 0 }) {
    return projectWith(this.x, this.y, this.z, this.yaw, this.aspect, px, py, pz, out, this.pitch, this.fov);
  }

  /** Projeta com a pose de render (o que a TV mostra). */
  projectView(px, py, pz, out = { nx: 0, ny: 0, d: 0 }) {
    return projectWith(this.vx, this.vy, this.vz, this.ryaw ?? this.yaw, this.aspect, px, py, pz, out, this.rpitch ?? this.pitch, this.rfov ?? this.fov);
  }

  /** Tremor suave (ruido continuo, sem sorteio por frame) a somar na posicao da camera. */
  shakeOffset(out = { x: 0, y: 0, z: 0 }) {
    const s = Math.min(this.shake, CAMERA.shakeMax), t = this.t;
    out.x = Math.sin(t * 41) * Math.sin(t * 17.3) * s * 0.45;
    out.y = Math.sin(t * 37.7 + 1) * Math.sin(t * 13.1) * s * 0.3;
    out.z = Math.sin(t * 29.3 + 2) * Math.sin(t * 19.7) * s * 0.45;
    return out;
  }

  /** Altura do chao sob o carro (tabuleiro da pista; 0 fora dele). */
  groundOf(c, track) {
    if (c.near && c.near.d !== undefined) return track.groundFromNear(c.near, this._g || (this._g = { y: 0, nx: 0, ny: 1, nz: 0 }), c.x, c.z).y;
    return track.elevAt(c.near ? c.near.s : track.wrapS(c.progress));
  }

  /** Chao que a camera usa para o carro: no ar, nunca mais que `airDrop` abaixo dele (salto sobre o canion nao derruba a camera). */
  camGround(c, track) {
    const g = this.groundOf(c, track);
    return c.air ? Math.max(g, (c.y || 0) - CAMERA.airDrop) : g;
  }

  /** Ponto da ROTA no progresso `pr`: a pista, ou o desvio enquanto a estrutura daquele trecho estiver no chao (`detours`). */
  route(track, pr) {
    if (this.detours.length) {
      const s = track.wrapS(pr);
      for (const b of this.detours) if (s > b.sFrom && s < b.sTo) return track.branchPoint(b, (s - b.sFrom) / (b.sTo - b.sFrom));
    }
    return track.pointAt(pr);
  }

  /** Chao da rota no progresso `pr`: o do desvio em uso ou o da pista. */
  routeY(track, pr) {
    if (this.detours.length) {
      const s = track.wrapS(pr);
      for (const b of this.detours) if (s > b.sFrom && s < b.sTo) {
        const f = (s - b.sFrom) / (b.sTo - b.sFrom);
        if (b.y) return b.y[Math.round(f * (b.y.length - 1))];
        const q = track.branchPoint(b, f, this._rq || (this._rq = {}));
        return track.terrain ? track.terrain.heightAt(q.x, q.z) : track.elevAt(pr);
      }
    }
    return track.elevAt(pr);
  }

  /**
   * Define o alvo a partir dos carros vivos. `track` fornece o rumo e o chao da pista. `must` (opcional): carros que a camera nunca
   * larga. `dt`: passo desde a ultima chamada (a simulacao chama a cada passo fixo).
   */
  computeTarget(cars, track, must = null, dt = 1 / 120) {
    if (!cars.length) return;
    if (!(this.aspect > 0.3 && this.aspect < 10)) this.aspect = 16 / 9;
    const C = CAMERA, o = this._ot || (this._ot = { nx: 0, ny: 0, d: 0 }), tmp = this._tp || (this._tp = {});
    this.tAny = C.leaderNy;
    const P = (c) => c.routeP ?? c.progress; // progresso na rota oficial (sim/game.js), tambem dentro de um desvio
    // lider da camera: so troca quando outro abre vantagem ou se mantem na frente (disputa lado a lado nao balanca a imagem)
    let top = cars[0];
    for (const c of cars) if (P(c) > P(top)) top = c;
    let lead = this._lead && cars.includes(this._lead) ? this._lead : top;
    if (top !== lead) {
      this._chalT = this._chal === top ? this._chalT + dt : 0; this._chal = top;
      if (P(top) - P(lead) > C.leadTake || this._chalT > C.leadHold) lead = top;
    } else this._chal = null;
    this._lead = this.leadCar = lead;
    const lpNow = P(lead);
    // quem entra no enquadramento: o grupo ate spreadMax atras do lider. Quem ficou mais atras escapa pela base e so volta com folga
    for (const c of this._drop) if (!cars.includes(c)) this._drop.delete(c);
    const set = [];
    for (const c of cars) {
      const k = this._drop.has(c) ? C.rejoin : 1;
      const lost = Math.abs(c.near?.d || 0) > C.sideMax * k && !(track.branches?.length && track.branchAt(c.x, c.z, 6)); // no desvio nao esta perdido
      if (c !== lead && !(must && must.includes(c)) && (lpNow - P(c) > C.spreadMax * k || lost)) this._drop.add(c);
      else { this._drop.delete(c); set.push(c); }
    }
    this.frameSet = new Set(set);
    let sp = 0, rear = lead;
    for (const c of set) { sp += c.speed ?? Math.hypot(c.vx || 0, c.vz || 0); if (P(c) < P(rear)) rear = c; }
    sp /= set.length;
    this.rearCar = rear;
    this.tFov = C.fov + (C.fovBoost || 0) * Math.max(0, Math.min(1, (sp - C.fovSpeed0) / Math.max(1, C.fovSpeed1 - C.fovSpeed0)));

    // base = ponto da rota atras do lider, na altura do ultimo do grupo da frente. Abre devagar, fecha aos poucos e nunca recua
    const want = Math.max(0, lpNow - P(rear)), ls = Math.max(0, lead.speed ?? Math.hypot(lead.vx || 0, lead.vz || 0));
    if (this.bp === undefined) { this.bp = lpNow - want; this.gap = want; }
    this.gap += Math.max(-C.gapClose * dt, Math.min(Math.max(1, ls * C.gapOpen) * dt, want - this.gap));
    const p0 = this.bp, goal = lpNow - this.gap;
    this.project(lead.x, (lead.y || 0) + C.carY, lead.z, o);
    this._lost = this.ready && (o.d <= 0.1 || o.ny < -0.92) && goal < this.bp ? this._lost + dt : 0;
    if (goal > this.bp) this.bp = Math.min(goal, this.bp + C.catchUp * dt);
    else if (this._lost > 0.8) this.bp = Math.max(goal, this.bp - 45 * dt); // o unico que resta ficou atras (todos a frente cairam): vai ate ele
    if (this.bp > lpNow) this.gap = 0;
    this.bv += ((this.bp - p0) / Math.max(1e-6, dt) - this.bv) * Math.min(1, dt * 8);
    const setBase = () => {
      const q = this.route(track, this.bp);
      this._bx = q.x; this._bz = q.z; this._by = this.routeY(track, this.bp);
      const ly = this.camGround(lead, track);
      if (this._by > ly + 8) this._by = ly + 8; else if (lead.air && this._by < ly - 8) this._by = ly - 8; // o lider despencou (salto do Cristo): a camera desce com ele
      this.lvx = q.tx * this.bv; this.lvz = q.tz * this.bv;
    };
    setBase();
    // progresso do lider sem salto (troca de lider, saida do atalho)
    this.lp = this.lp === undefined ? lpNow : this.lp + Math.max(-C.catchUp * dt, Math.min(C.catchUp * dt, lpNow - this.lp));
    const solve = () => {
      const bx = this._bx, bz = this._bz, y = this._by, bp = this.bp, lp = this.lp;
      // rumo: da base para a pista a frente do lider (media de tres pontos), preso a yawTurn do rumo da pista sob a base
      const look = C.yawLook * Math.max(0.7, Math.min(1.25, sp / 42));
      let px = 0, pz = 0;
      for (const [f, k] of [[0.55, 1], [0.85, 2], [1.15, 1]]) { const p = this.route(track, Math.max(lp, bp) + look * f); px += p.x * k / 4; pz += p.z * k / 4; }
      const b0 = this.route(track, bp), b1 = this.route(track, bp + 14), base = Math.atan2(b0.tz + b1.tz, b0.tx + b1.tx);
      let yaw = base + Math.max(-C.yawTurn, Math.min(C.yawTurn, wrap(Math.atan2(pz - bz, px - bx) - base)));
      // carro muito para o lado (curva em U com o pelotao espalhado): vira mais, ate ele caber
      for (const c of set) {
        const a = wrap(Math.atan2(c.z - bz, c.x - bx) - yaw), d = Math.hypot(c.x - bx, c.z - bz);
        if (d > 18 && Math.abs(a) > 0.6 && Math.abs(a) < 1.5) yaw += Math.sign(a) * (Math.abs(a) - 0.6) * Math.min(1, (d - 18) / 20) * 0.6;
      }
      this.tyaw = yaw + C.yawOff;
      this.tay = y;
      // comprimento do pelotao visto da camera
      const cy = Math.cos(this.tyaw), sy = Math.sin(this.tyaw);
      let D = 0;
      for (const c of set) D = Math.max(D, Math.hypot(c.x - bx, c.z - bz));
      const baseH = Math.min(C.hMax, C.hMin + Math.max(0, D - C.spread0) * C.spreadH);
      this.tax = bx; this.taz = bz;
      // lateral: o meio entre o carro mais a esquerda e o mais a direita NA TELA (o ponto a frente puxa um pouco para mostrar a curva)
      const centre = (H) => {
        const back = H * backPerH(this.pitchAt(H), this.fov, this.any), cp = Math.cos(this.pitchAt(H)), up = H * Math.sin(this.pitchAt(H));
        let lo = -1e9, hi = 1e9;
        const lat = [];
        for (const c of set) { // quem ainda esta atras da camera (voltando para a pista) nao puxa para o lado
          const dx = c.x - bx, dz = c.z - bz, ah = dx * cy + dz * sy;
          if (ah > -back * 0.6) lat.push([-dx * sy + dz * cy, Math.max(4, (ah + back) * cp + up)]);
        }
        { const dx = px - bx, dz = pz - bz; lat.push([(-dx * sy + dz * cy) * 0.7, Math.max(4, (dx * cy + dz * sy + back) * cp + up)]); }
        // menor m tal que |l - c| <= m * d para todos: busca binaria em m
        let a = 0, b = 2;
        for (let i = 0; i < 12; i++) {
          const m = (a + b) / 2; lo = -1e9; hi = 1e9;
          for (const [l, d] of lat) { lo = Math.max(lo, l - m * d); hi = Math.min(hi, l + m * d); }
          if (lo <= hi) b = m; else a = m;
        }
        lo = -1e9; hi = 1e9;
        for (const [l, d] of lat) { lo = Math.max(lo, l - b * d); hi = Math.min(hi, l + b * d); }
        const c = (lo + hi) / 2;
        this.tax = bx - sy * c; this.taz = bz + cy * c;
      };
      const fits = this._fits || (this._fits = (H, list) => {
        this.posFor(this.tax, this.taz, this.tyaw, H, tmp, this.tay);
        const pH = this.pitchAt(H);
        for (const c of list) {
          projectWith(tmp.x, tmp.y, tmp.z, this.tyaw, this.aspect, c.x, (c.y || 0) + CAMERA.carY, c.z, o, pH, this.fov);
          if (o.d <= 0.1 || o.ny > CAMERA.topNy || o.ny < -0.85 || Math.abs(o.nx) > CAMERA.raceSideNx) return false;
        }
        return true;
      });
      this.bH = baseH;
      const hLo = Math.min(C.hMax, Math.max(baseH, this.zh || 0));
      centre(hLo);
      if (fits(hLo, set)) return hLo;
      let lo = hLo, hi = C.hMax;
      for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; centre(mid); if (fits(mid, set)) hi = mid; else lo = mid; }
      centre(hi);
      return hi;
    };
    this.tHs = this.tH = solve();
    this._snapSolve = () => { this.lp = lpNow; this.gap = want; this.bp = lpNow - want; this.bv = 0; this._lost = 0; setBase(); this.tHs = this.tH = solve(); };
    // declive a frente: subida = olha mais para cima, descida = mais para baixo
    {
      const d = C.tiltLook, slope = (track.elevAt(lpNow + d) - track.elevAt(lpNow)) / d;
      this.tTilt = Math.max(-C.tiltMax, Math.min(C.tiltMax, -Math.atan(slope) * C.tiltGain));
    }
    // o que esconde os carros (lavoura alta em volta; arvore ou casa no caminho da camera): sobe e inclina, suavizado em update
    tallViewFor(track, set, this._zo || (this._zo = { h: 0, p: 0 }));
    if (this._occN-- <= 0) { this._occN = 9; this.occ = this.occluded(set, track); } // ~13x/s: consulta a grade do cenario
    this.tZh = Math.max(this._zo.h, this.occ > 0 ? Math.min(C.hMax, this.bH + C.occH * this.occ) : 0);
    this.tZp = Math.max(this._zo.p, C.occPitch * this.occ);
    this.aimPoi(set, this._fits, dt);
  }

  /** Fracao (0..1) de carros tapados, medida da pose SEM a subida por obstaculo (senao subir destaparia e a camera ficaria indo e vindo). */
  occluded(set, track) {
    const sc = track.scenery;
    if (!sc || !sc.query) return 0;
    const P = this._oc || (this._oc = {}), q = this._oq || (this._oq = []), H = this.bH, zp = this.zp;
    this.zp = 0; this.posFor(this.tax, this.taz, this.tyaw, H, P, this.tay); this.zp = zp;
    let k = 0;
    for (const c of set) {
      const y0 = (c.y || 0) + 1.2, len = Math.hypot(P.x - c.x, P.z - c.z), N = Math.max(4, Math.ceil(len / 5));
      let hit = false;
      for (let i = 1; i < N && !hit; i++) {
        const f = i / N;
        hit = blocksView(sc, c.x + (P.x - c.x) * f, y0 + (P.y - y0) * f, c.z + (P.z - c.z) * f, q);
      }
      if (hit) k++;
    }
    return set.length ? Math.min(1, (2 * k) / set.length) : 0;
  }

  /**
   * Destrutivel a frente (`this.poi` = {x, y, z}, posto pela partida): se ele estiver fora do quadro, gira a camera (ate poiYaw) e
   * sobe (ate poiH) o minimo para ele entrar, mas so se o enquadramento do pelotao (lider incluso) continuar valendo. Peso,
   * giro e subida entram e saem aos poucos: nada de tranco.
   */
  aimPoi(set, fits, dt) {
    const P = this.poi, o = this._po || (this._po = { nx: 0, ny: 0, d: 0 }), tmp = this._pt || (this._pt = {});
    let wantYaw = 0, wantH = 0, want = 0;
    if (P) {
      const baseYaw = this.tyaw, baseH = this.tH;
      const inFrame = (yaw, H) => {
        this.posFor(this.tax, this.taz, yaw, H, tmp, this.tay);
        projectWith(tmp.x, tmp.y, tmp.z, yaw, this.aspect, P.x, P.y, P.z, o, this.pitchAt(H), this.fov ?? CAMERA.fov);
        return o.d > 1 && Math.abs(o.nx) < CAMERA.poiNx && o.ny < 0.9 && o.ny > -0.9;
      };
      if (!inFrame(baseYaw, baseH)) {
        search: for (const dh of [0, 0.5, 1]) for (const f of [0.25, 0.5, 0.75, 1]) for (const sg of [1, -1]) {
          if (dh && this.poiSoft) continue;
          const yaw = baseYaw + sg * f * (this.poiSoft ? CAMERA.viewYaw : CAMERA.poiYaw), H = Math.min(CAMERA.hMax, baseH + dh * CAMERA.poiH);
          if (!inFrame(yaw, H)) continue;
          this.tyaw = yaw;
          const ok = fits(H, set);
          this.tyaw = baseYaw;
          if (ok) { wantYaw = wrap(yaw - baseYaw); wantH = H - baseH; want = 1; break search; }
        }
      }
    }
    const k = 1 - Math.exp(-CAMERA.kPoi * dt);
    this.pw += (want - this.pw) * k;
    if (want) { this.pYaw += (wantYaw - this.pYaw) * k; this.pH += (wantH - this.pH) * k; }
    this.tyaw += this.pYaw * this.pw;
    this.tH = Math.min(CAMERA.hMax, this.tH + this.pH * this.pw);
  }

  /** Foco fechado em um carro (zoom do sobrevivente). */
  focus(car, track, H = 11) {
    this.tax = car.x; this.taz = car.z;
    this.tay = this.camGround(car, track);
    this.lvx = this.lvz = 0;
    this.tAny = -0.05; this.bp = undefined; this._lead = null; // sobrevivente no meio da tela
    const p = track.pointAt((car.near ? car.near.s : track.wrapS(car.progress)) + 18);
    this.tyaw = Math.atan2(p.tz, p.tx) + CAMERA.yawOff;
    this.tH = this.tHs = H;
    this.leadCar = car;
  }

  update(dt) {
    const f = this.fast;
    this.t += dt;
    const ka = 1 - Math.exp(-CAMERA.kAlong * f * dt);
    const kl = 1 - Math.exp(-CAMERA.kLat * f * dt);
    const ky = 1 - Math.exp(-CAMERA.kYaw * f * dt);
    // velocidade do lider filtrada: compensa o atraso da suavizacao (so ao longo da pista) sem passar o ruido das batidas
    const kv = 1 - Math.exp(-6 * dt);
    this.svx += (this.lvx - this.svx) * kv;
    this.svz += (this.lvz - this.svz) * kv;
    const fx = Math.cos(this.yaw), fz = Math.sin(this.yaw);
    // anda junto com a base (velocidade ao longo da pista) e so corrige a diferenca: nao atrasa nem com a camera de lado
    this.ax += this.svx * CAMERA.lead * dt; this.az += this.svz * CAMERA.lead * dt;
    this.any += (this.tAny - this.any) * (1 - Math.exp(-3 * f * dt));
    const ex = this.tax - this.ax, ez = this.taz - this.az;
    const ea = ex * fx + ez * fz, el = -ex * fz + ez * fx; // erro ao longo da pista e lateral
    const da = ea * ka, dl = el * kl;
    this.ax += fx * da - fz * dl;
    this.az += fz * da + fx * dl;
    // chao e zoom com mola amortecida (2a ordem): comecam e param sem tranco
    const fall = this.track?.def.landing ? 1 + Math.max(0, this.ay - this.tay - 4) / 4 : 1; // queda longa (Rio): a mola aperta aos poucos para o lider nao sair por baixo do quadro
    [this.ay, this.vAy] = spring(this.ay, this.vAy, this.tay, (this.tay > this.ay ? CAMERA.kGroundUp : CAMERA.kGroundDown * fall) * f, dt);
    let ey = wrap(this.tyaw - this.yaw);
    ey = Math.sign(ey) * Math.max(0, Math.abs(ey) - CAMERA.yawDead);
    const step = ey * ky, cap = CAMERA.yawRate * f * dt; // giro com teto: curva fechada sem chicote
    this.yaw += Math.max(-cap, Math.min(cap, step));
    [this.H, this.vH] = spring(this.H, this.vH, this.tH, (this.tH > this.H ? CAMERA.kHUp : CAMERA.kHDown) * f, dt);
    if (this.H < Math.min(this.tH, CAMERA.hMin)) { this.H = Math.min(this.tH, CAMERA.hMin); this.vH = 0; }
    this.tilt += (this.tTilt - this.tilt) * (1 - Math.exp(-1.5 * dt));
    const kz = 1 - Math.exp(-CAMERA.kZone * f * dt);
    this.zh += (this.tZh - this.zh) * kz; this.zp += (this.tZp - this.zp) * kz;
    this.pitch = this.pitchAt(this.H);
    if (this.tFov !== undefined) this.fov += (this.tFov - this.fov) * (1 - Math.exp(-1.5 * dt));
    this.shake = Math.min(this.shake, CAMERA.shakeMax) * Math.exp(-5 * dt);
    this.place();
    this.guardCars(dt);
    this.view(dt);
    this.ready = true;
  }

  /** Guarda final no quadro real: carro do enquadramento chegando na borda puxa a ancora para o lado dele (ou para tras), aos poucos. */
  guardCars(dt) {
    if (!this.frameSet || !(dt > 0) || this.tAny !== CAMERA.leaderNy) { this.gs = this.gb = 0; return; }
    const o = this._og || (this._og = { nx: 0, ny: 0, d: 0 });
    let l = 0, r = 0, back = 0;
    for (const c of this.frameSet) {
      this.project(c.x, (c.y || 0) + CAMERA.carY, c.z, o);
      if (o.d <= 0.1) { back = 1; continue; }
      l = Math.max(l, -o.nx - CAMERA.guardNx); r = Math.max(r, o.nx - CAMERA.guardNx); back = Math.max(back, -o.ny - CAMERA.guardNy);
    }
    if (this.leadCar) { // o lider manda: se ele encosta na borda, quem esta do outro lado cede
      this.project(this.leadCar.x, (this.leadCar.y || 0) + CAMERA.carY, this.leadCar.z, o);
      if (o.d > 0.1 && Math.abs(o.nx) > CAMERA.guardNx - 0.08) { const e = Math.abs(o.nx) - CAMERA.guardNx + 0.08; l = o.nx < 0 ? e : 0; r = o.nx > 0 ? e : 0; }
    }
    if (l > 0 && r > 0) l = r = 0; // estoura dos dois lados: so o zoom resolve
    // velocidade da correcao (u/s) com teto, entrando e saindo aos poucos: sem tranco
    const cap = CAMERA.guardSpeed, k = 1 - Math.exp(-5 * dt);
    this.gs = (this.gs || 0) + (Math.max(-cap, Math.min(cap, (r - l) * 60)) - (this.gs || 0)) * k;
    this.gb = (this.gb || 0) + (Math.min(cap * 2, Math.max(0, back) * 120) - (this.gb || 0)) * k;
    if (Math.abs(this.gs) + this.gb < 0.05) return;
    const side = this.gs * dt, bk = this.gb * dt;
    const cx = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    this.ax += -sy * side - cx * bk; this.az += cx * side - sy * bk;
    this.place();
  }

  snap() {
    const old = this.ready ? { x: this.vx, y: this.vy, z: this.vz, yaw: this.ryaw ?? this.yaw, pitch: this.rpitch ?? this.pitch, fov: this.rfov ?? this.fov } : null;
    this.any = this.tAny;
    this.tilt = this.tTilt; if (this.tFov !== undefined) this.fov = this.tFov;
    this.zh = this.tZh; this.zp = this.tZp;
    if (this._snapSolve) this._snapSolve();
    this.ax = this.tax; this.az = this.taz;
    this.svx = this.lvx; this.svz = this.lvz;
    this.ay = this.tay; this.yaw = this.tyaw; this.H = this.tH; this.vH = this.vAy = 0; this.tHs = this.tH; this.tilt = this.tTilt;
    this.pitch = this.pitchAt(this.H); if (this.tFov !== undefined) this.fov = this.tFov;
    this.place();
    this.vFrac = 1; this.lift = 0; this.glide = null; this.view(0);
    // largada e reagrupamento: as regras pulam na hora, mas a imagem desliza da pose antiga para a nova (perto o bastante)
    if (old && Math.hypot(old.x - this.vx, old.z - this.vz) < CAMERA.glideMax) {
      this.glide = { x: old.x - this.vx, y: old.y - this.vy, z: old.z - this.vz, yaw: wrap(old.yaw - this.ryaw), pitch: old.pitch - this.rpitch, fov: old.fov - this.rfov };
      this.view(0);
    }
    this.ready = true;
  }

  /** Um ponto do mundo (x, y, z) aparece na TV (pose de render)? `m`: 1 = borda da tela. */
  pointOnScreen(x, y, z, m = 1.02) {
    if (!this.ready) return false;
    const o = this._os || (this._os = { nx: 0, ny: 0, d: 0 });
    this.projectView(x, y, z, o);
    return o.d > 0.1 && Math.abs(o.nx) <= m && Math.abs(o.ny) <= m;
  }

  /** O carro aparece na TV (pose de render)? `m`: 1 = borda da tela. */
  onScreen(c, m = 1) {
    return this.pointOnScreen(c.x, (c.y || 0) + CAMERA.carY, c.z, m);
  }

  /** Quao perto do corte esta o ponto (>1 = sera destruido). Pela frente nunca passa de 0. */
  edgeRatio(x, z, y = 0) {
    const o = this._o || (this._o = { nx: 0, ny: 0, d: 0 });
    this.project(x, y + CAMERA.carY, z, o);
    if (o.d <= 0.1) return 9;
    const rear = Math.max(0, o.ny / CAMERA.cutNy);
    const side = Math.abs(o.nx) / CAMERA.cutNx;
    return Math.max(rear, side);
  }

  /** O carro saiu do quadro por tras ou pelos lados? (nunca pela frente) */
  isCut(x, z, y = 0) { return this.edgeRatio(x, z, y) > 1; }
}
