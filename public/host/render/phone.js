// Camera de kart no celular (0.9.0): o celular desenha a pista e os carros atras do proprio carro.
// O computador continua mandando na corrida e envia o estado ~20x/s pelo canal direto (shared/protocol.js:
// encodeViewState); aqui so desenhamos, suavizando o movimento entre um pacote e outro.
// Carregado sob demanda pelo pad (import dinamico): qualquer falha aqui cai de volta para o controle comum.
import * as THREE from 'three';
import { createScene } from './scene.js';
import { buildWorld } from './world.js';
import { Actors } from './cars.js';
import { buildTrack } from '/sim/track.js';
import { KartCamera, kartFovV } from '/sim/camera.js';
import { CAR } from '/sim/car.js';
import { decodeViewState } from '/shared/protocol.js';
import { Hazards } from '/sim/hazards.js';
import { phoneHzGame } from '/sim/phonegame.js';
import { Traps } from '/sim/traps.js';
import { CLAW } from '/sim/items.js';
import { buildTraps } from './traps.js';
import { FX } from './fx.js';
import testcircuit from '/sim/tracks/testcircuit.js';
import mountain from '/sim/tracks/mountain.js';
import ice from '/sim/tracks/ice.js';
import farm from '/sim/tracks/farm.js';
import water from '/sim/tracks/water.js';
import desert from '/sim/tracks/desert.js';
import rio from '/sim/tracks/rio.js';
import europa from '/sim/tracks/europa.js';
import fazenda from '/sim/tracks/fazenda.js';
import { Routes } from '/sim/routes.js';
import { BigView } from './bigactions.js';
import { bigSites } from '/sim/bigactions.js';
import { cineDetour, cineGround, cineLeft, cinePose, cineRate, cineWeight, cineSimDur } from './cine.js';
import lab from '/sim/tracks/lab.js';
import { V1 } from '/sim/tracks/v1.js';

const DEFS = { test: testcircuit, mountain, ice, farm, water, desert, rio, europa, fazenda, lab, ...V1 };
export const phoneTracks = Object.keys(DEFS);
// 1.2: interpolacao com buffer. O celular desenha um pouco no passado (DELAY) entre dois pacotes de verdade: o movimento
// fica liso mesmo com os pacotes chegando a 20 Hz e com tremor de rede (antes perseguia o ultimo pacote e dava trancos).
const DELAY = 0.075; // s atras do ultimo estado recebido (1,5 pacote)
const BUF = 6; // pacotes guardados por carro
const emptyItems = () => ({ boxes: [], claws: [], lasers: [], mines: [], missiles: [], mortars: [], oils: [], shocks: [], trails: [], throws: [] });

