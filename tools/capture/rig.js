// Roteiro de gravacao do teaser (so desenvolvimento). Carregar na pagina aberta com
//   /?debug&capture&seed=N&track=<id>
// via  await import('http://127.0.0.1:8791/rig.js')  -> window.RIG
// Tudo anda por S.tick(1/60): a mesma seed e os mesmos comandos repetem a mesma partida.
// Recarregue a pagina antes de cada RIG.start: uma partida anterior na mesma aba muda a seguinte.
const S = window.__rw, dbg = window.__dbg, sc = window.__sc;
const THREE = sc.THREE;
const DT = 1 / 60;

const R = {
  url: 'http://127.0.0.1:8791',
  tickN: 0, // ticks de 1/60 desde o start (a "posicao" na partida)
  log: [], // eventos do jogo: { t, type, ... }
  fovScale: 1, // 1.45 no retrato (9:16)
  suffix: '', // '-v' no retrato: grava em <tomada>-v/
};
window.RIG = R;

// ---- partida -------------------------------------------------------------------------------
/** Monta 8 bots (dificil, War Cup), inicia a partida e liga a freecam (carros dirigem sozinhos). */
R.start = async ({ bots = 8, cup = 2, diff = 'hard', seed } = {}) => {
  S.bots.clear();
  for (let c = 0; c < bots; c++) S.bots.set(c, { color: c });
  S.cupIdx = cup;
  S.difficulty = diff;
  window.__reseed?.(seed ?? new URLSearchParams(location.search).get('seed'));
  // a parte sincrona do startGame (onde nasce a seed do Game) roda no gerador fixo
  await window.__withSim(() => window.__start());
  dbg.setFree(true);
  dbg.rig = null;
  R.tickN = 0;
  R.log = [];
  const g = S.game;
  // R.drive[id] = (car, steerDoBot) => steer: assume o volante de um carro (para encenar um empurrao)
  R.drive = {};
  const setInput = g.setInput.bind(g);
  g.setInput = (id, steer, fire, rev) => setInput(id, R.drive[id] ? R.drive[id](g.carById(id), steer) : steer, fire, rev);
  const drain = g.drainEvents.bind(g);
  g.drainEvents = () => {
    const ev = drain();
    for (const e of ev) if (!['bump', 'alarm', 'pickup', 'blast', 'sceneryHit', 'countdown'].includes(e.type)) R.log.push({ t: R.tickN, ...e });
    return ev;
  };
  return g.cars.length;
};
R.give = (item) => dbg.pending.push({ type: 'item', item }); // nitro mine missile whomp ice claw laser
R.boom = () => dbg.pending.push({ type: 'killbots' });
R.car = (id) => S.game.carById(id);
R.cars = () => S.game.cars.map((c) => ({ id: c.id, alive: c.alive, x: +c.x.toFixed(1), y: +c.y.toFixed(1), z: +c.z.toFixed(1), air: c.air, item: c.item }));

/** Volante que aponta o carro c para (x, z) (steer +1 aumenta c.h). */
R.aim = (c, x, z, k = 2.5) => { let d = Math.atan2(z - c.z, x - c.x) - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.max(-1, Math.min(1, d * k)); };
/** Volante que segue a pista `ahead` u a frente, na faixa lateral d (para o carro "resistir" a sair). */
R.hold = (c, d = 0, ahead = 14) => { const n = c.near; return R.aim(c, n.cx + n.tx * ahead + n.nx * d, n.cz + n.tz * ahead + n.nz * d); };

/** Avanca n ticks sem gravar (rapido o bastante: o render roda, mas nada sai da pagina). */
R.skip = (n, at = {}, { draw = false } = {}) => {
  const r = sc.renderer, render = r.render;
  if (!draw) r.render = () => {}; // so a simulacao: bem mais rapido para varrer a partida
  try { for (let i = 0; i < n; i++) { at[R.tickN]?.(); S.tick(DT); R.tickN++; } } finally { r.render = render; }
};
/** Versao assincrona de skip (nao trava a aba nem estoura o tempo do javascript_tool). Resultado em RIG.job. */
R.run = (n, at, opts) => {
  R.job = null;
  (async () => { for (let left = n; left > 0; left -= 120) { R.skip(Math.min(120, left), at, opts); await new Promise((ok) => setTimeout(ok, 0)); } R.job = 'done'; })();
  return 'started';
};
/** Avanca ate o tick `t` absoluto. */
R.to = (t, at) => R.skip(Math.max(0, t - R.tickN), at);

/** Resumo do log: eventos interessantes por tick. */
R.events = (types = ['use', 'explode', 'dead', 'laserSwap', 'clawHit', 'whompHit', 'freeze', 'iceBurst']) =>
  R.log.filter((e) => types.includes(e.type)).map((e) => `${e.t} ${e.type} ${e.kind || e.item || ''} car=${e.car ?? ''} ${e.target ?? ''} @${Math.round(e.x ?? e.ax ?? 0)},${Math.round(e.z ?? e.az ?? 0)}`);
