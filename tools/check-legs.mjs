// node tools/check-legs.mjs -- confere se as pernas de cada bicho de render/animals.js entram no corpo.
// Para cada perna (rig 1-6), pega o topo dela e lanca um raio vertical ali contra o corpo (rig 0): o topo da perna precisa
// ficar acima da barriga (dentro do corpo) por pelo menos 2% da altura da perna. Sai com erro se alguma perna ficar solta.
import { register } from 'node:module'; // (aviso de obsoleto do Node 26: inofensivo)
import { pathToFileURL } from 'node:url';

const root = pathToFileURL(process.cwd() + '/').href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) {
  if (s.startsWith('/sim/') || s.startsWith('/shared/')) return next(${JSON.stringify(root)} + s.slice(1), c);
  return next(s, c);
}`));
const { SPECS, animalGeo } = await import('../public/host/render/animals.js');
const THREE = await import('three');

const NAMES = { 1: 'diant. esq', 2: 'diant. dir', 3: 'tras. esq', 4: 'tras. dir', 5: 'ave esq', 6: 'ave dir' };
let bad = 0;
for (const name of Object.keys(SPECS)) {
  for (const lod of ['near', 'far']) {
    const g = animalGeo(name)[lod];
    const geo = g.index ? g.toNonIndexed() : g;
    const pos = geo.getAttribute('position'), rig = geo.getAttribute('rig');
    const body = [];
    for (let i = 0; i < pos.count; i += 3) if (rig.getX(i) === 0) body.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k)));
    const out = [];
    for (const part of [1, 2, 3, 4, 5, 6]) {
      let top = -Infinity;
      for (let i = 0; i < pos.count; i++) if (rig.getX(i) === part) top = Math.max(top, pos.getY(i));
      if (top === -Infinity) continue;
      let x = 0, z = 0, n = 0, bot = Infinity;
      for (let i = 0; i < pos.count; i++) if (rig.getX(i) === part) {
        bot = Math.min(bot, pos.getY(i));
        if (pos.getY(i) > top - 0.04) { x += pos.getX(i); z += pos.getZ(i); n++; }
      }
      x /= n; z /= n;
      const ray = new THREE.Ray(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0)), hit = new THREE.Vector3();
      let low = Infinity;
      for (const [a, b, c] of body) if (ray.intersectTriangle(a, b, c, false, hit)) low = Math.min(low, hit.y);
      const need = (top - bot) * 0.02, gap = low - top; // > -need: o topo da perna nao entra no corpo
      if (low === Infinity) { // pata de lado (tartaruga, lagarto, foca): o pivo dela precisa ficar dentro do corpo
        let k = 0; while (rig.getX(k) !== part) k++;
        const pv = new THREE.Vector3(rig.getY(k), rig.getZ(k), rig.getW(k)), up = new THREE.Ray(pv.clone(), new THREE.Vector3(0, 1, 0)), dn = new THREE.Ray(pv.clone(), new THREE.Vector3(0, -1, 0));
        const inside = body.some(([a, b, c]) => up.intersectTriangle(a, b, c, false, hit)) && body.some(([a, b, c]) => dn.intersectTriangle(a, b, c, false, hit));
        if (!inside) { out.push(`${NAMES[part]} pivo fora do corpo`); bad++; }
      } else if (gap > -need) { out.push(`${NAMES[part]} vao ${gap.toFixed(2)}`); bad++; }
    }
    if (out.length) console.log(name.padEnd(11), lod.padEnd(4), out.join(', '));
  }
}
console.log(bad ? `${bad} pernas soltas` : 'todas as pernas entram no corpo');
process.exitCode = bad ? 1 : 0;
