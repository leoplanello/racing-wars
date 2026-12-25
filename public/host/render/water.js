// Material de agua compartilhado (terreno e rio da Ponte). Uma textura so guarda a ondulacao (RG = inclinacao, B = altura,
// A = cristas finas) e e lida em tres escalas: vaga, onda e encrespado. Dela saem o relevo (normal), o reflexo do ceu, que
// cresce no rasante (fresnel), o brilho do sol nas cristas, o desenho de luz no fundo raso e a espuma que avanca ate a margem.
// Com `depth` o atributo `aDepth` (nivel da agua - altura do fundo) e interpolado por fragmento: a margem acompanha a isolinha
// da profundidade (curva), nao a grade da malha. O horizonte refletido e a cor da nevoa da pista; o zenite e o uniforme uZenith.
import * as THREE from 'three';

const NL = String.fromCharCode(10);
let waves = null;

/** 256 x 256, repete sem emenda: soma de ondas com numero inteiro de ciclos, com a inclinacao calculada na mesma conta. */
function waveTexture() {
  if (waves) return waves;
  const S = 256, data = new Uint8Array(S * S * 4), list = [];
  let seed = 83;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2, f = 2 + (i / 22) * 11;
    list.push([Math.round(Math.cos(a) * f) || 1, Math.round(Math.sin(a) * f) || 1, rng() * 6.283, 1 / (0.6 + f * 0.35)]);
  }
  const tot = list.reduce((s, w) => s + w[3], 0), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let h = 0, dx = 0, dz = 0;
    for (const [fx, fz, ph, am] of list) {
      const t = ((fx * x + fz * y) / S) * 6.28318 + ph;
      h += Math.sin(t) * am; dx += Math.cos(t) * am * fx; dz += Math.cos(t) * am * fz;
    }
    h /= tot; dx /= tot; dz /= tot;
    const o = (y * S + x) * 4;
    data[o] = byte(0.5 + dx * 0.16); data[o + 1] = byte(0.5 + dz * 0.16); data[o + 2] = byte(0.5 + h * 0.9);
    data[o + 3] = byte(Math.pow(Math.max(0, 1 - Math.abs(h) * 3.2), 3));
  }
  waves = new THREE.DataTexture(data, S, S);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.magFilter = THREE.LinearFilter; waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.generateMipmaps = true; waves.anisotropy = 4; waves.needsUpdate = true;
  return waves;
}

