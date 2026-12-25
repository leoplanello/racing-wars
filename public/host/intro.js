// Coordenadas locais: avanço e distância lateral em relação à direção da pista.
// Um corte troca de assunto. Dentro de cada tomada o drone percorre um arco.
const routes = {
  test: [
    ['Ponte velha', .99, 0, 1, 94, 42, -1.25, -.55], // 2.0: fracoes da vila nova (sim/tracks/testcircuit.js)
    ['Feira na praça', .075, 0, 1.3, 9, 8, -.8, .15, 'townsfolk'],
    ['Pasto das cabras', .447, 0, 1.1, 10, 10, 1, .1, 'goat'],
  ],
  mountain: [
    ['Travessia do desfiladeiro', .813, 0, 1, 110, 48, 1.75, .94],
    ['Cabras da serra', .385, 0, 1.1, 11, 6, -.5, .5, 'goat'],
    ['Mirante da serra', .154, 0, 1.4, 16, 11, -.48, .42, 'tourist'],
  ],
  water: [
    ['Farol do cabo', .53, 48, 14, 68, 26, 1.2, 2.12, 'tower'],
    ['Orla', .335, 0, 1.3, 19, 5, -.6, .26, 'tourist'],
    ['Vila de pescadores', .842, 0, 3, 53, 28, .56, -.36],
  ],
  ice: [
    ['Teleférico', .036, 0, 11, 43, 12, -.54, .44],
    ['Travessia dos pinguins', .165, 0, 1, 16, 6, -.6, .3, 'penguin'],
    ['Vila de gelo', .59, 0, 1.6, 26, 17, .42, -.45, 'igloo'],
  ],
  desert: [
    ['Ponte do cânion', .742, 0, -4, 92, 39, 1.5, .74],
    ['Cavalos selvagens', .15, 0, 2, 28, 9, 1.48, .72, 'horse'],
    ['Rua principal', .985, 0, 3, 45, 15, -.62, .23],
  ],
  city: [
    ['Avenida da largada', .09, 0, 2, 46, 9, -.05, .12],
    ['Dentro da balada', .30, 0, 1.6, 34, 7, -.1, .15],
    ['Trânsito', .62, 0, 1.5, 22, 5, -.12, .12, 'traffic'],
  ],
  farm: [
    ['Voo sobre os girassóis', .31, 0, 14, 22, 8, .92, .15, 'plane'], // 2.0: fracoes da rota nova (sim/tracks/farm.js)
    ['No curral', .932, 0, 1.3, 24, 10, -.76, .16, 'cow'],
    ['Celeiro', .937, -60, 7, 48, 18, 1.25, 2.08],
  ],
  // 4.0: tomadas presas a um ponto fixo do mapa ([x, z] em vez da fracao da volta), longe do que as frentes do Rio e da
  // Fazenda ainda vao mudar; o drone olha da rua mais perto para o ponto
  rio: [
    ['Cristo Redentor', [-462, 35], 0, 62, 64, 4, -1.2, -.5],
    ['Arcos da Lapa', [880, 452], 0, 10, 62, 12, .75, .3],
    ['Copacabana', [250, -70], 0, 2, 60, 20, -1.1, -.5],
  ],
  europa: [
    ['Catedral', [-110, -640], 0, 26, 170, 34, -.45, .05],
    ['Castelo', [592, -828], 0, 20, 110, 30, .6, .1],
    ['Estação Central', [859, -410], 0, 10, 150, 60, -.5, -.1],
  ],
  fazenda: [
    ['Praça da igreja', [120, -842], 0, 4, 64, 16, -.7, -.2],
    ['Cooperativa', [406, -674], 0, 12, 80, 20, .6, .1],
    ['Barragem', [860, -455], 0, 4, 120, 55, -.6, 0],
  ],
};

export const SHOT = 3.2;
export const DURATION = SHOT * 4;
// V1: a Ponte e a Farm Jump antigas tem outro tracado (tomadas da 1.2.1); as demais reaproveitam as da V2
Object.assign(routes, {
  'test-v1': [
    ['Ponte de madeira', .055, 0, 1, 94, 42, -1.25, -.55],
    ['À beira da pista', .15, 0, 1.3, 9, 8, -.8, .15, 'tourist'],
    ['Pastagem', .42, 0, 1.1, 10, 10, 1, .1, 'goat'],
  ],
  'farm-v1': [
    ['Voo sobre os girassóis', .137, 0, 14, 22, 8, .92, .15, 'plane'],
    ['No pasto', .24, 0, 1.3, 24, 10, -.76, .16, 'cow'],
    ['Celeiro', .598, -40, 7, 48, 18, 1.25, 2.08],
  ],
  'mountain-v1': routes.mountain, 'water-v1': routes.water, 'ice-v1': routes.ice, 'desert-v1': routes.desert,
});
export const hasTour = id => !!routes[id];