/** Carros no ar agora (para achar saltos). */
R.airborne = () => S.game.cars.filter((c) => c.alive && c.air && c.y > 1).map((c) => c.id);
/** Varre n ticks anotando os saltos (quem estava no ar e a que altura). */
R.scanJumps = (n, at) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    R.skip(1, at);
    for (const c of S.game.cars) if (c.alive && c.rampJump) out.push(`${R.tickN} car=${c.id} y=${c.y.toFixed(1)} @${Math.round(c.x)},${Math.round(c.z)}`);
  }
  return out;
};

// ---- camera --------------------------------------------------------------------------------
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Caminho por keyframes: [{pos:[x,y,z], look:[x,y,z]}...], u em 0..1 com easing entre os pontos. */
R.path = (keys, { smooth = true } = {}) => (u) => {
  const n = keys.length - 1;
  const f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), t = smooth ? ease(f - i) : f - i;
  return { pos: lerp3(keys[i].pos, keys[i + 1].pos, t), look: lerp3(keys[i].look, keys[i + 1].look, t), fov: keys[i].fov && lerp(keys[i].fov, keys[i + 1].fov ?? keys[i].fov, t) };
};

/** Segue o carro `id` por tras/lado; back/up/side em unidades, olhando `ahead` a frente. Suavizado. */
R.follow = (id, { back = 9, up = 4, side = 0, ahead = 6, lift = 1, k = 0.15 } = {}) => {
  let p = null, l = null;
  return () => {
    const c = S.game.carById(id);
    const fx = Math.cos(c.h), fz = Math.sin(c.h), nx = -fz, nz = fx;
    const wantP = [c.x - fx * back + nx * side, c.y + up, c.z - fz * back + nz * side];
    const wantL = [c.x + fx * ahead, c.y + lift, c.z + fz * ahead];
    p = p ? lerp3(p, wantP, k) : wantP;
    l = l ? lerp3(l, wantL, k * 1.5) : wantL;
    return { pos: p, look: l };
  };
};

/** Gira em volta de um ponto (ou de um carro, se `id`). */
R.orbit = ({ center, id, r = 20, h = 10, a0 = 0, a1 = Math.PI / 2, lookUp = 0 }) => (u) => {
  const c = id != null ? S.game.carById(id) : null;
  const [cx, cy, cz] = c ? [c.x, c.y, c.z] : center;
  const a = lerp(a0, a1, ease(u));
  return { pos: [cx + Math.cos(a) * r, cy + h, cz + Math.sin(a) * r], look: [cx, cy + lookUp, cz] };
};

const setCam = (v) => {
  dbg.rig = (c) => {
    c.position.set(v.pos[0], v.pos[1], v.pos[2]);
    c.lookAt(v.look[0], v.look[1], v.look[2]);
    const fov = (v.fov || 55) * R.fovScale; // retrato: abre a vertical para caber o mesmo assunto
    if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); }
  };
};

// ---- gravacao ------------------------------------------------------------------------------
const post = (shot, i) => new Promise((ok, fail) => {
  sc.renderer.domElement.toBlob((b) => fetch(`${R.url}/frame?shot=${shot}${R.suffix}&i=${i}`, { method: 'POST', body: b }).then(ok, fail), 'image/png');
});

/**
 * Grava `frames` quadros a 60 fps.
 * - slow=1: 1 tick de 1/60 por quadro (60 fps em tempo real).
 * - slow=0.5: 1 sub-passo fisico de 1/120 por quadro (60 fps em camera lenta real, sem repetir quadros e mantendo a IA em 60 Hz).
 * cam(u, i) -> {pos, look, fov?}. at: { tickAbsoluto: fn } para dar itens/explodir no momento certo.
 * record=false: so posiciona e avanca (para ensaiar a camera).
 */
R.shoot = async ({ shot, frames, cam, slow = 1, at = {}, record = true, from = 0 }) => {
  if (slow !== 1 && slow !== 0.5) throw new Error('slow: so 1 ou 0.5');
  let sent = [];
  if (slow === 1) {
    for (let i = 0; i < frames; i++) {
      at[R.tickN]?.();
      setCam(cam(i / Math.max(1, frames - 1), i));
      S.tick(DT);
      R.tickN++;
      if (record) sent.push(post(shot, from + i));
      if (sent.length >= 6) { await Promise.all(sent); sent = []; }
    }
  } else {
    // camera lenta 0.5x a 60 fps: cada tick de 1/60 vira 2 quadros de 1/120 (um passo fisico DT=1/120 por quadro!)
    for (let i = 0; i < frames; i++) {
      const firstHalf = i % 2 === 0;
      if (firstHalf) at[R.tickN]?.();
      setCam(cam(i / Math.max(1, frames - 1), i));
      S.tick(DT / 2, 1, firstHalf);
      if (!firstHalf) R.tickN++;
      if (record) sent.push(post(shot, from + i));
      if (sent.length >= 6) { await Promise.all(sent); sent = []; }
    }
  }
  await Promise.all(sent);
  return `${shot}: ${frames} quadros`;
};

/** Um quadro parado, para ver o enquadramento (devolve nada; olhe com screenshot). */
// Nao chama tick: os efeitos sorteiam Math.random mesmo com dt 0, e isso mudaria o resto da partida.
R.peek = (v) => { setCam(v); dbg.rig(sc.camera); sc.camera.updateMatrixWorld(); sc.renderer.render(sc.scene, sc.camera); };
R.freeCam = () => { dbg.rig = null; };