/** `opts.onError(e)`: o desenho quebrou (o pad derruba e tenta de novo, em vez de ficar parado no ultimo quadro). */
export function createPhoneView(canvas, opts = {}) {
  // Em celular: sem sombras em tempo real nem MSAA (economiza ~65% da GPU em Samsung/Xiaomi e mantem o toque sem delay)
  const mobile = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
  const qMode = mobile ? 'low' : 'high';
  const sc = createScene(canvas, qMode);
  const actors = new Actors(sc.scene, { shadows: sc.shadows });
  const fx = new FX(sc.scene);
  const kc = new KartCamera(), fwd = { x: 0, y: 0, z: 0 };
  const latest = new Map(); // id -> ultimo pacote decodificado
  const pose = new Map(); // id -> carro desenhado (interpolado)
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  let world = null, track = null, game = null, trackId = '', carsKey = '', me = -1;
  let lastPkt = 0, raf = 0, last = 0, running = false, clock = null;
  let dimmed = false, lastDraw = 0, inputUntil = 0, stepMs = 8, slowFrames = 0, autoScaled = false, ultraLight = false, dimmedFrames = 0;
  const hiddenProps = new Set(), heldCritters = new Map(); // garra: objeto pego some do cenario; bicho/pessoa preso (id da TV -> id daqui)
  // perigos: o celular roda a mesma simulacao (mesma semente, relogio do computador); sem carros, so o visual
  let hz = null, hzSeed = null, traps = null, trapsView = null, hostT = 0, hostAt = 0, lapBest = 0;
  const hzGame = phoneHzGame();
  const frames = []; // duracao dos quadros (ms) para o teste de FPS
  // 1.6.5: um erro num perigo ou enfeite nao derruba o desenho: essa parte para, avisa uma vez (opts.onWarn) e o resto segue.
  // Volta a tentar na pista ou corrida nova (setRace). So erro no quadro em si (camera, render) chega ao onError.
  const broken = new Set();
  const part = (name, fn) => {
    if (broken.has(name)) return;
    try { fn(); } catch (e) { broken.add(name); console.warn('camera de kart: ' + name + ' parou:', e); opts.onWarn?.(name + ': ' + (e && e.message)); }
  };
  // acao grande: as mesmas estruturas e a mesma cena da TV (render/bigactions.js, render/cine.js)
  let bigView = null, cine = null, routes = null, routesKey = '', mood = -1, moodTo = 0;
  const cineV = {};

  function setRace(info) {
    broken.clear(); // pista ou corrida nova: as partes que pararam tentam de novo
    if (!DEFS[info.track]) throw new Error('pista sem camera no celular: ' + info.track);
    me = info.me;
    if (info.track !== trackId) {
      if (world) { sc.scene.remove(world.group); sc.forgetWorld?.(world.group); }
      trackId = info.track;
      track = buildTrack(DEFS[trackId]);
      sc.applyTheme(track.theme);
      world = buildWorld(track, qMode);
      sc.scene.add(world.group);
      sc.setWorld(world.group);
      routes = track.def.routes ? new Routes(track) : null; routesKey = ''; moodTo = 0; mood = -1;
      traps = new Traps(track);
      trapsView = null; hzSeed = null;
      bigView = track.def.bigActions?.length ? new BigView(track, world.group, (x, z) => (track.terrain ? track.terrain.heightAt(x, z) : 0)) : null;
      cine = null;
      carsKey = '';
      const g = { y: 0, nx: 0, ny: 1, nz: 0 }; fx.ground = (x, z) => track.groundAt(x, z, -1, g).y;
    }
    if (info.seed !== hzSeed) {
      if (hiddenProps.size) { hiddenProps.clear(); world?.restoreScenery?.(); } // partida nova (semente nova): o cenario volta inteiro
      hzSeed = info.seed; hz = new Hazards(track, info.seed ?? 1); track.hzLive = hz; if (game) game.hazards = hz; }
    const key = JSON.stringify(info.cars);
    if (key !== carsKey) {
      carsKey = key;
      pose.clear();
      const cars = info.cars.map(([id, paint, body]) => {
        const c = { id, color: id, paint, body, x: 0, y: 0, z: 0, h: 0, q: [0, 0, 0, 1], state: 'grid', alive: true, speed: 0, steerSm: 0, boost: 0, freeze: 0, fall: 0, spin: 0, item: null, hidden: false, air: false, near: track.newNear(), vx: 0, vz: 0, progress: 0,
          buf: [], has: false, cargo: null };
        pose.set(id, c);
        return c;
      });
      game = { track, cars, items: emptyItems(), hulks: [], wheels: [], hazards: hz, traps };
      actors.setup(game);
      if (!trapsView) trapsView = buildTraps(game, world.group);
      kc.ready = false;
    }
  }

  /** Poderes, carcacas, arvores e explosoes (~10x/s, so o que mudou). */
  function worldMsg(m) {
    if (!game) return;
    for (const k of Object.keys(game.items)) if (m[k]) game.items[k] = m[k];
    if (m.hulks) game.hulks = m.hulks;
    if (m.traps && traps) m.traps.forEach(([st, t], i) => { const site = traps.sites[i]; if (site) { site.state = st; site.t = t; } });
    if (m.lb != null) lapBest = m.lb;
    if (m.scn) for (const [k, i, burnt] of m.scn) { // cenario destruido na partida (fica ate a partida acabar)
      const key = k + ':' + i;
      if (hiddenProps.has(key)) continue;
      hiddenProps.add(key);
      if (burnt) world?.burnPump?.(i); else world?.hideScenery?.(k, i);
    }
    if (m.cargo) {
      for (const c of game.cars) c.cargo = null;
      for (const [id, kind, prop, idx, boom, critter] of m.cargo) { const c = pose.get(id); if (c) c.cargo = { kind, prop, idx, boom: !!boom, critter }; }
    }
    // objeto do cenario que a garra pegou: some daqui tambem (na TV some no clawHit)
    const hide = (o) => { if (o && o.kind === 'prop' && o.idx >= 0) { const k = o.prop + ':' + o.idx; if (!hiddenProps.has(k)) { hiddenProps.add(k); world?.hideScenery?.(o.prop, o.idx); } } };
    for (const k of game.items.claws) hide(k.cargo);
    for (const c of game.cars) hide(c.cargo);
    for (const p of game.items.throws) hide(p);
    if (m.fx) for (const [x, z, big, y] of m.fx) fx.explosion(x, z, big, y);
  }

  function push(buf) {
    const t = decodeViewState(buf, latest);
    if (t < 0) return;
    const now = performance.now();
    hostT = t; hostAt = now;
    lastPkt = now;
    for (const [id, s] of latest) {
      const c = pose.get(id);
      if (!c) continue;
      const b = c.buf, lastS = b[b.length - 1];
      if (lastS && t < lastS.t - 0.5) b.length = 0; // rodada nova / relogio voltou
      if (lastS && t <= lastS.t) continue; // repetido ou fora de ordem
      const jump = lastS && Math.hypot(s.x - lastS.x, s.z - lastS.z) > 40; // renasceu / teletransporte: nao desliza ate la
      if (jump) { b.length = 0; if (id === me) kc.ready = false; } // renasceu longe (corte, reinicio geral): a camera recomeca atras dele, sem voar ate la
      b.push({ t, x: s.x, y: s.y, z: s.z, q: s.q.slice() });
      if (b.length > BUF) b.shift();
      c.has = true;
      c.state = s.state; c.alive = s.alive; c.air = s.air; c.boost = s.boost; c.hidden = s.hidden; c.speed = s.speed; c.steerSm = s.steerSm;
    }
  }

  /** Pose do carro no instante `at` (relogio da TV), entre dois pacotes guardados. */
  function sample(c, at) {
    const b = c.buf;
    let i = b.length - 1;
    while (i > 0 && b[i - 1].t > at) i--;
    const B = b[i], A = b[i > 0 ? i - 1 : 0];
    const k = B.t > A.t ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
    c.x = A.x + (B.x - A.x) * k; c.y = A.y + (B.y - A.y) * k; c.z = A.z + (B.z - A.z) * k;
    qa.fromArray(A.q); qb.fromArray(B.q); qa.slerp(qb, k);
    c.q[0] = qa.x; c.q[1] = qa.y; c.q[2] = qa.z; c.q[3] = qa.w;
    // velocidade de verdade (derrapagem inclusa) entre os dois pacotes: a camera de kart usa para o pan lateral
    const P = b.length > 1 ? b[Math.max(1, i)] : B, O = b.length > 1 ? b[Math.max(1, i) - 1] : B, dt = P.t - O.t;
    if (dt > 1e-3) { c.vx = (P.x - O.x) / dt; c.vz = (P.z - O.z) / dt; } else { c.vx = Math.cos(c.h) * c.speed; c.vz = Math.sin(c.h) * c.speed; }
  }

  function step(now) {
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now;
    if (!game) return;
    // relogio de desenho: segue o da TV DELAY atras, sem trancos (pula se ficou longe: pausa, rodada nova, camera reaberta)
    const est = hostT + Math.min(0.1, (now - hostAt) / 1000) - DELAY;
    if (clock == null || Math.abs(est - clock) > 0.25) clock = est;
    else { clock += dt; clock += (est - clock) * Math.min(1, dt * 5); }
    for (const c of game.cars) {
      if (!c.has || !c.buf.length) continue;
      sample(c, clock);
      // rumo a partir da orientacao (a camera de kart segue o rumo)
      // frente do carro = 1a coluna da matriz da orientacao (sim/body.js: qmat)
      c.h = Math.atan2(2 * (c.q[0] * c.q[2] - c.q[1] * c.q[3]), 1 - 2 * (c.q[1] * c.q[1] + c.q[2] * c.q[2]));
      track.nearest(c.x, c.z, c.near.idx ?? -1, c.near);
      c.progress = c.near.s;
    }
    // arremessos em voo: andam aqui entre um retrato e outro (10 Hz), com a mesma gravidade da simulacao
    for (const p of game.items.throws) {
      if (p.loot || p.vx == null) continue;
      p.vy -= CLAW.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.age = (p.age || 0) + dt;
    }
    const mine = pose.get(me);
    if (mine && mine.has) {
      track.kartView = true;
      kc.update(dt, mine, { top: CAR.cruise, track, ground: track.terrain ? (x, z) => track.terrain.heightAt(x, z) : null });
      kc.forward(fwd);
      let cam = { x: kc.x, y: kc.vy, z: kc.z };
      if (bigView) {
        const slow = cine && cine.realD <= 0 ? cineRate(bigSites(track)[cine.i], bigView.list[cine.i]?.t ?? 0) : 1;
        part('acao grande', () => bigView.update(dt * slow, { fx, debris: null, cars: game.cars }));
        if (cine) {
          const st = bigView.list[cine.i], site = bigSites(track)[cine.i];
          cine.real += dt;
          if (st && st.t >= cineSimDur(site)) cine.realD += dt;
          if (!site || cine.realD >= cineDetour(site)) cine = null;
          else {
            const est = cine.real + cineLeft(site, st?.t ?? 0) + Math.max(0, cineDetour(site) - cine.realD);
            const w = cineWeight(cine.real, est);
            cinePose(site, st?.t ?? 0, cine.realD, cineV); cineGround(cineV, track.terrain?.contains ? (x, z) => (track.terrain.contains(x, z) ? track.terrain.heightAt(x, z) : null) : null);
            cam = { x: cam.x + (cineV.x - cam.x) * w, y: cam.y + (cineV.y - cam.y) * w, z: cam.z + (cineV.z - cam.z) * w };
            const lx = cineV.lx - cam.x, ly = cineV.ly - cam.y, lz = cineV.lz - cam.z, l = Math.hypot(lx, ly, lz) || 1;
            fwd.x += (lx / l - fwd.x) * w; fwd.y += (ly / l - fwd.y) * w; fwd.z += (lz / l - fwd.z) * w;
          }
        }
      }
      part('bonecos', () => actors.update(game, now / 1000, dt));
      part('garra', () => holdCritters(now / 1000));
      if (routes) part('rotas', () => {
        if (routes.floodT >= 0) { routes.setFlood(routes.floodT + dt); track.water = routes.level; routes.lift(); }
        if (Math.abs(moodTo - mood) > 0.002) { mood = mood < 0 ? moodTo : mood + (moodTo - mood) * Math.min(1, dt); if (world.eu) world.eu.mood = mood; sc.setMood(mood); }
        (world.eu || world.faz).sync(routes);
      });
      if (!dimmed || (++dimmedFrames % 3 === 0)) part('cenario', () => world.update(now / 1000, game.cars));
      if (hz) part('perigos', () => {
        const t = hostT + Math.min(0.25, (now - hostAt) / 1000);
        if (t < (hz.lastT ?? 0)) hz.update(0, null); // rodada nova
        hz.lapBest = lapBest; hzGame.time = t; hzGame.events.length = 0;
        hz.update(t, hzGame);
        if (!dimmed) world.hazards?.update(game, now / 1000, fx);
      });
      if (!dimmed && trapsView) part('acoes pequenas', () => trapsView.update(dt, now / 1000));
      if (!dimmed) part('efeitos', () => fx.update(dt, sc.renderer.domElement.height / (2 * Math.tan((kartFovV(sc.size.w / sc.size.h, 1) * Math.PI) / 360))));
      sc.setSunShadow(true);
      sc.renderViews([{ id: me, rect: { x: 0, y: 0, w: sc.size.w, h: sc.size.h }, fov: kartFovV(sc.size.w / sc.size.h, 1), x: cam.x, y: cam.y, z: cam.z, fx: fwd.x, fy: fwd.y, fz: fwd.z, sunAt: { x: mine.x, y: mine.y || 0, z: mine.z } }]);
    }
  }

  /** Pessoa ou bicho na garra: pega o boneco daqui mais perto da primeira posicao e o leva onde a TV manda; solta quando some. */
  function holdCritters(time) {
    const liv = world?.living;
    if (!liv) return;
    const seen = new Set();
    for (const o of actors.cargoNow) {
      if (o.kind !== 'critter') continue;
      seen.add(o.critter);
      if (!heldCritters.has(o.critter)) heldCritters.set(o.critter, liv.grab(o.x, o.z, 14)?.id ?? null);
      const id = heldCritters.get(o.critter);
      if (id != null) liv.hold(id, o.x, o.y, o.z, o.yaw, time);
    }
    for (const [hid, id] of heldCritters) if (!seen.has(hid)) { if (id != null) liv.fling(id, 0, 4, 0); heldCritters.delete(hid); }
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    // Com a tela escura (jogador olhando para a TV): em aparelhos lentos pausa totalmente (0% CPU/GPU); nos demais ~10 FPS e cede apos toque
    if (dimmed) {
      if (ultraLight && lastDraw > 0) return;
      if (now < inputUntil) return;
      const gap = stepMs > 32 ? 250 : 100;
      if (now - lastDraw < gap) return;
    } else if (ultraLight && now - lastDraw < 32) {
      return; // em celular muito fraco, limita a ~30 FPS mesmo fora da pista para o toque continuar liso
    }
    const t0 = performance.now();
    try { step(now); } catch (e) { running = false; cancelAnimationFrame(raf); if (opts.onError) opts.onError(e); else throw e; return; }
    const dtMs = performance.now() - t0;
    stepMs = stepMs * 0.85 + dtMs * 0.15;
    lastDraw = now;
    // Protecao rapida da main thread: reduz resolucao na hora; se continuar pesado, entra em modo ultra-leve (0 FPS no escuro)
    if (dtMs > 26) {
      if (++slowFrames >= 6 && !autoScaled) {
        autoScaled = true;
        sc.setMaxDpr(0.55);
      } else if (slowFrames >= 14 && stepMs > 42 && !ultraLight) {
        ultraLight = true;
      }
    } else if (slowFrames > 0) slowFrames--;
    frames.push(now);
    if (frames.length > 240) frames.splice(0, 120);
  }

  return {
    setRace,
    /** Acao grande vinda da TV: `c` = {i, simT} enquanto a cena roda; `down` = indices ja derrubados. */
    setBig(c, down = []) {
      if (!bigView) return;
      world.setBigDown(down);
      for (const i of down) if (!(c && c.i === i)) bigView.snapDown(i);
      if (c && (!cine || cine.i !== c.i)) { bigView.start(c.i, c.simT || 0); cine = { i: c.i, real: 0, realD: 0 }; }
      if (!c && !down.length && bigView.list.some((st) => st.t >= 0)) { bigView.rebuild(); cine = null; } // Campo de Provas: reconstruido
    },
    /** Rotas, portas, nivel da agua e hora do dia (Europa), vindos da TV (`routeState` em main.js). */
    setRoutes(m) {
      if (!routes) return;
      const key = JSON.stringify(m); if (key === routesKey) return; routesKey = key;
      routes.apply(m.d.map(Boolean), m.doors, Math.max(m.f, m.f < 0 ? -1 : routes.floodT), m.bk); moodTo = m.k;
    },
    push,
    world: worldMsg,
    // ao aparecer: camera e relogio recomecam atras do carro (escondida, nada andava; antes vinha voando do lugar antigo)
    start() { if (!running) { running = true; last = 0; lastDraw = 0; clock = null; kc.ready = false; raf = requestAnimationFrame(loop); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    /** Modo escuro (jogador na TV): reduz o ritmo do 3D para o toque nunca sofrer atraso; acorda na hora fora da pista/cena. */
    setDimmed(v) { const next = !!v; if (dimmed && !next) { lastDraw = 0; inputUntil = 0; } dimmed = next; },
    get isDimmed() { return dimmed; },
    /** Toque recente no controle: adia o proximo quadro 3D no modo escuro para o evento e a rede rodarem livres. */
    noteInput() { if (dimmed) inputUntil = performance.now() + 80; },
    /** FPS medio dos ultimos `ms` (a partir dos carimbos dos quadros). */
    fps(ms = 1500) {
      const now = performance.now(), recent = frames.filter((t) => now - t <= ms);
      return recent.length > 1 ? ((recent.length - 1) * 1000) / (recent[recent.length - 1] - recent[0]) : 0;
    },
    get lastPacket() { return lastPkt; },
    /** Resolucao interna: 1 = nativa do aparelho limitada a 2x; menor = mais leve. */
    setScale(s) { sc.setMaxDpr(Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * s)); },
    /** Um degrau a menos de detalhe e sombra (a mesma escada da TV); false quando ja esta no minimo. */
    lighter() { return sc.adjustResolution(-1); },
    dispose() {
      running = false; cancelAnimationFrame(raf);
      try { sc.renderer.dispose(); sc.renderer.forceContextLoss?.(); } catch {}
    },
    get renderer() { return sc.renderer; },
    /** Para testes: o espelho da corrida que o celular desenha. */
    get mirror() { return { game, hz, traps }; },
    get cineOn() { return !!cine; },
    get bigState() { return bigView?.list.map((st) => (st.down ? 'down' : st.t >= 0 ? 'arming' : 'ready')); },
  };
}
