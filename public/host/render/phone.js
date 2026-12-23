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
import { Traps } from '/sim/traps.js';
import { buildTraps } from './traps.js';
import { FX } from './fx.js';
import testcircuit from '/sim/tracks/testcircuit.js';
import mountain from '/sim/tracks/mountain.js';
import ice from '/sim/tracks/ice.js';
import farm from '/sim/tracks/farm.js';
import water from '/sim/tracks/water.js';
import desert from '/sim/tracks/desert.js';
import { BigView } from './bigactions.js';
import { bigSites } from '/sim/bigactions.js';
import { CINE, cinePose, cineWeight, cineSimDur } from './cine.js';
import lab from '/sim/tracks/lab.js';

const DEFS = { test: testcircuit, mountain, ice, farm, water, desert, lab };
export const phoneTracks = Object.keys(DEFS);
const LERP_MS = 60; // ~1 pacote: chega na pose nova em um intervalo de envio
const emptyItems = () => ({ boxes: [], claws: [], lasers: [], mines: [], missiles: [], mortars: [], oils: [], shocks: [], trails: [] });

export function createPhoneView(canvas) {
  const sc = createScene(canvas, 'high');
  const actors = new Actors(sc.scene, { shadows: sc.shadows });
  const fx = new FX(sc.scene);
  const kc = new KartCamera(), fwd = { x: 0, y: 0, z: 0 };
  const latest = new Map(); // id -> ultimo pacote decodificado
  const pose = new Map(); // id -> carro desenhado (interpolado)
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  let world = null, track = null, game = null, trackId = '', carsKey = '', me = -1;
  let lastPkt = 0, raf = 0, last = 0, running = false;
  // perigos: o celular roda a mesma simulacao (mesma semente, relogio do computador); sem carros, so o visual
  let hz = null, hzSeed = null, traps = null, trapsView = null, hostT = 0, hostAt = 0, lapBest = 0;
  const hzGame = { cars: [], events: [], state: 'RACING', time: 0, kill() {}, explodeCar() {} };
  const frames = []; // duracao dos quadros (ms) para o teste de FPS
  // acao grande: as mesmas estruturas e a mesma cena da TV (render/bigactions.js, render/cine.js)
  let bigView = null, cine = null;
  const cineV = {};

  function setRace(info) {
    if (!DEFS[info.track]) throw new Error('pista sem camera no celular: ' + info.track);
    me = info.me;
    if (info.track !== trackId) {
      if (world) { sc.scene.remove(world.group); sc.forgetWorld?.(world.group); }
      trackId = info.track;
      track = buildTrack(DEFS[trackId]);
      sc.applyTheme(track.theme);
      world = buildWorld(track, 'high');
      sc.scene.add(world.group);
      sc.setWorld(world.group);
      traps = new Traps(track);
      trapsView = null; hzSeed = null;
      bigView = track.def.bigActions?.length ? new BigView(track, world.group, (x, z) => (track.terrain ? track.terrain.heightAt(x, z) : 0)) : null;
      cine = null;
      carsKey = '';
    }
    if (info.seed !== hzSeed) { hzSeed = info.seed; hz = new Hazards(track, info.seed ?? 1); track.hzLive = hz; if (game) game.hazards = hz; }
    const key = JSON.stringify(info.cars);
    if (key !== carsKey) {
      carsKey = key;
      pose.clear();
      const cars = info.cars.map(([id, paint, body]) => {
        const c = { id, color: id, paint, body, x: 0, y: 0, z: 0, h: 0, q: [0, 0, 0, 1], state: 'grid', alive: true, speed: 0, steerSm: 0, boost: 0, freeze: 0, fall: 0, spin: 0, item: null, hidden: false, air: false, near: track.newNear(), vx: 0, vz: 0, progress: 0,
          from: { x: 0, y: 0, z: 0, q: [0, 0, 0, 1] }, t0: 0, has: false };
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
      // parte da pose desenhada agora e chega na nova em LERP_MS
      c.from.x = c.x; c.from.y = c.y; c.from.z = c.z; c.from.q[0] = c.q[0]; c.from.q[1] = c.q[1]; c.from.q[2] = c.q[2]; c.from.q[3] = c.q[3];
      if (!c.has) { c.from.x = s.x; c.from.y = s.y; c.from.z = s.z; c.from.q = s.q.slice(); c.has = true; }
      c.t0 = now;
      c.state = s.state; c.alive = s.alive; c.air = s.air; c.boost = s.boost; c.hidden = s.hidden; c.speed = s.speed; c.steerSm = s.steerSm;
    }
  }

  function step(now) {
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now;
    if (!game) return;
    for (const c of game.cars) {
      const s = latest.get(c.id);
      if (!s || !c.has) continue;
      const k = Math.min(1, (now - c.t0) / LERP_MS);
      c.x = c.from.x + (s.x - c.from.x) * k; c.y = c.from.y + (s.y - c.from.y) * k; c.z = c.from.z + (s.z - c.from.z) * k;
      qa.fromArray(c.from.q); qb.fromArray(s.q); qa.slerp(qb, k);
      c.q[0] = qa.x; c.q[1] = qa.y; c.q[2] = qa.z; c.q[3] = qa.w;
      // rumo a partir da orientacao (a camera de kart segue o rumo)
      // frente do carro = 1a coluna da matriz da orientacao (sim/body.js: qmat)
      c.h = Math.atan2(2 * (qa.x * qa.z - qa.y * qa.w), 1 - 2 * (qa.y * qa.y + qa.z * qa.z));
      c.vx = Math.cos(c.h) * c.speed; c.vz = Math.sin(c.h) * c.speed;
      track.nearest(c.x, c.z, c.near.idx ?? -1, c.near);
      c.progress = c.near.s;
    }
    const mine = pose.get(me);
    if (mine && mine.has) {
      track.kartView = true;
      kc.update(dt, mine, { top: CAR.cruise, track });
      kc.forward(fwd);
      let cam = { x: kc.x, y: kc.vy, z: kc.z };
      if (bigView) {
        const slow = cine && cine.realD <= 0 ? CINE.slow : 1;
        bigView.update(dt * slow, { fx, debris: null });
        if (cine) {
          const st = bigView.list[cine.i], site = bigSites(track)[cine.i];
          cine.real += dt;
          if (st && st.t >= cineSimDur(site)) cine.realD += dt;
          if (cine.realD >= CINE.detour || !site) cine = null;
          else {
            const est = cine.real + Math.max(0, cineSimDur(site) - (st?.t ?? 0)) / CINE.slow + Math.max(0, CINE.detour - cine.realD);
            const w = cineWeight(cine.real, est);
            cinePose(site, st?.t ?? 0, cine.realD, cineV);
            cam = { x: cam.x + (cineV.x - cam.x) * w, y: cam.y + (cineV.y - cam.y) * w, z: cam.z + (cineV.z - cam.z) * w };
            const lx = cineV.lx - cam.x, ly = cineV.ly - cam.y, lz = cineV.lz - cam.z, l = Math.hypot(lx, ly, lz) || 1;
            fwd.x += (lx / l - fwd.x) * w; fwd.y += (ly / l - fwd.y) * w; fwd.z += (lz / l - fwd.z) * w;
          }
        }
      }
      actors.update(game, now / 1000, dt);
      world.update(now / 1000, game.cars);
      if (hz) {
        const t = hostT + Math.min(0.25, (now - hostAt) / 1000);
        if (t < (hz.lastT ?? 0)) hz.update(0, null); // rodada nova
        hz.lapBest = lapBest; hzGame.time = t; hzGame.events.length = 0;
        hz.update(t, hzGame);
        world.hazards?.update(game, now / 1000, fx);
      }
      trapsView?.update(dt, now / 1000);
      fx.update(dt, sc.renderer.domElement.height / (2 * Math.tan((kartFovV(sc.size.w / sc.size.h, 1) * Math.PI) / 360)));
      sc.setSunShadow(true);
      sc.renderViews([{ id: me, rect: { x: 0, y: 0, w: sc.size.w, h: sc.size.h }, fov: kartFovV(sc.size.w / sc.size.h, 1), x: cam.x, y: cam.y, z: cam.z, fx: fwd.x, fy: fwd.y, fz: fwd.z, sunAt: { x: mine.x, y: mine.y || 0, z: mine.z } }]);
    }
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    step(now);
    frames.push(now);
    if (frames.length > 240) frames.splice(0, 120);
  }

  return {
    setRace,
    /** Acao grande vinda da TV: `c` = {i, simT} enquanto a cena roda; `down` = indices ja derrubados. */
    setBig(c, down = []) {
      if (!bigView) return;
      for (const i of down) if (!(c && c.i === i)) bigView.snapDown(i);
      if (c && (!cine || cine.i !== c.i)) { bigView.start(c.i, c.simT || 0); cine = { i: c.i, real: 0, realD: 0 }; }
      if (!c && !down.length && bigView.list.some((st) => st.t >= 0)) { bigView.rebuild(); cine = null; } // Campo de Provas: reconstruido
    },
    push,
    world: worldMsg,
    start() { if (!running) { running = true; last = 0; raf = requestAnimationFrame(loop); } },
    stop() { running = false; cancelAnimationFrame(raf); },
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
