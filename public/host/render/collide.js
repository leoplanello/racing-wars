// Colisao barata de objetos soltos do render (pedacos de debris, bichos arremessados) contra o que e solido no mapa:
// muros da pista (hardWall: pontes, paredes do canion, pistas fechadas), degraus do relevo (penhasco, parede de rocha)
// e os colisores do cenario (arvores, pedras, casas). Sem isso eles atravessavam paredes.
// Uso: guarde a posicao antes de mover (px, py, pz), mova, e chame bounce(); se bater, volta e ricocheteia.

const REST = 0.35; // fracao da velocidade que volta no ricochete
const CELL = 8; // u: a peca guarda so os objetos ao alcance da celula em que esta (na favela a busca devolve centenas)
const STEP = 1.4; // chao que sobe mais que isso de uma vez conta como parede

const tmp = [];

/**
 * o: { x, y, z, vx, vz, _ti? } ja movido. (px, py, pz): onde estava antes. ground(x, z) = altura do chao.
 * Retorna true se bateu (o volta para a posicao anterior e a velocidade horizontal reflete na normal).
 */
export function bounce(track, o, px, py, pz, ground, radius = 0.3) {
  if (!track) return false;
  let nx = 0, nz = 0;
  // 1) relevo: o chao a frente sobe acima do objeto (encosta do canion, penhasco, plateau)
  // A mesma projeção serve ao relevo e ao muro. O índice acompanha a peça
  // inclusive nos cruzamentos em que há dois pisos na mesma coordenada.
  let nr = null;
  if (track.HW && track.hardWall && track.newNear) {
    nr = o._nr || (o._nr = track.newNear());
    track.nearest(o.x, o.z, o._ti ?? -1, nr);
    o._ti = nr.idx;
  }
  const gNew = ground(o.x, o.z, nr);
  if (gNew > o.y + STEP && gNew > py + STEP * 0.5) {
    nx = px - o.x; nz = pz - o.z;
  }
  // 2) muro da pista: cruzou a borda num trecho com muro
  if (!nx && !nz && nr) {
    const edge = track.HW[nr.idx] + track.verge;
    if (Math.abs(nr.d) < edge + 6) {
      const dPrev = (px - nr.cx) * nr.nx + (pz - nr.cz) * nr.nz;
      const inNow = Math.abs(nr.d) <= edge, inPrev = Math.abs(dPrev) <= edge;
      const side = inPrev ? nr.d : dPrev; // lado do muro que foi cruzado
      if (inNow !== inPrev && track.hardWall(nr.idx, side) && o.y < track.ELEV[nr.idx] + 4) {
        const s = Math.sign(side) || 1;
        nx = inPrev ? -nr.nx * s : nr.nx * s; nz = inPrev ? -nr.nz * s : nr.nz * s;
      }
    }
  }
  // 3) cenario solido (arvores, pedras, casas, postes)
  if (!nx && !nz && track.scenery?.query) {
    const i = Math.floor(o.x / CELL), j = Math.floor(o.z / CELL);
    if (o._qi !== i || o._qj !== j || o._qs !== track.scenery || --o._qn < 0) { // refaz a cada 30 usos: um objeto quebrado pode ter voltado
      const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
      o._qi = i; o._qj = j; o._qs = track.scenery; o._qn = 30;
      o._q = track.scenery.query(o.x, o.z, 2, tmp).filter((c) => Math.hypot(c.x - x, c.z - z) < c.r + radius + CELL * 0.71);
    }
    for (const c of o._q) {
      if (c.dead || (c.top !== undefined && o.y > c.top)) continue;
      const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), r = c.r + radius;
      if (d >= r) continue;
      nx = dx / (d || 1); nz = dz / (d || 1);
      break;
    }
  }
  if (!nx && !nz) return false;
  const l = Math.hypot(nx, nz) || 1;
  nx /= l; nz /= l;
  o.x = px; o.z = pz;
  const vn = o.vx * nx + o.vz * nz;
  if (vn < 0) { o.vx -= (1 + REST) * vn * nx; o.vz -= (1 + REST) * vn * nz; }
  o.vx *= 0.8; o.vz *= 0.8;
  return true;
}