export function flight(track, elapsed) {
  const index = Math.min(3, Math.floor(elapsed / SHOT));
  const t = Math.min(1, elapsed / SHOT - index);
  const u = t * (.65 + t * (1.05 - .7 * t));
  const [label, at, side, lift, range, height, a, b, subject] = routes[track.def.tour || track.def.id][index] || ['Largada', 0, 0, 1, 54, 42, -.6, 0];
  if (Array.isArray(at)) return { index, label, subject, t, u, ...fixed(track, at, lift, a + (b - a) * u), radius: range * (1.16 - .32 * u), height: height * (1.25 - .53 * u) };
  const s = (at + (subject === 'plane' ? (t - .5) * .018 : 0)) * track.length;
  const p = track.pointAt(s);
  let x = p.x + side * p.nx, z = p.z + side * p.nz;
  let y = (side ? track.groundAt(x, z, p.idx).y : track.elevAt(s)) + lift;
  let heading = Math.atan2(p.tz, p.tx);
  const targets = subject === 'igloo' ? track.scenery?.igloos : track.tourTargets?.[subject];
  if (targets?.length) {
    const pt = targets.reduce((best, q) => distance(q, x, z) < distance(best, x, z) ? q : best);
    x = pt.x; z = pt.z; y = pt.y + lift;
    // Olha do centro da pista para a vila e para o público no mirante.
    // Assim árvores e muros do lado de fora não ficam na frente da lente.
    if (subject === 'igloo' || (track.def.id === 'mountain' && subject === 'tourist')) {
      const near = track.nearest(x, z, -1, track.newNear());
      heading = Math.atan2(z - near.cz, x - near.cx);
    }
  }
  return { index, label, subject, t, u, x, y, z, s, angle: heading + a + (b - a) * u,
    radius: range * (1.16 - .32 * u), height: height * (1.25 - .53 * u) };
}

/** Tomada num ponto fixo [x, z]: altura do relevo e rumo da rua mais perto para o ponto. */
function fixed(track, [x, z], lift, turn) {
  const near = track.nearest(x, z, -1, track.newNear()), ground = track.terrain?.heightAt(x, z);
  const y = (Number.isFinite(ground) ? ground : track.elevAt(near.s)) + lift;
  return { x, y, z, s: near.s, angle: Math.atan2(z - near.cz, x - near.cx) + turn };
}

function distance(p, x, z) { return ((p.homeX ?? p.x) - x) ** 2 + ((p.homeZ ?? p.z) - z) ** 2; }

export function frameTour(sc, game, shot) {
  const { camera, sun } = sc;
  const { track } = game;
  const { angle, radius, height, u, subject } = shot;
  let { x, y, z } = shot;
  const pack = game.hazards?.movers?.find(g => g.kind === subject);
  const actor = pack?.units[Math.floor(pack.units.length / 2)];
  if (actor) { x = actor.x; y = actor.y + (subject === 'horse' ? 2 : 1); z = actor.z; }
  if (subject === 'plane' && track.tourPlane) ({ x, y, z } = track.tourPlane);
  let cx = x - Math.cos(angle) * radius, cz = z - Math.sin(angle) * radius, cy = y + height;
  // Levanta a câmera em encostas, sem atravessar o terreno entre o drone e o alvo.
  for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    const ground = track.terrain?.heightAt(x + (cx - x) * k, z + (cz - z) * k);
    if (Number.isFinite(ground)) cy = Math.max(cy, y + (ground + 2 * k - y) / k);
  }
  const aim = game.camera;
  sc.frame(aim);
  // A última tomada se alinha com a câmera de jogo, sem alterar a simulação.
  const end = shot.index === 3 ? u * u * (3 - 2 * u) : 0;
  const dest = camera.position;
  cx += (dest.x - cx) * end; cy += (dest.y - cy) * end; cz += (dest.z - cz) * end;
  const q = camera.quaternion.clone();
  camera.position.set(cx, cy, cz);
  camera.lookAt(x, y, z);
  camera.quaternion.slerp(q, end);
  camera.fov += (48 - camera.fov) * (1 - end);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  sun.position.x += (x - aim.ax) * (1 - end);
  sun.position.y += (y - aim.ay) * (1 - end);
  sun.position.z += (z - aim.az) * (1 - end);
  sun.target.position.set(x + (aim.ax - x) * end, y + (aim.ay - y) * end, z + (aim.az - z) * end);
  sun.target.updateMatrixWorld();
}
