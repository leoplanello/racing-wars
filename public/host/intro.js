// Coordenadas locais: avanço e distância lateral em relação à direção da pista.
// Um corte troca de assunto. Dentro de cada tomada o drone percorre um arco.
const routes = {
  test: [
    ['Ponte velha', .99, 0, 1, 94, 42, -1.25, -.55], // 2.0: fracoes da vila nova (sim/tracks/testcircuit.js)
    ['Feira da vila', [210, -297], 0, 2, 50, 15, -.35, -.1],
    ['Acampamento', [474, -34], 0, 2, 50, 15, -.5, .15],
  ],
  mountain: [
    ['Travessia do desfiladeiro', .813, 0, 1, 100, 40, -1.75, -.94],
    ['Praia no pé da serra', [-536, -300], 0, 2, 70, 24, -.9, -.3],
    ['Acampamento da serra', [488, -650], 0, 1, 26, 8, -.5, .2],
  ],
  water: [
    ['Farol do cabo', .53, 48, 14, 68, 26, 1.5, 2.2, 'tower'],
    ['Orla', .345, 0, 2, 62, 17, -.55, .05],
    ['Vila de pescadores', [-930, -165], 0, 3, 74, 19, .5, .05],
  ],
  ice: [
    ['Teleférico', .036, 0, 11, 43, 12, -.54, .44],
    ['Colônia de pinguins', .09, 0, 1, 17, 5, -.6, .2, 'penguin'],
    ['Vila de gelo', [-668, -188], 0, 3, 44, 12, .5, .1],
  ],
  desert: [
    ['Ponte do cânion', .742, 0, -4, 92, 39, 1.5, .74],
    ['Cavalos selvagens', .15, 0, 2, 28, 9, -1.48, -.72, 'horse'],
    ['Rua principal', .985, 0, 3, 45, 15, -.62, .23],
  ],
  farm: [
    ['Voo sobre os girassóis', .31, 0, 14, 20, 12, -.92, -.3, 'plane'], // 2.0: fracoes da rota nova (sim/tracks/farm.js)
    ['No curral', .932, 0, 1.3, 24, 10, -.76, .16, 'cow'],
    ['Celeiro', [-420, -300], 0, 6, 56, 16, .5, -.1],
  ],
  // tomada por quadros-chave: camera e alvo andam de [x, y, z] ate [x, y, z] (alturas do mundo). Na ordem da volta.
  rio: [
    { label: 'Copacabana Palace', cam: [[-76, 20, -16], [16, 26, -12]], look: [[-30, 16, 36], [-30, 19, 36]], fov: 42 },
    { label: 'Copacabana', cam: [[205, 20, -78], [330, 27, -84]], look: [[520, 14, -40], [820, 34, -70]], fov: 38 },
    { label: 'Arcos da Lapa', cam: [[846, 44, 318], [904, 36, 342]], look: [[878, 16, 452], [882, 17, 452]], fov: 56 },
    { label: 'Favela', cam: [[720, 92, 530], [640, 108, 550]], look: [[610, 72, 660], [550, 92, 710]], fov: 40 },
    { label: 'Baile funk', cam: [[526, 128, 770], [512, 121, 773]], look: [[494, 114, 780], [488, 115, 780]], fov: 38 },
    { label: 'Cristo Redentor', cam: [[-508, 247, 104], [-418, 264, 116]], look: [[-462, 260, 35], [-462, 264, 35]], fov: 50 }, // de frente: a estatua olha para +z, com o mar atras
    { label: 'Largada', cam: [[7, 6, 10], [3, 3.5, 7]], look: [[-14, 3, -5], [-14, 3, -4]], fov: 58, cut: true }, // entre o portico e o grid: o semaforo nao tapa os carros
  ],
  // tomadas presas a um ponto fixo do mapa ([x, z] em vez da fracao da volta); o drone olha da rua mais perto para o ponto
  europa: [
    ['Catedral', [-110, -640], 0, 26, 170, 34, -.45, .05],
    ['Castelo', [592, -828], 0, 20, 110, 30, .6, .1],
    ['Estação Central', [859, -410], 0, 12, 115, 42, .5, .1],
  ],
  fazenda: [
    { label: 'Praça da igreja', cam: [[159, 41, -778], [137, 36, -777]], look: [[106, 18, -842], [100, 20, -842]] }, // para antes do telhado do galpao
    ['Cooperativa', [406, -674], 0, 12, 80, 20, .6, .1],
    ['Barragem', [860, -455], 0, 4, 120, 55, -.6, 0],
  ],
};

