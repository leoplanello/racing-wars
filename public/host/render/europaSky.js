// Europa: céu do entardecer que vira noite (cúpula com sol, nuvens, lua e estrelas) e a água do rio, que sobe na enchente.
// `k` = 0 no pôr do sol, 1 na noite fechada; `level` = nível da água da simulação (sim/routes.js).
import * as THREE from 'three';

const NOISE = `
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.27 + vn(p * 4.1 + 3.7) * 0.15 + vn(p * 8.3) * 0.08; }`;
/** Cores do céu por direção (a água reflete a mesma função). */
const SKY = `
  uniform float k; uniform vec3 sunDir; uniform vec3 moonDir;
  vec3 skyCol(vec3 d) {
    float y = max(d.y, 0.0), a = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0);
    vec3 day = mix(vec3(0.93, 0.42, 0.34), vec3(0.72, 0.25, 0.45), smoothstep(0.02, 0.2, y));
    day = mix(day, vec3(0.26, 0.17, 0.46), smoothstep(0.16, 0.62, y));
    day += vec3(0.9, 0.38, 0.02) * pow(a, 5.0) * exp(-y * 5.5) * 0.75;
    vec3 nig = mix(vec3(0.075, 0.095, 0.24), vec3(0.018, 0.028, 0.1), smoothstep(0.0, 0.5, y));
    nig += vec3(0.10, 0.12, 0.2) * pow(max(dot(d, moonDir), 0.0), 9.0);
    return mix(day, nig, k);
  }`;
export const SUN_DIR = new THREE.Vector3(-0.8, 0.16, -0.62).normalize(), MOON_DIR = new THREE.Vector3(0.12, 0.42, -0.9).normalize();
const shared = { k: { value: 0 }, sunDir: { value: SUN_DIR }, moonDir: { value: MOON_DIR }, t: { value: 0 } };

export function buildSky(parent) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    uniforms: { ...shared, hor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float t; uniform vec3 hor; ${NOISE} ${SKY}
      void main() {
        vec3 d = normalize(vD); vec3 c = skyCol(d); float y = max(d.y, 0.0);
        vec2 q = d.xz / (y + 0.12);                                  // nuvens em faixas, achatadas no horizonte
        float cl = smoothstep(0.46, 0.78, fbm(q * vec2(0.55, 1.5) + vec2(t * 0.004, 0.0))) * smoothstep(0.015, 0.1, y);
        float lit = max(dot(d, sunDir), 0.0);
        vec3 cd = mix(vec3(0.38, 0.2, 0.42), vec3(1.0, 0.5, 0.36), pow(lit, 2.0) + 0.35 * (1.0 - smoothstep(0.05, 0.4, y)));
        vec3 cn = vec3(0.06, 0.07, 0.15) + vec3(0.2, 0.22, 0.3) * pow(max(dot(d, moonDir), 0.0), 14.0);
        c = mix(c, mix(cd, cn, k), cl * 0.72);
        float s = dot(d, sunDir);
        c += (vec3(1.0, 0.82, 0.42) * smoothstep(0.9992, 0.9995, s) + vec3(1.0, 0.45, 0.16) * pow(max(s, 0.0), 90.0) * 0.55) * (1.0 - smoothstep(0.1, 0.6, k)) * (1.0 - cl * 0.5);
        float m = dot(d, moonDir), n = smoothstep(0.35, 0.8, k);
        float crater = 0.82 + 0.25 * vn(d.xy * 90.0);
        c = mix(c, vec3(0.96, 0.95, 0.86) * crater, smoothstep(0.99905, 0.99925, m) * n);
        vec2 g = vec2(atan(d.z, d.x) * 90.0, d.y * 120.0); float st = h2(floor(g));
        c += vec3(0.8, 0.85, 1.0) * step(0.987, st) * smoothstep(0.42, 0.0, length(fract(g) - 0.5)) * (0.5 + 0.5 * sin(t * 2.0 + st * 900.0)) * n * (1.0 - cl) * smoothstep(0.05, 0.3, y);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(hor, gl_FragColor.rgb, smoothstep(0.0, 0.07, d.y)); // emenda com a névoa: mesma cor
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), mat);
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.userData.noCull = true;
  dome.onBeforeRender = (r, scene) => { if (scene.fog) scene.fog.color.getRGB(mat.uniforms.hor.value, THREE.SRGBColorSpace); };
  parent.add(dome);
  return { set k(v) { shared.k.value = v; }, set t(v) { shared.t.value = v; } };
}

