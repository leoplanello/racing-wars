// Camera de perseguicao: fica SEMPRE atras do pelotao, olhando ao longo da pista, mais horizontal (como na v0.3),
// e acompanha as curvas pelo rumo da pista a frente do lider. Toda a matematica (enquadramento, zoom e corte de
// carros) e pura, sem Three, para ser testada.
//
// Regras:
//  - a camera segue a MEDIA de todos os carros, com a ancora perto do centro (muita pista a frente);
//  - o zoom afasta para o carro da frente nao passar de topNy;
//  - o zoom out (altura/distancia) aumenta para encaixar o carro mais atrasado, ate um LIMITE fixo;
//  - so e cortado quem fica para TRAS (borda de baixo) ou foge muito pelos lados. Nunca pela frente;
//  - a camera sobe e desce com o chao sob o lider (rampas, plateau), suavizada; nada de tremor por colisoes.

const RAD = Math.PI / 180;

export const CAMERA = {
  // 1.2.1 (pedido do Leonardo, com a foto de referencia): mais para tras e mais virada para a frente, para ver o horizonte e o que vem
  // pela frente (pitch 20, hMin 14); espalhado, sobe ate hMax 52 (mais pelotao no quadro) e inclina so ate 30 graus (a 1.2.0 ficou perto e de cima demais). 1.1.3: camera baixa, atras do pelotao, mostrando o horizonte e a pista a frente. A inclinacao e o campo de visao mudam
  // com a corrida: pelotao junto = baixa e perto (pitch); pelotao espalhado = sobe e inclina ate pitchMax; velocidade alta
  // abre o campo de visao (fovBoost).
  // Farm Jump 2.0 (23-12-2026, pedido do Leonardo): a camera estava longe; mais perto (hMin 12, teto 44) e um grau a mais de
  // inclinacao para o horizonte continuar no quadro
  pitch: 21 * RAD, // inclinacao para baixo com o zoom minimo (o horizonte fica perto do topo da tela)
  pitchMax: 31 * RAD, // inclinacao com o zoom maximo (mais que isso a camera perde quem vem atras)
  fov: 52, // graus, vertical (base)
  fovBoost: 6, // graus a mais com o pelotao rapido
  fovSpeed0: 34, fovSpeed1: 50, // u/s: velocidade media do pelotao em que o fovBoost comeca e chega ao maximo
  hMin: 12, // altura minima
  hMax: 44, // LIMITE do zoom-out (1.1.3: menor para o lider nao virar um ponto; quem fica muito atras e cortado)
  yawOff: 0, // 1.2.1: direcao da camera em relacao a pista (rad; + gira para a esquerda do rumo); ajustavel no F3 pela freecam
  leaderNy: 0.1, // posicao vertical da ancora (media do pelotao) na tela (-1 baixo .. +1 topo); baixo = mais pista a frente
  topNy: 0.62, // o carro da frente nunca passa disso (o zoom afasta): sobra pista a frente dele ate o horizonte
  rearNy: -0.8, // o zoom tenta manter o ultimo carro acima disso
  cutNy: -1.05, // abaixo disso o carro e destruido (ficou para tras)
  cutNx: 2.0, // lateral: so se for muito longe (explorar o cenario e permitido)
  yawLook: 18, // antecipacao do rumo (unidades ao longo da pista)
  raceSideNx: 0.82, // corrida: limite lateral do enquadramento (|nx|; 1 = borda da tela)
  packWindow: 70, // corrida: carros a mais disso (progresso) dos obrigatorios nao puxam a camera
  carY: 0.6,
  shakeMax: 0.8, // teto do tremor (unidades de mundo)
  // suavizacao (1/s; menor = mais calma). A ancora segue o lider devagar na LATERAL para nao acompanhar o balanco do carro.
  kAlong: 6, // ancora ao longo da pista
  kLat: 1.8, // ancora lateral
  kYaw: 3.2, // rumo da camera
  kHUp: 2.5, // zoom out
  kHDown: 0.9, // zoom in (volta para perto mais depressa depois do pelotao espalhado)
  yawDead: 0.015, // rad: diferencas menores que isso nao mexem a camera
  hDead: 0.5, // unidades: o alvo de altura so muda se passar disso
  lead: 1, // compensacao do atraso da ancora (0 = desliga)
  // 1.1.4 (frente da camera da TV): tudo suave, o lider sempre no quadro
  kIn: 4, kOut: 2.5, // 1/s: um carro entra/sai do enquadramento aos poucos (corte, morte, renascer e troca de lider sem tranco)
  rejoin: 0.85, // quem saiu do enquadramento so volta se couber com folga (fracao de hMax): nada de entra-e-sai
  leadSideNx: 0.8, // o zoom/ancora nunca deixam o lider passar disso na lateral (curva fechada)
  guardNy: 0.85, guardNx: 0.88, guardSpeed: 30, // guarda final no quadro real: o lider alem disso puxa a ancora (ate guardSpeed u/s) e gira a camera
  yawRate: 1.5, // rad/s: giro maximo da camera (curva fechada sem chicote)
  tiltLook: 30, tiltGain: 0.6, tiltMax: 4 * RAD, // declive da pista a frente inclina a camera (subida = olha para cima)
  kGroundUp: 3, kGroundDown: 1.6, // 1/s: a camera sobe com o chao mais rapido do que desce (rampa e queda sem mergulho)
  airDrop: 6, // carro no ar: o chao da camera fica no maximo isto abaixo dele (salto sobre o canion nao derruba a camera)
  clearMin: 4, // render: folga minima sobre o chao, o relevo e os objetos sob a camera
  liftMax: 30, // render: subida maxima por cima de relevo/objetos
  glideK: 2.4, glideMax: 260, // render: largada/reagrupamento deslizam da pose antiga (1/s; acima de glideMax u e corte seco)
  // zonas de camera por trecho (`def.camZones`: {from, to, h, pitch}; h = altura minima, pitch = graus a mais): milharal e
  // plantacao alta, onde o carro some, olham mais de cima. Entram e saem pelo espaco (zoneBlend u) e pelo tempo (kZone 1/s)
  zoneBlend: 40, kZone: 1.2,
  // destrutivel a frente do lider (estrutura de acao grande, arvore/objeto de acao pequena, barril): a camera gira e sobe um
  // pouco para ele entrar no quadro, sem tirar o lider nem o pelotao (poiYaw rad e poiH u no maximo; kPoi 1/s)
  poiYaw: 0.3, poiH: 10, poiNx: 0.8, kPoi: 1.5,
  kickFov: 2.5, // render: graus de campo de visao a mais por unidade de tremor (explosao "empurra" a camera)
};