// V1: a Ponte e a Farm Jump antigas tem outro tracado (tomadas da 1.2.1); as demais reaproveitam as da V2
Object.assign(routes, {
  'test-v1': [
    ['Ponte de madeira', .055, 0, 1, 94, 42, -1.25, -.55],
    ['À beira da pista', .15, 0, 1.3, 9, 8, -.8, .15, 'tourist'],
    ['Pastagem', .42, 0, 1.1, 10, 9, 4.1, 3.3, 'goat'],
  ],
  'farm-v1': [
    ['Voo sobre os girassóis', .137, 0, 14, 22, 8, .92, .15, 'plane'],
    ['No pasto', .24, 0, 1.3, 24, 10, -.76, .16, 'cow'],
    ['Celeiro', .598, -40, 7, 48, 18, 1.25, 2.08],
  ],
  'mountain-v1': [routes.mountain[0], ['Cabras da serra', .385, 0, 1.1, 11, 6, -.5, .5, 'goat'], routes.mountain[1]], 'water-v1': routes.water, 'ice-v1': routes.ice.map((r) => (r.at(-1) === 'penguin' ? [r[0], .09, 0, 1, 17, 11, -.85, -.55, 'penguin'] : r)), // por cima da cerca da V1
  'desert-v1': routes.desert,
});
export const hasTour = id => !!routes[id];
export const SHOT = 3.2;
const START = ['Largada', 0, 0, 1, 54, 42, -.6, 0]; // a ultima tomada desce ate a camera da corrida (com `cut` a pista tem a sua e corta para a contagem)
for (const id in routes) if (routes[id].at(-1) !== START && !routes[id].at(-1).cut) routes[id] = [...routes[id], START];
export const SHOTS = routes;
const idOf = track => track.def.tour || track.def.id;
export const shots = track => routes[idOf(track)] || [START];
export const duration = track => SHOT * shots(track).length;
export const shotTimes = id => routes[id].map((_, i) => [i * SHOT, SHOT]);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

export function flight(track, elapsed) {
  const list = shots(track), count = list.length, index = Math.min(count - 1, Math.floor(elapsed / SHOT)), last = index === count - 1;
  const t = Math.min(1, elapsed / SHOT - index);
  const u = t * (.65 + t * (1.05 - .7 * t));
  const def = list[index];
  if (def.cam) {
    const eye = mix(...def.cam, u), [x, y, z] = mix(...def.look, u);
    return { index, count, last: last && !def.cut, label: def.label, t, u, x, y, z, eye, fov: def.fov };
  }
  const [label, at, side, lift, range, height, a, b, subject] = def;
  if (Array.isArray(at)) return { index, count, last, label, subject, t, u, ...fixed(track, at, lift, a + (b - a) * u), radius: range * (1.16 - .32 * u), height: height * (1.25 - .53 * u) };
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
  return { index, count, last, label, subject, t, u, x, y, z, s, angle: heading + a + (b - a) * u,
    radius: range * (1.16 - .32 * u), height: height * (1.25 - .53 * u) };
}

/** Tomada num ponto fixo [x, z]: altura do relevo e rumo da rua mais perto para o ponto. */
function fixed(track, [x, z], lift, turn) {
  const near = track.nearest(x, z, -1, track.newNear()), ground = track.terrain?.heightAt(x, z);
  const y = (Number.isFinite(ground) ? ground : track.elevAt(near.s)) + lift;
  const p = track.pointAt(near.s), on = Math.hypot(z - near.cz, x - near.cx) < 3; // ponto na propria rua: vale o rumo dela
  return { x, y, z, s: near.s, angle: (on ? Math.atan2(p.tz, p.tx) : Math.atan2(z - near.cz, x - near.cx)) + turn };
}

function distance(p, x, z) { return ((p.homeX ?? p.x) - x) ** 2 + ((p.homeZ ?? p.z) - z) ** 2; }

export function frameTour(sc, game, shot) {
  const { camera } = sc;
  const { track } = game;
  const { angle, radius, height, u, subject } = shot;
  let { x, y, z } = shot;
  const pack = game.hazards?.movers?.find(g => g.kind === subject);
  const actor = pack?.units[Math.floor(pack.units.length / 2)];
  if (actor) { x = actor.x; y = actor.y + (subject === 'horse' ? 2 : 1); z = actor.z; }
  if (subject === 'plane' && track.tourPlane) ({ x, y, z } = track.tourPlane);
  let [cx, cy, cz] = shot.eye || [x - Math.cos(angle) * radius, y + height, z - Math.sin(angle) * radius];
  // Levanta a câmera em encostas, sem atravessar o terreno entre o drone e o alvo.
  if (!shot.eye) for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    const ground = track.terrain?.heightAt(x + (cx - x) * k, z + (cz - z) * k);
    if (Number.isFinite(ground)) cy = Math.max(cy, y + (ground + 2 * k - y) / k);
  }
  const aim = game.camera;
  sc.frame(aim);
  // A última tomada se alinha com a câmera de jogo, sem alterar a simulação.
  const end = shot.last ? u * u * (3 - 2 * u) : 0;
  const dest = camera.position;
  cx += (dest.x - cx) * end; cy += (dest.y - cy) * end; cz += (dest.z - cz) * end;
  const q = camera.quaternion.clone();
  camera.position.set(cx, cy, cz);
  camera.lookAt(x, y, z);
  camera.quaternion.slerp(q, end);
  camera.fov += ((shot.fov || 48) - camera.fov) * (1 - end);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // pelo mesmo caminho da corrida (preso a grade da sombra): movida direto, a borda das sombras tremia
  sc.aimSun(x + (aim.ax - x) * end, y + (aim.ay - y) * end, z + (aim.az - z) * end);
}
