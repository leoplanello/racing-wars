// As tomadas do teaser (so desenvolvimento). Cada uma pede a pagina recem-carregada em
//   /?debug&capture&seed=<seed>&track=<track>
// e roda com:  const { run } = await import('http://127.0.0.1:8791/shots.js'); await run('<nome>', { vertical })
// Os ticks e as posicoes vieram de varrer as partidas com RIG.events() / RIG.cars().
// centro dos carros vivos (ids), suavizado entre quadros
const pack = (R, ids, k = 0.15) => { let s = null; return () => {
  const cs = ids.map(R.car).filter((c) => c.alive), p = [0, 0, 0];
  for (const c of cs) { p[0] += c.x / cs.length; p[1] += c.y / cs.length; p[2] += c.z / cs.length; }
  return (s = s ? s.map((v, i) => v + (p[i] - v) * k) : p);
}; };

// pato principal (com filhotinhos em fila atras) na Ponte do Rio
const heroDuck = () => {
  let best;
  window.__sc.scene.traverse((o) => {
    if (o.userData?.isDuck && (o.userData.duckIndex === 0 || !best)) best = o;
  });
  return best;
};

export const SHOTS = {
  'mtn-crash': {
    // o carro 5 rebola, perde a direcao e despenca no lago onde a cerca acaba (a cerca e muro: so quebra com explosao)
    track: 'mountain', seed: 1, to: 2366,
    prep: (R) => { R.drive[5] = (c, s) => { const k = R.tickN - 2385; if (k < 0) return s; if (k < 34) return Math.sin(k * 0.32) > 0 ? 1 : -1; return R.hold(c, 30, 6); }; },
    parts: [{ frames: 20 }, { frames: 260, slow: 0.5 }],
    cam: (R) => { let p = null, l = null; return () => { const c = R.car(5), n = c.near;
      const wp = [c.x - n.tx * 13 - n.nx * 4, c.y + 6, c.z - n.tz * 13 - n.nz * 4], wl = [c.x + n.tx * 20 + n.nx * 6, c.y, c.z + n.tz * 20 + n.nz * 6];
      if (c.state !== 'run' && p) return { pos: p, look: l = l.map((v, i) => v + ([c.x, c.y, c.z][i] - v) * 0.08), fov: 60 }; // na queda: para e olha o carro cair
      p = p ? p.map((v, i) => v + (wp[i] - v) * 0.15) : wp; l = l ? l.map((v, i) => v + (wl[i] - v) * 0.15) : wl; return { pos: p, look: l, fov: 60 }; }; },
  },
  'test-boom': {
    // de frente para o pelotao, dentro da ponte: as explosoes de 448 a 510 (mesma partida do test-barrage) vem para a camera
    track: 'test', seed: 1, to: 420, frames: 156, slow: 0.5,
    prep: (R) => { R.give('missile'); R.skip(14); },
    cam: (R) => R.path([{ pos: [182, 3.4, -214], look: [150, 2, -207], fov: 50 }, { pos: [197, 3.0, -213], look: [165, 2, -209], fov: 52 }]),
  },
  'test-ice': {
    // o carro 7, ultimo do pelotao, lanca o gelo no tick 254: o morteiro cai no 299 e congela seis carros
    track: 'test', seed: 1, to: 244, frames: 200, slow: 0.5,
    prep: (R) => { let done = false; R.drive[7] = (c, s) => { if (!done && R.tickN >= 254) { done = true; c.item = 'ice'; c.wantFire = true; } return s; }; },
    cam: (R) => { const f = R.follow(7, { back: 11, up: 5, side: 3, ahead: 34, lift: 0, k: 0.2 }); return f; },
  },
  'test-whomp': {
    // todos recebem whomp no tick 598: as ondas jogam o pelotao para os lados na reta depois da ponte
    track: 'test', seed: 1, to: 598, frames: 168, slow: 0.5,
    prep: (R) => R.give('whomp'),
    cam: (R) => { const c = pack(R, [0, 2, 3, 4, 5, 6, 7], 0.1); return () => { const [x, y, z] = c();
      return { pos: [x + 24, y + 4, z - 4], look: [x - 6, y, z], fov: 52 }; }; },
  },
  'mtn-push': {
    // o carro 7 encosta no 2, que tenta voltar para a estrada, e o empurra para o precipicio (cai no 1186); o 7 segue
    track: 'mountain', seed: 1, to: 1104,
    prep: (R) => { const v = R.car(2); let rel = false;
      R.drive[2] = (c, s) => (R.tickN < 1120 ? s : rel ? -1 : R.hold(c, 4));
      R.drive[7] = (c, s) => { if (R.tickN < 1120) return s; const n = v.near; if (n.d < -2.5 || v.state !== 'run') rel = true;
        return rel ? R.hold(c, 9, 6) : R.aim(c, v.x + n.tx * 3 - n.nx * 3, v.z + n.tz * 3 - n.nz * 3, 4); }; },
    parts: [{ frames: 60 }, { frames: 160, slow: 0.5 }],
    cam: (R) => { const a = R.car(2), b = R.car(7); let s = null; return (u) => {
      const p = [(a.x + b.x) / 2, Math.max(a.y, b.y, 0), (a.z + b.z) / 2]; s = s ? s.map((v, i) => v + (p[i] - v) * 0.12) : p;
      const n = b.near; return { pos: [s[0] - n.tx * 11 + n.nx * 6, s[1] + 5, s[2] - n.tz * 11 + n.nz * 6], look: [s[0] + n.tx * 6 - n.nx * 4, s[1] - 1, s[2] + n.tz * 6 - n.nz * 4], fov: 58 }; }; },
  },
  'test-ducks': {
    // de perto e de lado (3/4 lateral): pato adulto nadando com os 4 filhotinhos em fila atras, vitorias-regias, juncos, ponte e montanhas ao fundo
    track: 'test', seed: 1, to: 470, frames: 180,
    cam: (R) => {
      const d = heroDuck();
      const vert = R.fovScale > 1;
      return (u) => {
        const p = d.position;
        const yaw = -d.rotation.y;
        const fx = Math.cos(yaw), fz = Math.sin(yaw);
        const nx = -fz, nz = fx;
        // camera baixa pelo lado da ponte olhando em 3/4 lateral para a familia inteira, com a margem verde, juncos e montanhas ao fundo
        const sideD = (vert ? 5.8 : 4.6) - 0.5 * u;
        const fwdD = (vert ? 2.6 : 3.2) - 1.4 * u;
        const lookBack = vert ? 1.1 : 2.4;
        return {
          pos: [p.x + nx * sideD + fx * fwdD, 0.25 + 0.1 * Math.sin(u * Math.PI), p.z + nz * sideD + fz * fwdD],
          look: [p.x - fx * lookBack, -0.55, p.z - fz * lookBack],
          fov: 46,
        };
      };
    },
  },
  'mtn-beach': {
    // praia da montanha: mar, ondas, coqueiros, guarda-sois e o pico ao fundo; a camera anda pela agua junto com o pelotao
    track: 'mountain', seed: 1, to: 4750, frames: 190,
    cam: (R) => { const c = pack(R, [0, 1, 3, 4, 5]); return (u) => { const [x, y, z] = c();
      return { pos: [-562, y + 5 - u, z + 48 - 14 * u], look: [x + 2, y + 2, z - 10], fov: 52 }; }; },
  },
  'mtn-open': {
    track: 'mountain', seed: 1, to: 9520, frames: 220,
    // grua: desce sobre a ponte alta acompanhando o pelotao
    cam: (R) => { const ids = [0, 1, 3, 4]; let cx = null; return (u) => {
      const cs = ids.map(R.car), mx = cs.reduce((a, c) => a + c.x, 0) / cs.length, my = cs.reduce((a, c) => a + c.y, 0) / cs.length, mz = -830;
      cx = cx == null ? mx : cx + (mx - cx) * 0.2; const e = u * u * (3 - 2 * u);
      return { pos: [cx - 70 + 45 * e, my + 45 - 37 * e, mz - 45 + 30 * e], look: [cx + 30, my - 1, mz + 3], fov: 55 };
    }; },
  },
  'test-start': {
    track: 'test', seed: 1, to: 140, frames: 150,
    cam: (R) => R.path([{ pos: [8, 2.6, -225], look: [-16, 2.5, -210], fov: 50 }, { pos: [14, 2.2, -224], look: [-4, 2.5, -210], fov: 54 }]),
  },
  'mtn-missile': {
    track: 'mountain', seed: 1, to: 650,
    // segue o carro 6; o missil dele explode dois carros no tick ~716, ja em camera lenta
    parts: [{ frames: 54 }, { frames: 200, slow: 0.5 }],
    cam: (R) => R.follow(6, { back: 10, up: 3.5, side: -1.5, ahead: 14, lift: 0.5, k: 0.25 }),
  },
  'farm-jump': {
    // segunda rampa (sentido +z): cinco carros saltam entre os ticks 2594 e 2634
    track: 'farm', seed: 2, to: 2570, frames: 220, slow: 0.5,
    cam: (R) => R.path([{ pos: [910, 2, 57], look: [930, 4, 27], fov: 58 }, { pos: [914, 2.6, 49], look: [930, 4.5, 45], fov: 58 }]),
  },
  'ice-jump': {
    track: 'ice', seed: 1, to: 3615, frames: 210, slow: 0.5,
    cam: (R) => R.path([{ pos: [158, 2.2, 588], look: [205, 5, 598], fov: 48 }, { pos: [166, 2.8, 590], look: [195, 5.5, 598], fov: 52 }]),
  },
  'ice-claw': {
    track: 'ice', seed: 1, to: 4548, frames: 192, slow: 0.5,
    // gira em volta do carro 4: gelo, garra (4568) e laser (4575)
    cam: (R) => { let s = null; return (u) => {
      const c = R.car(4), p = [c.x, c.y, c.z]; s = s ? s.map((v, i) => v + (p[i] - v) * 0.15) : p;
      const e = u * u * (3 - 2 * u), a = 2.64 + 1.3 - e, r = 17 - 3 * e;
      return { pos: [s[0] + Math.cos(a) * r, s[1] + 5.5 - e, s[2] + Math.sin(a) * r], look: [s[0] - 3, s[1] + 1.5, s[2] + 3], fov: 55 };
    }; },
  },
  'test-barrage': {
    track: 'test', seed: 1, to: 420, frames: 210, slow: 0.5,
    // todos recebem missil no tick 420: cinco explosoes em sequencia
    prep: (R) => { R.give('missile'); R.skip(10); },
    cam: (R) => R.path([{ pos: [100, 11, -222], look: [132, 1, -209], fov: 55 }, { pos: [166, 9, -223], look: [196, 1, -210], fov: 55 }], { smooth: false }),
  },
};

export async function run(name, { vertical = false } = {}) {
  const s = SHOTS[name];
  const R = window.RIG || (await import(`http://127.0.0.1:8791/rig.js?${Date.now()}`), window.RIG);
  const q = new URLSearchParams(location.search);
  if (q.get('track') !== s.track || q.get('seed') !== String(s.seed)) throw new Error(`abra /?debug&capture&seed=${s.seed}&track=${s.track}`);
  R.fovScale = vertical ? 1.45 : 1;
  R.suffix = vertical ? '-v' : '';
  await R.start();
  R.to(s.to);
  s.prep?.(R);
  const cam = s.cam(R);
  const parts = s.parts || [{ frames: s.frames, slow: s.slow }];
  let from = 0;
  for (const p of parts) { await R.shoot({ shot: name, frames: p.frames, slow: p.slow ?? 1, cam, from }); from += p.frames; }
  return `${name}${R.suffix}: ${from} quadros`;
}
