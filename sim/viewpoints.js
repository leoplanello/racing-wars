// Pontos bonitos do cenario que a camera da TV procura mostrar quando sobra espaco (1.2.5): construcoes marcantes perto da pista,
// achadas nos objetos do cenario, mais alguns pontos marcados a mao. So leitura; nao muda nenhuma pista.
const KINDS = new Set(['barn', 'silo', 'windmill', 'farmhouse', 'watertower', 'windpump', 'skitower', 'igloo', 'chalet', 'sheriff', 'garage']);
// [fracao da volta, lado (u, + = normal da pista), altura] por pista (vale para V1 e V2: mesmo tracado)
const EXTRA = { water: [[0.53, 48, 16]], mountain: [[0.154, 24, 4]], rio: [[0.9933, 44, 18], [0.3107, 0, 18], [0.8708, 36, 26]],
  europa: [[0.1159, 60, 6], [0.2758, -70, 24], [0.3117, -24, 22], [0.5378, -40, 20], [0.7489, -40, 14], [0.8889, 24, 8]],
  fazenda: [[0.3221, 40, 18], [0.5059, -30, 22], [0.5899, -80, 18], [0.6939, 65, 4]] }; // europa: ponte, catedral, torre, castelo, estacao e navio; fazenda: silos, torre, cooperativa e barragem // rio: Palace, Arcos da Lapa e Cristo
export const VIEW = { near: 25, far: 170, side: 85, group: 90 };

export function viewpoints(track) {
  if (track._views) return track._views;
  const L = track.length, all = [], near = track.newNear();
  for (const c of track.scenery?.colliders || []) {
    if (!KINDS.has(c.kind)) continue;
    track.nearest(c.x, c.z, -1, near);
    if (Math.abs(near.d) <= VIEW.side) all.push({ s: near.s, x: c.x, y: Math.min(8, (c.top || 6) * 0.6), z: c.z });
  }
  for (const [f, side, h] of EXTRA[track.def.id] || []) { const p = track.pointAt(f * L); all.push({ s: f * L, x: p.x + p.nx * side, y: track.elevAt(f * L) + h, z: p.z + p.nz * side }); }
  all.sort((a, b) => a.s - b.s);
  const out = [];
  for (const v of all) if (!out.length || v.s - out[out.length - 1].s > VIEW.group) out.push(v); // um por trecho: a camera nao fica pulando
  return (track._views = out);
}

/** O primeiro ponto bonito a frente do progresso `pr`, ou null. */
export function viewAhead(track, pr) {
  let best = null, bd = VIEW.far;
  for (const v of viewpoints(track)) { const ds = track.wrapS(v.s - pr); if (ds > VIEW.near && ds < bd) { bd = ds; best = v; } }
  return best;
}
