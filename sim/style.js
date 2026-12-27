// Pontos de estilo (1.0.0): 3 pontos no botao especial do celular.
// Enche com: derrapagem longa, pulo (tempo no ar), eliminar alguem com explosao, eliminar alguem empurrando
// para fora da pista, destruicao (objetos, cercas, postes, explosivos) e atropelamentos (pessoas e bichos).
// Cada ganho vira um evento 'style' (placa sobre o carro na TV e no botao do celular).
// 1 ponto = acao pequena (derrubar arvore, explodir algo, abrir atalho); 3 pontos = acao grande (muda o trajeto).

export const STYLE = {
  max: 3,
  drift: { slip: 2, speed: 24, rate: 0.3, min: 0.9 }, // derrapando: 0,3 ponto/s; placa quando dura >= min s
  air: { rate: 0.5, min: 0.5 }, // no ar: 0,5 ponto/s; placa no pouso quando voou >= min s
  kill: 1, // eliminou com explosao (missil, mina, arvore, barril aceso pelo piloto)
  ram: 1, // eliminou empurrando: o rival morre ate `ramWindow` s depois da batida
  ramWindow: 2.5,
  ramMinVn: 6, // batida forte o bastante para contar (velocidade de impacto, u/s)
  destroy: { prop: 0.15, fence: 0.08, explosive: 0.25, scenery: 0.1, blastCap: 0.4 }, // destruicao: objeto, cerca, bomba, poder no cenario
  runover: { person: 0.2, animal: 0.15 }, // atropelamentos: 5 pessoas = 1 ponto; ~7 bichos = 1 ponto
};

// mortes que contam como "empurrou para fora" quando houve batida recente
const RAM_CAUSES = new Set(['fall', 'chasm', 'offroad', 'cut', 'wave', 'lava', 'stuck', 'trap', 'rock', 'mine', 'barrel', 'pump', 'dynamite']);

function add(game, c, amount) {
  if (game.track.def?.noStyle || c.isBot || !(amount > 0)) return 0; // pista sem estilo: ninguem junta ponto; bots nunca juntam nem gastam (1.5.0)
  const before = Math.floor(c.bar || 0);
  c.bar = Math.min(STYLE.max, (c.bar || 0) + amount);
  if (Math.floor(c.bar) > before) game.events.push({ type: 'barUp', car: c.id, bar: Math.floor(c.bar) });
  return amount;
}

function activeCar(game, carId) {
  if (!game || game.state !== 'RACING' || game.frozen || !(carId >= 0)) return null;
  const c = game.carById(carId);
  if (!c || !c.alive || c.state !== 'run' || c.locked) return null;
  return c;
}

/** Destruicao (objeto quebravel, cerca, bomba acesa ou cenario derrubado por poder): soma pontos de estilo. */
export function creditDestruction(game, carId, kind = 'prop', count = 1) {
  const c = activeCar(game, carId);
  if (!c || !(count > 0)) return 0;
  const D = STYLE.destroy;
  const base = D[kind] ?? D.prop;
  const amount = kind === 'scenery' ? Math.min(D.blastCap, base * count) : base * count;
  return add(game, c, amount);
}

/** Atropelamento de pessoa ou bicho: soma pontos de estilo. */
export function creditRunOver(game, carId, isPerson = true) {
  const c = activeCar(game, carId);
  if (!c) return 0;
  return add(game, c, isPerson ? STYLE.runover.person : STYLE.runover.animal);
}

/** Chamado a cada passo da corrida: derrapagem e tempo no ar. */
export function styleTick(game, dt) {
  const D = STYLE.drift, A = STYLE.air;
  for (const c of game.cars) {
    c.bumpT = (c.bumpT ?? 99) + dt;
    if (!c.alive || c.state !== 'run' || c.locked) { c.driftT = 0; c.airT = 0; continue; }
    // no ar: soma enquanto voa; a placa sai no pouso
    if (c.air) {
      c.airT = (c.airT || 0) + dt;
      add(game, c, A.rate * dt);
    } else if (c.airT > 0) {
      if (c.airT >= A.min) {
        c.jumps = (c.jumpGap ?? 99) < 4 ? (c.jumps || 1) + 1 : 1; // pulos seguidos (menos de 4 s entre um e outro)
        game.events.push({ type: 'style', car: c.id, kind: 'air', t: c.airT, combo: c.jumps });
        c.jumpGap = 0;
      }
      c.airT = 0;
    }
    c.jumpGap = (c.jumpGap ?? 99) + dt;
    // derrapagem: so conta no chao e em velocidade
    const drifting = !c.air && (c.slip || 0) > D.slip && c.speed > D.speed;
    if (drifting) {
      c.driftT = (c.driftT || 0) + dt;
      if (c.driftT > 0.3) add(game, c, D.rate * dt);
    } else if (c.driftT > 0) {
      if (c.driftT >= D.min) game.events.push({ type: 'style', car: c.id, kind: 'drift', t: c.driftT });
      c.driftT = 0;
    }
  }
}

/** Batida entre dois carros (sim/car.js collideCars): guarda quem bateu em quem. */
export function noteBump(a, b, vn) {
  if (-vn < STYLE.ramMinVn) return;
  a.bumpBy = b.id; a.bumpT = 0;
  b.bumpBy = a.id; b.bumpT = 0;
}

/** Morte de `car`: credita quem eliminou (explosao do dono ou batida recente). Devolve o id creditado ou -1. */
export function creditKill(game, car, cause, by = -1) {
  let who = by, kind = 'kill';
  car.killedHow = '';
  if (!(who >= 0) || who === car.id) {
    who = -1;
    if (car.bumpBy >= 0 && car.bumpT < STYLE.ramWindow && RAM_CAUSES.has(cause)) { who = car.bumpBy; kind = 'ram'; }
  }
  const k = who >= 0 ? game.carById(who) : null;
  if (!k || k === car) return -1;
  car.killedHow = kind;
  if (k.alive) add(game, k, kind === 'ram' ? STYLE.ram : STYLE.kill);
  game.events.push({ type: 'style', car: k.id, kind, victim: car.id, cause });
  return k.id;
}