// derivados lidos ao vivo (o painel de debug pode mexer em CAMERA)
const tanHalf = (fov = CAMERA.fov) => Math.tan((fov * RAD) / 2);
/** distancia horizontal atras da ancora por unidade de altura */
const backPerH = (pitch = CAMERA.pitch, fov = CAMERA.fov) => 1 / Math.tan(Math.max(0.12, pitch - Math.atan(CAMERA.leaderNy * tanHalf(fov))));
/** Inclinacao para a altura H: baixa com o zoom minimo, sobe ate pitchMax com o maximo. */
export function pitchFor(H) {
  const f = Math.max(0, Math.min(1, (H - CAMERA.hMin) / Math.max(1e-6, CAMERA.hMax - CAMERA.hMin)));
  const e = f * f * (3 - 2 * f);
  return CAMERA.pitch + (Math.max(CAMERA.pitch, CAMERA.pitchMax ?? CAMERA.pitch) - CAMERA.pitch) * e;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth01 = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** Zona de camera no progresso `pr` (def.camZones), misturada pela distancia as bordas: {h: altura minima extra, p: inclinacao extra}. */
export function camZoneAt(track, pr, out = { h: 0, p: 0 }) {
  out.h = 0; out.p = 0;
  const zones = track?.def?.camZones;
  if (!zones || !zones.length) return out;
  const L = track.length, s = ((pr % L) + L) % L, B = CAMERA.zoneBlend;
  for (const z of zones) {
    const a = z.from * L, len = ((((z.to - z.from) % 1) + 1) % 1) * L, u = (((s - a) % L) + L) % L;
    const w = u <= len ? 1 : u < len + B ? smooth01((len + B - u) / B) : u > L - B ? smooth01((u - (L - B)) / B) : 0; // entra antes, sai depois
    if (w > 0) { out.h = Math.max(out.h, (z.h ?? 0) * w); out.p = Math.max(out.p, (z.pitch ?? 0) * RAD * w); }
  }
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
    this.zh = 0; this.zp = 0; this.tZh = 0; this.tZp = 0; // zona de camera do trecho (altura minima e inclinacao extra), suavizada
    this.poi = null; this.pw = 0; this.pYaw = 0; this.pH = 0; // destrutivel a frente: peso suave, giro e subida aplicados
    this._w = new Map(); // carro -> peso suave no enquadramento (entra e sai sem tranco) e ultima posicao conhecida
    this._drop = new Set(); // carros que sairam do enquadramento por nao caber no zoom maximo (histerese para nao voltar e sair)
    this.ready = false;
    this.place();
  }

  /** Inclinacao para a altura H, com o declive da pista. */
  pitchAt(H) { return pitchFor(H) + (this.tilt || 0) + (this.zp || 0); }

  /** Posicao da camera a partir de ancora (ax,az), yaw, altura H acima do chao `ay`. */
  posFor(ax, az, yaw, H, out = {}, ay = 0, fov = this.fov ?? CAMERA.fov) {
    const back = H * backPerH(this.pitchAt(H), fov);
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

  /**
   * Define o alvo a partir dos carros vivos. `track` fornece o rumo e o chao da pista. `must` (opcional, corrida): carros que a
   * camera nunca perde; os demais so entram no quadro enquanto couberem no zoom maximo (quem ficou longe demais e ignorado).
   * `dt`: passo desde a ultima chamada (a simulacao chama a cada passo fixo).
   */
  computeTarget(cars, track, must = null, dt = 1 / 120) {
    if (!cars.length) return;
    if (!(this.aspect > 0.3 && this.aspect < 10)) this.aspect = 16 / 9;
    const tmp = { x: 0, y: 0, z: 0 }, o = { nx: 0, ny: 0, d: 0 };
    // 1.1.3: o lider manda. A ancora e a media do pelotao com o lider pesando mais, e quem nao cabe no zoom maximo sai do
    // enquadramento a partir do ultimo (sera cortado). Antes a media puxava a camera para tras e o lider sumia pelo topo.
    let lead = cars[0];
    for (const c of cars) if (c.progress > lead.progress) lead = c;
    this.leadCar = lead;
    const LW = 1.5; // peso do lider na ancora
    // corrida: so entram na ancora os carros perto (em progresso) dos obrigatorios; assim quem se afasta sai aos poucos e a
    // ancora nunca salta do pelotao para o humano de uma vez (a suavizacao deixaria o humano fora do quadro por ~2 s)
    if (must && must.length) {
      const mp = must.reduce((a, c) => a + c.progress, 0) / must.length;
      cars = cars.filter((c) => must.includes(c) || Math.abs(c.progress - mp) <= CAMERA.packWindow);
    }
    // velocidade media do pelotao: abre o campo de visao (sensacao de velocidade) e estica a antecipacao do rumo
    let sp = 0;
    for (const c of cars) sp += c.speed ?? Math.hypot(c.vx || 0, c.vz || 0);
    sp /= cars.length;
    {
      const f = Math.max(0, Math.min(1, (sp - CAMERA.fovSpeed0) / Math.max(1, CAMERA.fovSpeed1 - CAMERA.fovSpeed0)));
      this.tFov = CAMERA.fov + (CAMERA.fovBoost || 0) * f;
    }
    const look = CAMERA.yawLook * Math.max(0.6, Math.min(1.5, sp / 45));
    const yawAt = (pr) => { // rumo medio da pista a frente (tres pontos), sem chicote na curva fechada
      let tx = 0, tz = 0;
      for (const [f, w] of [[0.5, 1], [1, 2], [1.6, 1]]) { const p = track.pointAt(pr + look * f); tx += p.tx * w; tz += p.tz * w; }
      return Math.atan2(tz, tx);
    };
    // ancora "instantanea" de um conjunto (para decidir quem cabe) e a ancora suave (pesos que entram e saem aos poucos)
    const W = this._w;
    const snapOf = (c) => {
      let s = W.get(c);
      if (!s) { s = { w: 0, x: c.x, z: c.z, g: 0, p: c.progress, vx: 0, vz: 0 }; W.set(c, s); }
      if (Math.hypot(c.x - s.x, c.z - s.z) > 15) { s.w = 0; s.p0 = c.progress; s.pOff = 0; this._drop.delete(c); } // teletransporte (renasceu, reagrupou): entra de novo aos poucos
      // progresso que salta (saida do atalho soma a distancia economizada) vira um desvio que some aos poucos: o rumo nao da chicote
      const jump = c.progress - (s.p0 ?? c.progress);
      if (Math.abs(jump) > 12) s.pOff = (s.pOff || 0) - jump;
      s.p0 = c.progress; s.pOff = (s.pOff || 0) * Math.exp(-2 * dt);
      s.x = c.x; s.z = c.z; s.g = this.camGround(c, track); s.p = c.progress + s.pOff; s.vx = c.vx || 0; s.vz = c.vz || 0;
      return s;
    };
    for (const c of cars) snapOf(c);
    const setAnchor = (pick) => {
      let ax = 0, az = 0, ay = 0, vx = 0, vz = 0, pr = 0, n = 0;
      for (const [c, s] of W) {
        const w = pick(c, s);
        if (!(w > 0)) continue;
        ax += s.x * w; az += s.z * w; ay += s.g * w; vx += s.vx * w; vz += s.vz * w; pr += s.p * w; n += w;
      }
      if (!(n > 0)) return false;
      this.tax = ax / n; this.taz = az / n; this.tay = ay / n; this.lvx = vx / n; this.lvz = vz / n;
      this.tyaw = yawAt(pr / n) + CAMERA.yawOff;
      return true;
    };
    const target = (inSet) => (c) => (inSet.has(c) ? (c === lead ? LW : 1) : 0);
    const fits = (H, set) => {
      const fovNow = this.fov ?? CAMERA.fov; // lido ao vivo: o snap ajusta fov e declive antes de recalcular a altura
      this.posFor(this.tax, this.taz, this.tyaw, H, tmp, this.tay, fovNow);
      const pH = this.pitchAt(H);
      for (const c of set) {
        projectWith(tmp.x, tmp.y, tmp.z, this.tyaw, this.aspect, c.x, (c.y || 0) + CAMERA.carY, c.z, o, pH, fovNow);
        const ny = o.d > 0.1 ? o.ny : -9;
        if (ny < CAMERA.rearNy || ny > CAMERA.topNy) return false;
        if (must && Math.abs(o.nx) > CAMERA.raceSideNx) return false; // corrida: ninguem e cortado, entao a lateral tambem precisa caber
        if (c === lead && Math.abs(o.nx) > CAMERA.leadSideNx) return false; // o lider nunca escapa pela lateral (curva fechada)
      }
      return true;
    };
    const fitsSet = (set, H) => { setAnchor(target(set)); return fits(H, set); };
    this._anchorTw = () => setAnchor((c, s) => s.tw || 0);
    // quem entra no enquadramento: todos, menos os que ja sairam (so voltam se couberem com folga: sem entra-e-sai)
    for (const c of this._drop) if (!cars.includes(c) || c === lead || (must && must.includes(c))) this._drop.delete(c);
    const fixed = (c) => c === lead || (must && must.includes(c));
    let set = new Set(cars.filter((c) => !this._drop.has(c)));
    if (this._drop.size) {
      for (const c of [...this._drop].sort((a, b) => b.progress - a.progress)) {
        const s2 = new Set(set); s2.add(c);
        if (this.edgeRatio(c.x, c.z, c.y || 0) < 0.75 && fitsSet(s2, CAMERA.hMax * CAMERA.rejoin)) { set = s2; this._drop.delete(c); }
      }
    }
    if (set.size > 1 && !fitsSet(set, CAMERA.hMax)) {
      // tira do enquadramento os mais distantes (do lider ou dos obrigatorios) ate o resto caber no zoom maximo
      const mp = must && must.length ? must.reduce((a, c) => a + c.progress, 0) / must.length : lead.progress;
      const rest = [...set].filter((c) => !fixed(c)).sort((a, b) => Math.abs(a.progress - mp) - Math.abs(b.progress - mp));
      while (rest.length) {
        this._drop.add(rest.pop());
        set = new Set([...set].filter((c) => !this._drop.has(c)));
        if (fitsSet(set, CAMERA.hMax)) break;
      }
    }
    // pesos suaves: entram e saem em fracao de segundo (morte, corte, renascer, troca de lider nao dao tranco na ancora)
    const want = target(set), kIn = 1 - Math.exp(-CAMERA.kIn * dt), kOut = 1 - Math.exp(-CAMERA.kOut * dt);
    for (const [c, s] of W) {
      const tw = cars.includes(c) ? want(c) : 0;
      s.w += (tw - s.w) * (tw > s.w ? kIn : kOut);
      if (tw === 0 && s.w < 0.01) W.delete(c);
      else s.tw = tw;
    }
    if (!setAnchor((c, s) => s.w)) setAnchor(want);
    // declive a frente: subida = olha mais para cima, descida = mais para baixo
    {
      const pr = lead.progress, d = CAMERA.tiltLook;
      const slope = (track.elevAt(pr + d) - track.elevAt(pr)) / d;
      this.tTilt = Math.max(-CAMERA.tiltMax, Math.min(CAMERA.tiltMax, -Math.atan(slope) * CAMERA.tiltGain));
    }
    // menor altura que mantem os carros do enquadramento visiveis (busca binaria; monotonica) com a ancora suave. So contam os que
    // ja entraram de verdade (peso >= metade): quem acabou de voltar nao faz a camera disparar para o zoom maximo num quadro
    // zona do trecho (milharal): altura minima maior e mais inclinacao; o alvo vem do lider, o valor aplicado e suavizado em update
    camZoneAt(track, lead.progress, this._zo || (this._zo = { h: 0, p: 0 }));
    this.tZh = this._zo.h; this.tZp = this._zo.p;
    let hLo = 0;
    const solveH = (list) => {
      hLo = Math.min(CAMERA.hMax, Math.max(CAMERA.hMin, this.zh || 0)); // lido ao vivo: o snap ja aplica a zona antes
      if (fits(hLo, list)) return hLo;
      if (!fits(CAMERA.hMax, list)) return CAMERA.hMax;
      let lo = hLo, hi = CAMERA.hMax;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid, list)) hi = mid; else lo = mid;
      }
      return hi;
    };
    const H = solveH([...set].filter((c) => c === lead || (W.get(c)?.w ?? 0) >= 0.5 * want(c)));
    this._snapH = () => solveH([...set]); // snap: pesos ja no alvo, todos do enquadramento contam
    this.frameSet = set;
    // zona morta: o alvo de altura so muda de verdade se passar de hDead (ou chegar nos limites); acaba com o "respirar"
    if (H <= hLo + 1e-6 || H >= CAMERA.hMax - 1e-6 || Math.abs(H - this.tHs) > CAMERA.hDead) this.tHs = H;
    this.tH = this.tHs;
    this.aimPoi([...set], fits, dt);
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
          const yaw = baseYaw + sg * f * CAMERA.poiYaw, H = Math.min(CAMERA.hMax, baseH + dh * CAMERA.poiH);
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
    const p = track.pointAt((car.near ? car.near.s : track.wrapS(car.progress)) + CAMERA.yawLook);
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
    const ex = this.tax + (this.svx * CAMERA.lead) / CAMERA.kAlong - this.ax, ez = this.taz + (this.svz * CAMERA.lead) / CAMERA.kAlong - this.az;
    const ea = ex * fx + ez * fz, el = -ex * fz + ez * fx; // erro ao longo da pista e lateral
    const da = ea * ka, dl = el * kl;
    this.ax += fx * da - fz * dl;
    this.az += fz * da + fx * dl;
    // chao e zoom com mola amortecida (2a ordem): comecam e param sem tranco
    [this.ay, this.vAy] = spring(this.ay, this.vAy, this.tay, (this.tay > this.ay ? CAMERA.kGroundUp : CAMERA.kGroundDown) * f, dt);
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
    this.guardLeader(dt);
    this.view(dt);
    this.ready = true;
  }

  /** Guarda final: se o lider chegar perto da borda (cima ou lados) do quadro real, a ancora anda na direcao dele, aos poucos. */
  guardLeader(dt) {
    const L = this.leadCar;
    if (!L || !(dt > 0)) return;
    const o = this._og || (this._og = { nx: 0, ny: 0, d: 0 });
    this.project(L.x, (L.y || 0) + CAMERA.carY, L.z, o);
    const over = o.d <= 0.1 ? 1 : Math.max(0, o.ny - CAMERA.guardNy, Math.abs(o.nx) - CAMERA.guardNx);
    if (over <= 0) return;
    const k = Math.min(1, over * 2.5) * (1 - Math.exp(-5 * dt));
    const dx = (L.x - this.ax) * k, dz = (L.z - this.az) * k, m = Math.hypot(dx, dz), cap = CAMERA.guardSpeed * dt; // sem salto: velocidade com teto
    this.ax += m > cap ? (dx * cap) / m : dx; this.az += m > cap ? (dz * cap) / m : dz;
    if (Math.abs(o.nx) > CAMERA.guardNx) {
      const dy = wrap(Math.atan2(L.z - this.z, L.x - this.x) - this.yaw) * k, yc = CAMERA.yawRate * dt;
      this.yaw += Math.max(-yc, Math.min(yc, dy));
    }
    this.place();
  }

  snap() {
    const old = this.ready ? { x: this.vx, y: this.vy, z: this.vz, yaw: this.ryaw ?? this.yaw, pitch: this.rpitch ?? this.pitch, fov: this.rfov ?? this.fov } : null;
    for (const s of this._w.values()) if (s.tw !== undefined) s.w = s.tw;
    if (this._anchorTw) this._anchorTw();
    this.tilt = this.tTilt; if (this.tFov !== undefined) this.fov = this.tFov;
    this.zh = this.tZh; this.zp = this.tZp;
    if (this._snapH) this.tH = this.tHs = this._snapH();
    this.ax = this.tax + (this.lvx * CAMERA.lead) / CAMERA.kAlong; this.az = this.taz + (this.lvz * CAMERA.lead) / CAMERA.kAlong;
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