/** Acude da Fazenda: azul-escuro, como no estudo. */
export const LAKE = [0.5, 0.5, 0.72];
export function makeWaterMaterial({ depth = true, flat = 3, zenith = 0x3f86d6, tone = [1, 1, 1] } = {}) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0, transparent: true, depthWrite: false });
  const uTime = { value: 0 }, uZenith = { value: new THREE.Color(zenith) };
  mat.userData.uTime = uTime;
  mat.userData.uZenith = uZenith;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime, uZenith, uTone: { value: new THREE.Vector3(...tone) }, uWaves: { value: waveTexture() } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', ['#include <common>', depth ? 'attribute float aDepth;' : '', 'varying float vDepth;', 'varying vec3 vWat;'].join(NL))
      .replace('#include <begin_vertex>', ['#include <begin_vertex>', depth ? 'vDepth = aDepth;' : `vDepth = ${flat.toFixed(2)};`, 'vWat = ( modelMatrix * vec4( position, 1.0 ) ).xyz;'].join(NL));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'uniform float uTime;', 'uniform vec3 uZenith;', 'uniform vec3 uTone;', 'uniform sampler2D uWaves;', 'varying float vDepth;', 'varying vec3 vWat;', 'vec3 watN; float watFoam;'].join(NL))
      .replace('#include <map_fragment>', [
        'float wd = vDepth, wDist = length( cameraPosition - vWat );',
        'vec4 w1 = texture2D( uWaves, vWat.xz * 0.0085 + vec2( uTime * 0.006, uTime * 0.004 ) );',
        'vec4 w2 = texture2D( uWaves, vWat.zx * vec2( 0.027, -0.027 ) + vec2( -uTime * 0.013, uTime * 0.009 ) );',
        'vec4 w3 = texture2D( uWaves, vWat.xz * 0.083 + vec2( uTime * 0.03, -uTime * 0.022 ) );',
        'float wNear = exp( -wDist * 0.006 ), wh = w1.b * 0.5 + w2.b * 0.33 + w3.b * 0.17;',
        // w2 le a textura girada: a inclinacao gira junto
        'vec2 wSlope = ( w1.rg - 0.5 ) * mix( 0.12, 0.5, smoothstep( 1.5, 7.0, wd ) ) + vec2( 0.5 - w2.g, w2.r - 0.5 ) * 0.6 + ( w3.rg - 0.5 ) * 0.55 * wNear;',
        'wSlope *= mix( 0.3, 1.0, smoothstep( 0.0, 6.0, wd ) );', // no raso a agua acalma
        'watN = normalize( vec3( -wSlope.x, 1.0, -wSlope.y ) );',
        'float wk = smoothstep( 0.1, 8.0, wd );',
        'vec3 wcol = mix( vec3( 0.1, 0.46, 0.43 ), vec3( 0.008, 0.115, 0.27 ), wk );',
        'wcol *= 0.62 + 0.85 * wh;',
        'wcol += vec3( 0.02, 0.16, 0.14 ) * smoothstep( 0.56, 0.78, wh ) * ( 1.0 - 0.6 * wk );', // luz atravessando a crista
        'wcol += vec3( 0.3, 0.42, 0.34 ) * w3.a * w2.a * ( 1.0 - smoothstep( 0.4, 3.2, wd ) ) * wNear;', // desenho de luz no fundo raso
        // espuma: beirada viva, duas linhas que avancam do fundo para a margem e carneirinhos nas cristas
        'wcol *= uTone;', // cor propria da pista (acude escuro da Fazenda)
        'float we = wd + ( w3.b - 0.5 ) * 0.55 + ( w2.b - 0.5 ) * 0.35;',
        'float wEdge = smoothstep( 0.0, 0.08, we ) * ( 1.0 - smoothstep( 0.16, 0.5, we ) );',
        'float wRoll = fract( we * 0.42 + uTime * 0.11 + ( w1.b - 0.5 ) * 0.6 );',
        'float wLine = smoothstep( 0.72, 0.94, wRoll ) * ( 1.0 - smoothstep( 0.94, 1.0, wRoll ) ) * smoothstep( 0.25, 0.6, we ) * ( 1.0 - smoothstep( 0.9, 1.6, we ) );',
        'float wCap = smoothstep( 0.64, 0.74, wh ) * smoothstep( 0.35, 0.7, w3.a + w3.b * 0.4 ) * smoothstep( 2.0, 5.0, wd );',
        'watFoam = clamp( wEdge * 0.85 + wLine * ( 0.45 + 0.55 * w3.a ) + wCap * 0.5, 0.0, 1.0 );',
        'diffuseColor.rgb = mix( wcol, vec3( 0.9, 0.95, 0.97 ), watFoam );',
        'diffuseColor.a = max( smoothstep( -0.05, 1.0, wd ) * 0.93, watFoam * 0.85 );',
      ].join(NL))
      .replace('#include <roughnessmap_fragment>', ['#include <roughnessmap_fragment>', 'roughnessFactor = mix( 0.13 + 0.2 * ( 1.0 - wNear ), 0.9, watFoam );'].join(NL))
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( watN, 0.0 ) ).xyz );')
      .replace('#include <opaque_fragment>', [
        'vec3 watV = normalize( cameraPosition - vWat ), watR = reflect( -watV, watN );',
        'float watF = ( 0.02 + 0.98 * pow( 1.0 - max( dot( watN, watV ), 0.0 ), 5.0 ) ) * ( 1.0 - watFoam );',
        // ao longe cada pixel junta muitas ondas viradas para quem olha: refletem o ceu mais alto e menos do horizonte
        '#ifdef USE_FOG', 'vec3 watSky = mix( fogColor, uZenith, smoothstep( -0.3, 0.42, abs( watR.y ) ) );', '#else', 'vec3 watSky = uZenith;', '#endif',
        'outgoingLight = mix( outgoingLight, watSky, min( watF, 0.46 ) );',
        'float watA = min( watF, 0.46 ) * smoothstep( 0.0, 0.4, wd );',
        '#ifdef USE_COLOR_ALPHA', 'watA *= vColor.a;', '#endif', // sobre o tunel submarino a agua continua transparente, para ver os carros
        'diffuseColor.a = max( diffuseColor.a, watA );',
        '#include <opaque_fragment>',
      ].join(NL));
  };
  mat.customProgramCacheKey = () => (depth ? 'water2-depth' : 'water2-flat');
  return mat;
}