/** Uma malha só, na grade do terreno: onde o chão fica mais baixo que a cheia. O nível é um uniforme. */
export function buildWater(track, parent, max) {
  const T = track.terrain, { nx, nz, cell, H } = T, [x0, z0, x1] = T.box, pos = new Float32Array(nx * nz * 3), dep = new Float32Array(nx * nz), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; pos.set([x0 + i * cell, 0, z0 + j * cell], k * 3); dep[k] = -H[k]; }
  const B = 8, flat = (i, j) => { let a = Infinity, b = -Infinity; for (let q = 0; q <= B; q++) for (let p = 0; p <= B; p++) { const h = H[(j + q) * nx + i + p]; a = Math.min(a, h); b = Math.max(b, h); } return b < -8 || b - a < 0.15 ? a : null; }; // chao plano: um bloco de 8 x 8 vira dois triangulos
  for (let j = 0; j < nz - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    if (i + B < nx && j + B < nz && flat(i, j) !== null) { if (flat(i, j) > max + 0.6) continue; const a = j * nx + i, b = a + B, c = a + B * nx, d = c + B; idx.push(a, c, b, b, c, d); continue; }
    for (let y = j; y < Math.min(j + B, nz - 1); y++) for (let x = i; x < Math.min(i + B, nx - 1); x++) { const a = y * nx + x, b = a + 1, c = a + nx, d = c + 1; if (Math.min(H[a], H[b], H[c], H[d]) < max + 0.6) idx.push(a, c, b, b, c, d); }
  }
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { level: { value: -4 }, flow: { value: 0 } }]);
  Object.assign(uniforms, shared);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, uniforms,
    vertexShader: `attribute float aDep; uniform float level; varying float vDep; varying vec3 vW;
      #include <fog_pars_vertex>
      void main() { vec3 p = position; p.y = level; vDep = aDep + level; vW = p; vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float t, level, flow; varying float vDep; varying vec3 vW;
      #include <fog_pars_fragment>
      ${NOISE} ${SKY}
      float wave(vec2 p) { return vn(p * 0.16 + vec2(t * 0.35, t * 0.12)) * 0.6 + vn(p * vec2(0.5, 0.42) + vec2(-t * 0.6, t * 0.4)) * 0.28 + vn(p * 1.5 + vec2(t * 0.9, -t * 0.7)) * 0.12; }
      void main() {
        if (vDep < -0.05) discard;
        vec2 p = vW.xz + vec2(t * flow * 6.0, 0.0);
        float w = wave(p), dx = wave(p + vec2(0.5, 0.0)) - w, dz = wave(p + vec2(0.0, 0.5)) - w;
        vec3 V = normalize(cameraPosition - vW), N = normalize(vec3(-dx * 0.55, 1.0, -dz * 0.55));
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        float fr = 0.1 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 body = mix(mix(vec3(0.04, 0.27, 0.23), vec3(0.012, 0.15, 0.14), smoothstep(0.5, 6.0, vDep)), mix(vec3(0.018, 0.07, 0.12), vec3(0.008, 0.028, 0.06), smoothstep(0.5, 6.0, vDep)), k);
        body = mix(body, mix(vec3(0.22, 0.2, 0.14), vec3(0.05, 0.055, 0.06), k), 0.45 * step(-3.5, level) * (1.0 - smoothstep(4.0, 9.0, vDep)));  // barro na cheia
        body *= 0.82 + 0.4 * w;
        vec3 c = mix(body, skyCol(R) * mix(vec3(0.26, 0.34, 0.44), vec3(0.62, 0.68, 0.8), k), clamp(fr, 0.0, mix(0.5, 0.52, k)));
        float gl = pow(max(dot(R, sunDir), 0.0), 160.0) * smoothstep(0.45, 0.62, w) * 0.6 * (1.0 - k) + pow(max(dot(R, moonDir), 0.0), 220.0) * k * 0.45;
        c += mix(vec3(1.0, 0.5, 0.2), vec3(0.7, 0.75, 0.9), k) * gl;
        // esteira do sol: riscos finos atravessados na direção do poente
        vec2 sh = normalize(sunDir.xz); float az = max(dot(normalize(-V.xz), sh), 0.0);
        float dash = vn(vec2(dot(p, vec2(-sh.y, sh.x)) * 0.22, dot(p, sh) * 1.1) + vec2(t * 0.3, t * 0.9)) * 0.65 + w * 0.35;
        c += vec3(1.0, 0.42, 0.1) * (pow(az, 60.0) + 0.07 * pow(az, 8.0)) * smoothstep(0.56, 0.74, dash) * smoothstep(0.7, 0.1, V.y) * 0.8 * (1.0 - k);
        // luzes do cais: colunas trêmulas que se alongam na direção de quem olha
        float bank = min(abs(vW.z + 58.0), abs(vW.z + 312.0)), col = floor(vW.x / 13.0 + (w - 0.5) * 0.55);
        float on = step(0.32, h2(vec2(col, sign(vW.z + 185.0)))), core = smoothstep(0.5, 0.06, abs(fract(vW.x / 13.0 + (w - 0.5) * 0.55) - 0.5));
        c += vec3(1.0, 0.62, 0.22) * on * core * exp(-bank * 0.034) * smoothstep(0.44, 0.7, w) * (0.2 + 0.5 * k) * step(vW.z, -56.0) * step(-314.0, vW.z);
        float n = vn(p * 1.3), e = vDep + (n - 0.5) * 0.5, foam = smoothstep(-0.02, 0.06, e) * (1.0 - smoothstep(0.1, 0.42, e));
        foam += flow * smoothstep(0.74, 0.9, vn(p * vec2(0.18, 0.7))) * 0.3;
        c = mix(c, mix(vec3(0.95, 0.8, 0.72), vec3(0.4, 0.46, 0.56), k), clamp(foam, 0.0, 1.0) * 0.7);
        gl_FragColor = vec4(c, max(smoothstep(-0.05, 0.7, vDep) * 0.94, foam * 0.7));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const make = (g) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; m.userData.noCull = true; parent.add(m); return m; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDep', new THREE.BufferAttribute(dep, 1)); g.setIndex(idx); make(g);
  for (const [a, b] of [[x0 - 2600, x0], [x1, x1 + 2600]]) { // o rio segue além da caixa do terreno
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([a, 0, -312, a, 0, -58, b, 0, -312, b, 0, -58], 3)); q.setAttribute('aDep', new THREE.Float32BufferAttribute([9, 9, 9, 9], 1)); q.setIndex([0, 1, 2, 2, 1, 3]); make(q);
  }
  return { set level(v) { uniforms.level.value = v; }, set flow(v) { uniforms.flow.value = v; } };
}
