// Tornado (redemoinho do deserto, def.dustDevils). Modelo que gira de verdade:
// - funil em tres cascas com shader proprio: faixas em espiral que correm em volta do eixo (o giro aparece de qualquer
//   angulo), mais grosso nas bordas (parece volume, nao vidro), poeira embaixo e cinza de nuvem em cima, cintura
//   que balanca com o tempo;
// - saia de poeira: bolhas sugadas pelo chao para o pe do funil e subindo em espiral;
// - linhas de vento: riscos claros girando em volta e entrando no funil;
// - nuvem de tempestade no topo girando devagar e detritos (galhos, telhas, feno, tabuas) circulando.
import * as THREE from 'three';

const H = 30;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();

const VERT = /* glsl */`
uniform float uTime, uSway;
varying vec2 vUv;
varying float vEdge;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec3 p = position;
  float h = uv.y;
  p.x += sin(h * 3.0 + uTime * 0.9) * uSway * h;
  p.z += cos(h * 2.3 + uTime * 0.7) * uSway * 0.8 * h;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vEdge = 1.0 - abs(dot(n, normalize(-mvPosition.xyz)));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform float uTime, uSpin, uTwist, uOp, uFade, uBands;
uniform vec3 uDark, uLight, uDust;
varying vec2 vUv;
varying float vEdge;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// ruido de valor que fecha a volta em x (periodo per): sem costura no funil
float vnoise(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
  float a = hash(vec2(x0, i.y)), b = hash(vec2(x1, i.y)), c = hash(vec2(x0, i.y + 1.0)), d = hash(vec2(x1, i.y + 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void main() {
  float h = vUv.y;
  // espiral: a faixa anda em volta com o tempo e sobe torcida
  float u = vUv.x * uBands + h * uTwist - uTime * uSpin;
  float n1 = vnoise(vec2(u, h * 5.0 - uTime * 1.2), uBands);
  float n2 = vnoise(vec2(u * 2.0 + 7.0, h * 13.0 - uTime * 2.2), uBands * 2.0);
  float streak = n1 * 0.65 + n2 * 0.35;
  float bands = smoothstep(0.38, 0.72, streak);
  float a = uOp * (0.18 + 0.82 * bands) * (0.4 + 0.9 * vEdge)
          * smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.86, 1.0, h)) * uFade;
  vec3 col = mix(uDark, uLight, bands * 0.9 + h * 0.15);
  col = mix(uDust, col, smoothstep(0.05, 0.45, h));
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;

function funnelMaterial(o) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uSway: { value: o.sway }, uSpin: { value: o.spin }, uTwist: { value: o.twist }, uOp: { value: o.op },
      uFade: { value: 1 }, uBands: { value: o.bands },
      uDark: { value: new THREE.Color(o.dark) }, uLight: { value: new THREE.Color(o.light) }, uDust: { value: new THREE.Color(o.dust) },
    }]),
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  });
}

// casca do funil: raio cresce devagar embaixo e abre rapido em cima (perfil concavo, nao um cone reto)
function shellGeometry(r0, r1, pw) {
  const g = new THREE.CylinderGeometry(1, 1, H, 40, 18, true);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), h = (y + H / 2) / H, r = r0 + (r1 - r0) * Math.pow(h, pw);
    // cintura torta fixa (o balanco vem do shader)
    pos.setXYZ(i, pos.getX(i) * r + Math.sin(h * 3.2) * 1.4 * h, y + H / 2, pos.getZ(i) * r + Math.cos(h * 2.6) * 1.0 * h);
  }
  g.computeVertexNormals();
  return g;
}

export function windMeshes(group) {
  const funnel = new THREE.Group();
  const shells = [];
  const LAYERS = [
    // r0, r1, perfil, cor escura, clara, poeira, opacidade, faixas, torcao, giro (faixas/s), balanco
    [1.3, 12.5, 1.9, 0x3f362c, 0xa89478, 0x8a6e50, 0.95, 4, 3.2, 0.6, 1.2],
    [2.2, 15.0, 1.7, 0x5e5040, 0xc4ae8e, 0xa08260, 0.62, 6, 4.0, 0.9, 1.6],
    [3.4, 17.5, 1.5, 0x8c7a64, 0xd2c0a2, 0xbca07c, 0.32, 9, 4.2, 1.2, 2.0],
  ];
  for (const [r0, r1, pw, dark, light, dust, op, bands, twist, spin, sway] of LAYERS) {
    const mat = funnelMaterial({ dark, light, dust, op, bands, twist, spin, sway });
    const m = new THREE.Mesh(shellGeometry(r0, r1, pw), mat);
    m.userData.noCull = true;
    // 1.2.0: a camera baixa da TV (e a de kart) entra no funil; dentro ou rente a parede, a casca fica quase
    // transparente para nao tapar a tela. A distancia e medida ate o eixo, no raio do funil na altura da camera.
    m.onBeforeRender = (_r, _s, cam) => {
      const fp = funnel.position, sc = funnel.scale.x || 1;
      const d = Math.hypot(cam.position.x - fp.x, cam.position.z - fp.z);
      const hy = Math.min(1, Math.max(0, (cam.position.y - fp.y) / (H * (funnel.scale.y || 1))));
      const rad = (r0 + (r1 - r0) * Math.pow(hy, pw)) * sc;
      const k = Math.min(1, Math.max(0, (d - rad * 0.8) / (rad * 0.9)));
      mat.uniforms.uFade.value = 0.12 + 0.88 * k * k * (3 - 2 * k);
    };
    funnel.add(m); shells.push(mat);
  }
  // nuvem de tempestade no topo: bolhas lisas achatadas, base escura, girando devagar
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0x7c746b, emissive: 0x3d3731, roughness: 1, transparent: true, opacity: 0.92 });
  const cloud = new THREE.Group();
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + (k % 2) * 0.3, r = 7 + (k % 3) * 4.5;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2 + (k % 4) * 1.1, 2), cloudMat);
    b.position.set(Math.cos(a) * r, H + 0.5 + (k % 3) * 1.2, Math.sin(a) * r); b.scale.set(1.3, 0.42, 1.1);
    b.userData.noCull = true;
    cloud.add(b);
  }
  funnel.add(cloud);
  group.add(funnel);

  // saia de poeira: bolhas sugadas para o pe do funil e subindo em espiral
  const ND = 44;
  const dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshLambertMaterial({ color: 0xc2aa86, transparent: true, opacity: 0.26, depthWrite: false }), ND);
  const dustP = [];
  for (let k = 0; k < ND; k++) dustP.push({ a: Math.random() * 6.28, f: Math.random(), sp: 0.22 + Math.random() * 0.2, r: 0.8 + Math.random() * 0.7 });
  // linhas de vento: riscos finos girando e entrando no funil
  const NW = 30;
  const wind = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xfff6e6, transparent: true, opacity: 0.45, depthWrite: false, fog: true }), NW);
  const windP = [];
  for (let k = 0; k < NW; k++) windP.push({ a: Math.random() * 6.28, f: Math.random(), sp: 0.25 + Math.random() * 0.25, y: 0.5 + Math.random() * 16, len: 2.5 + Math.random() * 3 });
  // detritos circulando
  const N = 30;
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), N);
  const cols = [0x6b4a2c, 0x8b2f22, 0xd6b264, 0x7a5a3a, 0x4f7a32, 0x9a9a9a];
  const parts = [];
  for (let k = 0; k < N; k++) {
    debris.setColorAt(k, new THREE.Color(cols[k % cols.length]));
    parts.push({ a: Math.random() * 6.28, y: 1 + Math.random() * 24, sx: 0.3 + Math.random() * 1.3, sy: 0.12 + Math.random() * 0.25, sz: 0.3 + Math.random() * 0.8, sp: 3 + Math.random() * 4 });
  }
  debris.instanceColor.needsUpdate = true;
  debris.castShadow = true;
  for (const im of [dust, wind, debris]) { im.frustumCulled = false; im.userData.noCull = true; group.add(im); }
  return { funnel, shells, cloud, debris, parts, dust, dustP, wind, windP, H };
}

export function windUpdate(vw, w, t, dt, fx) {
  const s = w.r / 9, hs = w.lift ? 1 : 0.7, dir = Math.sign(w.spin || 1);
  vw.funnel.position.set(w.x, w.y, w.z);
  vw.funnel.scale.set(s, hs, s);
  for (const m of vw.shells) { m.uniforms.uTime.value = t; m.uniforms.uSpin.value = Math.abs(m.uniforms.uSpin.value) * dir; }
  vw.cloud.rotation.y = -dir * t * 0.25;
  // poeira: entra pelo chao (raio 10 -> 3) e sobe girando cada vez mais rapido perto do eixo
  vw.dustP.forEach((p, k) => {
    const f = (p.f + t * p.sp) % 1, r = (10 - 6.8 * Math.sqrt(f)) * s, y = f * f * 9 * hs;
    const a = p.a - dir * (t * 1.6 + f * 5);
    const sz = p.r * (1.2 + 1.9 * Math.sin(Math.PI * Math.min(1, f * 1.15))) * s;
    vw.dust.setMatrixAt(k, M4.compose(P.set(w.x + Math.cos(a) * r, w.y + y + sz * 0.35, w.z + Math.sin(a) * r), Q.identity(), SC.set(sz, sz * 0.6, sz)));
  });
  vw.dust.instanceMatrix.needsUpdate = true;
  // vento: o risco aponta na direcao do giro e encurta ao chegar no funil
  vw.windP.forEach((p, k) => {
    const f = (p.f + t * p.sp) % 1, h = p.y * hs, rIn = (2.2 + h * 0.42) * s, r = rIn + (1 - f) * 9 * s;
    const a = p.a - dir * (t * (1.2 + 3 * f) + f * 3);
    const len = p.len * s * Math.sin(Math.PI * f);
    E.set(-0.12, -a, 0, 'YXZ'); // deitado na tangente do giro, nariz um pouco para cima
    Q.setFromEuler(E);
    vw.wind.setMatrixAt(k, M4.compose(P.set(w.x + Math.cos(a) * r, w.y + h + f * 2, w.z + Math.sin(a) * r), Q, SC.set(0.11, 0.11, Math.max(0.01, len))));
  });
  vw.wind.instanceMatrix.needsUpdate = true;
  vw.parts.forEach((p, k) => {
    const a = p.a - dir * t * p.sp, h = p.y * hs, r = (2 + h * 0.45) * s + Math.sin(t * 2 + k) * 0.6; // mais longe do eixo la em cima
    E.set(t * p.sp * 1.3 + k, t * p.sp + k, t * 2 + k, 'XYZ');
    Q.setFromEuler(E);
    vw.debris.setMatrixAt(k, M4.compose(P.set(w.x + Math.cos(a) * r, w.y + h, w.z + Math.sin(a) * r), Q, SC.set(p.sx, p.sy, p.sz)));
  });
  vw.debris.instanceMatrix.needsUpdate = true;
  vw.acc = (vw.acc || 0) + dt;
  if (fx && vw.acc > 0.12) { vw.acc = 0; const a = Math.random() * 6.28, r = (3 + Math.random() * 6) * s; fx.dust(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, [0.62, 0.52, 0.4], w.y); }
}
