// Soma um perfil de CPU do Chrome (.cpuprofile) por sistema do jogo, em ms por quadro.
// Cada amostra vai para o arquivo do jogo mais perto da folha; o trabalho do Three chamado pelo render da cena vira
// sombra, projecao (lista do que desenhar), matrizes ou desenho (chamadas/programas). Uso por perf-cam (PROF=1) ou
// node tools/prof-sys.mjs arquivo.cpuprofile [quadros]
import fs from 'node:fs';

const SYS = [ // [sistema, teste no nome do arquivo do jogo]
  ['simulação: bots', (f) => f === 'sim/ai.js'],
  ['simulação: carros', (f) => /^sim\/(car|body|draft|kartshow|style)\.js$/.test(f)],
  ['simulação: pista/mapa', (f) => /^sim\/(track|maptrack|mapworld|terrain|scenery|farm|streetkit)\.js$/.test(f)],
  ['simulação: resto', (f) => f.startsWith('sim/') || f.startsWith('shared/')],
  ['bichos/pessoas', (f) => /render\/(critters|people|animals|wildlife)\.js$/.test(f)],
  ['culler', (f) => /render\/cull\.js$/.test(f)],
  ['partículas/destroços', (f) => /render\/(fx|debris)\.js$/.test(f)],
  ['carros (render)', (f) => /render\/(cars|models)\.js$/.test(f)],
  ['cenário animado', (f) => /render\/(hazards|movers|water|traps|bigactions|props|structures|sections|setpieces|world|details|tiles|snow|farm|desert|city|club|coast|districts|terrain|lab|volcano)\.js$/.test(f)],
  ['câmera', (f) => /^sim\/camera\.js$|render\/(cine|phone)\.js$/.test(f)],
  ['som', (f) => /host\/(audio|motors)\.js$/.test(f)],
  ['envio p/ celulares', (f) => /host\/net\.js$|shared\/protocol\.js$/.test(f)],
  ['HUD/mural', (f) => /host\/(ui|feed|intro)\.js$/.test(f)],
  ['laço principal', (f) => /host\/main\.js$/.test(f)],
];
const THREE_SPLIT = [ // dentro do render do Three, pela funcao mais externa que bater
  ['Three: sombras', (fn, line) => fn.includes('WebGLShadowMap') || (fn === 'render' && line >= 9086 && line < 9400)],
  ['Three: matrizes', (fn) => /updateMatrixWorld|updateWorldMatrix|updateMatrix$/.test(fn)],
  ['Three: projeção', (fn) => fn === 'projectObject'],
  ['Three: desenho', (fn) => /renderScene|renderObjects|renderObject$|renderBufferDirect|renderTransmissionPass/.test(fn)],
];

export function bySystem(profile, frames) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const file = (u) => { const m = u.match(/\/(?:_v\/\d+\/)?((?:public\/)?(?:host|sim|shared|pad)\/.*?\.js|(?:sim|shared)\/.*?\.js)(?:\?|$)/); return m ? m[1].replace(/^public\//, '') : null; };
  const isThree = (u) => /three\.(module|core)\.js/.test(u);
  const cat = new Map();
  const memo = new Map();
  const classify = (id) => {
    if (memo.has(id)) return memo.get(id);
    const leaf = nodes.get(id).callFrame;
    let out;
    if (leaf.functionName === '(garbage collector)') out = 'coleta de lixo (GC)';
    else if (leaf.functionName === '(idle)') out = null;
    else if (leaf.functionName === '(program)') out = 'navegador (fora do JS)';
    else {
      let threeOuter = null; // chamada do Three mais externa que bate num corte, entre a folha e o primeiro arquivo do jogo
      for (let p = id; p != null; p = parent.get(p)) {
        const cf = nodes.get(p).callFrame;
        const f = file(cf.url || '');
        if (f) {
          if (threeOuter) { out = threeOuter; break; }
          out = (SYS.find(([, t]) => t(f)) || [f])[0];
          if (/render\/scene\.js$/.test(f)) out = 'Three: resto do render';
          break;
        }
        if (isThree(cf.url || '')) { const s = THREE_SPLIT.find(([, t]) => t(cf.functionName, cf.lineNumber + 1)); if (s) threeOuter = s[0]; }
      }
      out ??= threeOuter || 'outros (navegador/eventos)';
    }
    memo.set(id, out);
    return out;
  };
  const { samples, timeDeltas } = profile;
  for (let i = 0; i < samples.length; i++) {
    const c = classify(samples[i]);
    if (c) cat.set(c, (cat.get(c) || 0) + (timeDeltas[i + 1] ?? timeDeltas[i]) / 1000);
  }
  return [...cat].sort((a, b) => b[1] - a[1]).map(([k, ms]) => [k, +(ms / frames).toFixed(2)]);
}

if (process.argv[1]?.endsWith('prof-sys.mjs')) {
  const [f, frames = 1] = process.argv.slice(2);
  for (const [k, v] of bySystem(JSON.parse(fs.readFileSync(f, 'utf8')), Number(frames))) console.log(v.toFixed(2).padStart(7), k);
}
