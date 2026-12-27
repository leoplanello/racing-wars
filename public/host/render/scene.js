import * as THREE from 'three';
import { CAMERA } from '/sim/camera.js';
import { skyTexture } from './textures.js';
import { DETAIL } from './tiles.js';
import { setCarEnv } from './models.js';
import { Batcher } from './batch.js';
import { Culler } from './cull.js';

const KART_FAR = 560; // alcance da camera de kart na tela dividida (u)

// Sombra: o Three desenha tudo que projeta sombra com um unico MeshDepthMaterial. Alternar entre malha comum, instancias
// e instancias com cor troca o programa dele a cada desenho (getParameters + chave do shader, ~20 vezes por quadro, caro
// na CPU de TV e celular). Cada variante de instancias ganha um material de profundidade fixo; o programa e o mesmo
// (a chave nao depende do material), entao nada recompila. Quem precisa do recorte (alphaTest com textura,
// deslocamento, planos de corte) segue no caminho do Three, que ja guarda uma copia por material.
const FAR = 1400; // plano de corte da camera da TV (u)
const FOG_END = FAR - 60; // a nevoa fecha antes do corte: nada some de repente no horizonte

/**
 * Ceu preso ao mundo (equirretangular): a cor do horizonte fica sempre na linha do horizonte, seja qual for a inclinacao
 * da camera, e e a mesma cor da nevoa; abaixo do horizonte tambem, para o que sai da nevoa sumir sem marca. Veus claros
 * perto do horizonte, como no degrade antigo. Desenhado uma vez por pista.
 */
function worldSky([top, mid, hor]) {
  const W = 1024, H = 512, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), y0 = H / 2, deg = H / 180; // linha 0 = zenite, H/2 = horizonte
  const gr = g.createLinearGradient(0, 0, 0, y0);
  gr.addColorStop(0, top); gr.addColorStop(1 - 50 / 90, top); gr.addColorStop(1 - 16 / 90, mid); gr.addColorStop(1, hor);
  g.fillStyle = gr; g.fillRect(0, 0, W, y0);
  g.fillStyle = hor; g.fillRect(0, y0, W, H - y0);
  // veu de luz baixo (some ate ~8 graus) e riscos finos de neblina, repetidos nas emendas da textura
  const glow = g.createLinearGradient(0, y0 - 9 * deg, 0, y0);
  glow.addColorStop(0, 'rgba(255,255,255,0)'); glow.addColorStop(1, 'rgba(255,255,255,0.18)');
  g.fillStyle = glow; g.fillRect(0, y0 - 9 * deg, W, 9 * deg);
  let s = 54;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = hor;
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W, y = y0 - (1.5 + rnd() * 12) * deg, rx = 30 + rnd() * 140, ry = 0.6 + rnd() * 2;
    g.globalAlpha = 0.04 + rnd() * 0.08;
    for (const dx of [-W, 0, W]) { g.beginPath(); g.ellipse(x + dx, y, rx, ry, 0, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Perspectiva aerea (1.2.1): a nevoa linear dava ao longe a mesma cor e contraste do perto, com corte seco no horizonte.
// Agora ela cresce em exponencial quadrada, e mais densa abaixo da camera (vales e chao distante) que acima (cumes, que
// ficam como silhuetas mais claras). Fecha de vez em fog.far, onde o Culler corta. Vale para todo shader com o trecho
// de nevoa do Three; a altura sai da propria matriz de vista (vale tambem para sprites e shaders proprios).
// luz pontual apagada ou fora do alcance (o clarao das explosoes, quase sempre): a conta dela dava zero em cada pixel
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/(getPointLightInfo\([\s\S]*?)(RE_Direct\()/, '$1if ( directLight.visible ) $2');
// Sombra ate o horizonte: com uma segunda luz de sombra (`farSun`, sem brilho), o mapa dela, fixo e do cenario parado, vale onde o do
// pelotao acaba, com uma passagem suave entre os dois. Uma leitura so por pixel distante; a conta de luz dela e pulada.
// As duas luzes tem a mesma direcao, entao a coordenada no mapa longe e a do perto com escala e deslocamento (`linkFar`), que viajam nos
// campos que essa luz nao usa (cor; intensity, normalBias e radius da sombra): nada a mais por vertice nem entre vertice e pixel.
{
  const near = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
  const line = `directLight.color *= ( directLight.visible && receiveShadow ) ? ${near} : 1.0;`, lit = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const [head, tail] = THREE.ShaderChunk.lights_fragment_begin.split('DirectionalLight directionalLight;');
  if (!tail?.includes(line) || !tail.includes(lit)) throw new Error('lights_fragment_begin mudou: rever a sombra de longe');
  THREE.ShaderChunk.lights_fragment_begin = head + 'DirectionalLight directionalLight;' + tail.replace(line, `
		#if NUM_DIR_LIGHT_SHADOWS == 2
			#if UNROLLED_LOOP_INDEX == 0
			if ( receiveShadow ) {
				vec2 farE = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 );
				float farK = smoothstep( 0.42, 0.495, max( farE.x, farE.y ) ), sunLit = 1.0;
				if ( farK < 1.0 ) sunLit = ${near};
				if ( farK > 0.0 ) {
					vec3 farC = vDirectionalShadowCoord[ 0 ].xyz * directionalLights[ 1 ].color + vec3( directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowNormalBias, directionalLightShadows[ 1 ].shadowRadius );
					bool farIn = all( greaterThan( farC, vec3( 0.0 ) ) ) && all( lessThan( farC, vec3( 1.0 ) ) );
					float farLit = farIn ? texture( directionalShadowMap[ 1 ], farC ) : 1.0;
					sunLit = mix( sunLit, mix( 1.0, farLit, directionalLightShadow.shadowIntensity ), farK );
				}
				directLight.color *= sunLit;
			}
			#endif
		#else
			${line}
		#endif`).replace(lit, `
		#if NUM_DIR_LIGHT_SHADOWS != 2 || UNROLLED_LOOP_INDEX != 1
		${lit}
		#endif`);
  for (const k of ['shadowmap_pars_vertex', 'shadowmap_pars_fragment']) THREE.ShaderChunk[k] = THREE.ShaderChunk[k].replace('vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ]', 'vDirectionalShadowCoord[ 1 ]');
  THREE.ShaderChunk.shadowmask_pars_fragment = THREE.ShaderChunk.shadowmask_pars_fragment.replace('vDirectionalShadowCoord[ i ]', 'vDirectionalShadowCoord[ 0 ]');
  THREE.ShaderChunk.shadowmap_vertex = THREE.ShaderChunk.shadowmap_vertex.replace('i < NUM_DIR_LIGHT_SHADOWS', 'i < 1');
}
// O ACES escurece e desbota: as cores voltam a ficar vivas depois dele (ceu e nevoa saem sem tone mapping e nao mudam)
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/(color = ACESOutputMat \* color;)/, '$1\n\tcolor = mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.06 );');
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying float vFogH;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogH = ( mvPosition.xyz * mat3( viewMatrix ) ).y;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying float vFogH;');
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogK = ( vFogDepth / fogNear ) * ( 0.75 + 0.45 * smoothstep( -30.0, 60.0, - vFogH ) );
		float fogFactor = max( 1.0 - exp( - fogK * fogK ), smoothstep( fogFar * 0.8, fogFar, vFogDepth ) );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

// Acabamento por tipo de mapa: exposicao, luz do ceu (clareia a sombra), quanto o sol esquenta e forca dos raios de sol na nevoa
const LOOK = {
  farm: { exp: 1.28, sky: 1.15, warm: 0.4, rays: 0 }, // sem raios: custavam 1 FPS e o trecho mais pesado ja esta em 50
  mountain: { exp: 1.12, sky: 1.15, warm: 0.3, rays: 0.05 },
  desert: { exp: 1.08, sky: 1.05, warm: 0.15, rays: 0.03 },
  coast: { exp: 1.06, sky: 1.05, warm: 0.2, rays: 0.025 },
  snow: { exp: 1.06, sky: 0.9, warm: 0.5, rays: 0.02 },
  rio: { exp: 1.12, sky: 1.15, warm: 0.3, rays: 0 }, // sem raios: no alto do Cristo eles flutuavam sobre o mar
};
const COOL_SKY = new THREE.Color(0x9ab8ff), WARM_SUN = new THREE.Color(0xffc98a), SUN_EL = (35 * Math.PI) / 180;

// um material de profundidade por tipo de malha e por lado: com um so para todas, o Three troca o lado dele no meio do quadro e o
// shader da variante so compilava por acaso, no meio da corrida (~80 ms)
const DEPTH = {}, depthFor = (k) => (DEPTH[k] ||= new THREE.MeshDepthMaterial());
const ownDepth = (m) => Array.isArray(m) || !m || (m.alphaTest > 0 && (m.map || m.alphaMap)) || (m.displacementMap && m.displacementScale !== 0) || m.alphaToCoverage || m.clippingPlanes?.length;
if (!Object.getOwnPropertyDescriptor(THREE.Mesh.prototype, 'customDepthMaterial')) {
  Object.defineProperty(THREE.Mesh.prototype, 'customDepthMaterial', {
    configurable: true,
    get() { return this._depth !== undefined ? this._depth : this.isSkinnedMesh || this.isBatchedMesh || this.morphTexture || this.geometry?.morphAttributes.position || ownDepth(this.material) ? undefined
      : depthFor((this.isInstancedMesh ? (this.instanceColor ? 'C' : 'I') : 'M') + (this.material.shadowSide ?? this.material.side)); },
    set(v) { this._depth = v; }, // o construtor do Object3D grava undefined aqui: fica no automatico
  });
}

/**
 * Um material usado ao mesmo tempo por malhas com e sem instancias (ou instancias com e sem cor propria) faz o Three
 * trocar de programa a cada desenho e refazer a chave do shader: caro em CPU fraca (celular, TV). Cada variante
 * minoritaria ganha uma copia propria. Materiais com shader customizado ou uniforms em userData ficam como estao
 * (a copia perderia o onBeforeCompile e as referencias). Devolve as copias, para descartar com o mundo.
 */
export function splitSharedMaterials(root) {
  const uses = new Map();
  const variant = (o) => (o.isInstancedMesh ? (o.instanceColor ? 'Ic' : 'I') : 'M') + (o.isSkinnedMesh ? 's' : '') + (o.geometry.morphAttributes.position ? 'm' : '');
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const mt = o.material;
    if (mt.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || Object.keys(mt.userData).length) return;
    let byV = uses.get(mt);
    if (!byV) uses.set(mt, (byV = new Map()));
    const v = variant(o);
    if (!byV.has(v)) byV.set(v, []);
    byV.get(v).push(o);
  });
  const clones = [];
  for (const [mt, byV] of uses) {
    if (byV.size < 2) continue;
    const order = [...byV.values()].sort((a, b) => b.length - a.length);
    for (const list of order.slice(1)) { // a variante mais usada fica com o original
      const c = mt.clone();
      clones.push(c);
      for (const o of list) o.material = c;
    }
  }
  return clones;
}

/** Feixe de luz: claro no meio e apagado nas quatro bordas. */
function rayTexture() {
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 64;
  const g = cv.getContext('2d'), im = g.createImageData(32, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) {
    const v = 255 * Math.sin(((x + 0.5) / 32) * Math.PI) ** 2 * Math.sin(((y + 0.5) / 64) * Math.PI), o = (y * 32 + x) * 4;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return new THREE.CanvasTexture(cv);
}

/** Reflexo dos carros: ceu, horizonte claro, chao e dois paineis de luz, em cubemap de 1 vez so (nada por quadro). */
function studioEnv(renderer) {
  const room = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 24), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0x4f9be8), hor = new THREE.Color(0xfff3dc), low = new THREE.Color(0x4a4238), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50;
    c.copy(hor).lerp(y > 0 ? top : low, Math.min(1, Math.abs(y) * (y > 0 ? 1.6 : 5))).toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  room.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z] of [[-22, 26, 14], [24, 20, -18]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.8, 5.4), side: THREE.DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return tex;
}

export function createScene(canvas, quality = 'high') {
  const qs = new URLSearchParams(location.search);
  const debug = qs.has('debug');
  const capture = qs.has('capture');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: debug });
  const ultra = quality === 'ultra';
  const ceiling = quality === 'low' ? 1 : capture || ultra ? 2 : 1.5;
  let maxDpr = ceiling;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // ordem padrao do Three, com a distancia do setor (Culler) no lugar da origem da malha, que no mundo e quase sempre 0
  // O relevo (material com userData.last) sai por ultimo entre os opacos: a placa nao pinta o chao que casas, plantas e estrada cobrem
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.material.userData.last || 0) - (b.material.userData.last || 0) || a.material.id - b.material.id || a.materialVariant - b.materialVariant
    || (a.object.near ?? 0) - (b.object.near ?? 0) || a.z - b.z || a.id - b.id);
  const shadows = quality !== 'low';
  let linkFar = null;
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap; // o PCFSoft saiu do Three: ele trocava por este no 1o quadro e invalidava os shaders pedidos na carga
    // o passe de sombra so precisa da profundidade: sem escrever a cor (que ninguem le), a placa pula o shader de cada pixel
    const sm = renderer.shadowMap, draw = sm.render, color = renderer.state.buffers.color;
    sm.render = function () {
      color.setMask(false); color.setLocked(true);
      draw.apply(this, arguments);
      color.setLocked(false); color.setMask(true);
      linkFar?.();
    };
  }

  // O Three apaga o shader quando o ultimo material que o usa e descartado: cada explosao recompilava os seus (70 a 165 ms de quadro
  // parado). Um uso a mais por programa o mantem pronto, inclusive os que warmShaders compila na carga.
  // shortcut: os programas nunca sao liberados (uns 90 por pista, a maioria repetida); rever se o menu trocar de pista dezenas de vezes
  const drawScene = renderer.render;
  renderer.render = function () {
    drawScene.apply(this, arguments);
    for (const p of renderer.info.programs) if (!p.kept) { p.kept = true; p.usedTimes++; }
  };

  if (quality !== 'low') setCarEnv(studioEnv(renderer));

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xcfeaff, 190, 820);

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6b8a4a, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d0, 2.6);
  sun.position.set(-50, 90, 35);
  if (shadows) {
    sun.castShadow = true;
    const smSize = capture ? 4096 : ultra ? 2048 : 1024;
    sun.shadow.mapSize.set(smSize, smSize);
    const sc = sun.shadow.camera;
    const sExt = capture ? 120 : 70;
    sc.left = -sExt; sc.right = sExt; sc.top = sExt; sc.bottom = -sExt; sc.near = 10; sc.far = 340;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
  }
  scene.add(sun, sun.target);
  const farSun = ultra && shadows && !capture && !qs.has('nofarshadow') ? new THREE.DirectionalLight(0x000000, 1) : null;
  if (farSun) {
    farSun.castShadow = true;
    farSun.shadow.mapSize.set(2048, 2048);
    linkFar = () => {
      const A = sun.shadow.matrix.elements, B = farSun.shadow.matrix.elements, k = [0, 1, 2].map((i) => Math.hypot(B[i], B[i + 4], B[i + 8]) / Math.hypot(A[i], A[i + 4], A[i + 8]));
      const [x, y, z] = k.map((q, i) => B[i + 12] - q * A[i + 12]);
      farSun.color.r = k[0]; farSun.color.g = k[1]; farSun.color.b = k[2];
      farSun.shadow.intensity = x; farSun.shadow.normalBias = y; farSun.shadow.radius = z - 2 * k[2] / (sun.shadow.camera.far - sun.shadow.camera.near); // folga de 2 u contra o serrilhado na propria superficie
    };
    farSun.shadow.autoUpdate = false;
    farSun.shadow.needsUpdate = true; // o mapa nasce no 1o quadro, antes de haver pista: sem mapa a placa recusa os desenhos com sombra
    scene.add(farSun, farSun.target);
  }
  // Raios de sol: feixes inclinados na direcao do sol, em pontos fixos do mundo, que somam um pouco de luz e somem perto e longe da camera
  const RAY_CELL = 55, RAY_R = 6, rays = farSun ? new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rayTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), (2 * RAY_R + 1) ** 2) : null;
  if (rays) { rays.frustumCulled = false; rays.power = 0; rays.count = 0; rays.setColorAt(0, new THREE.Color(0)); scene.add(rays); }
  const rayM = new THREE.Matrix4(), rayX = new THREE.Vector3(), rayZ = new THREE.Vector3(), rayP = new THREE.Vector3(), rayC = new THREE.Color();
  function placeRays(groundY) {
    let n = 0;
    if (rays.power) {
      const eye = camera.position, i0 = Math.round(eye.x / RAY_CELL), j0 = Math.round(eye.z / RAY_CELL);
      lz.copy(sunOff).normalize();
      for (let i = i0 - RAY_R; i <= i0 + RAY_R; i++) for (let j = j0 - RAY_R; j <= j0 + RAY_R; j++) {
        const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5) % 1, h2 = (h * 97.3) % 1;
        if (h > 0.45) continue;
        rayP.set((i + h2 - 0.5) * RAY_CELL, groundY, (j + h * 2 - 0.5) * RAY_CELL);
        const d = Math.hypot(rayP.x - eye.x, rayP.z - eye.z), k = THREE.MathUtils.smoothstep(d, 60, 120) * (1 - THREE.MathUtils.smoothstep(d, 220, 300));
        if (k <= 0) continue;
        rayP.addScaledVector(lz, 30); // o pe fica enterrado: a profundidade apara no chao
        rayX.crossVectors(lz, rayZ.subVectors(eye, rayP)).normalize(); rayZ.crossVectors(rayX, lz);
        rayM.makeBasis(rayX, lz, rayZ).setPosition(rayP); rayM.scale(rayZ.set(6 + 12 * h2, 90, 1));
        rays.setMatrixAt(n, rayM); rays.setColorAt(n++, rayC.copy(sun.color).multiplyScalar(rays.power * k));
      }
      rays.instanceMatrix.needsUpdate = rays.instanceColor.needsUpdate = true;
    }
    rays.count = n; rays.visible = n > 0;
  }
  /** Desenha uma vez a sombra de todo o cenario parado de `root` (antes do Culler esconder as malhas originais). */
  // shortcut: o que cai na partida mantem a sombra antiga fora dos 70 u do pelotao; redesenhar aqui quando isso incomodar
  function bakeFarShadow(root) {
    if (!farSun) return;
    root.updateMatrixWorld(true);
    lz.copy(sunOff).normalize(); lx.crossVectors(up, lz).normalize(); ly.crossVectors(lz, lx);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], off = [], c = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      if (o.matrixAutoUpdate || !o.frustumCulled) { off.push(o); return; } // quem anda deixaria a sombra parada para tras
      const g = o.isInstancedMesh ? o : o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const rad = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
      if (!(rad > 0) || rad > 1500) { off.push(o); return; }
      c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
      [lx, ly, lz].forEach((a, i) => { const d = c.dot(a); lo[i] = Math.min(lo[i], d - rad); hi[i] = Math.max(hi[i], d + rad); });
    });
    if (lo[0] > hi[0]) return;
    const cam = farSun.shadow.camera, w = (hi[0] - lo[0]) / 2, h = (hi[1] - lo[1]) / 2;
    farSun.target.position.set(0, 0, 0).addScaledVector(lx, (lo[0] + hi[0]) / 2).addScaledVector(ly, (lo[1] + hi[1]) / 2).addScaledVector(lz, lo[2]);
    farSun.position.copy(farSun.target.position).addScaledVector(lz, hi[2] - lo[2] + 10);
    cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.near = 1; cam.far = hi[2] - lo[2] + 20; cam.updateProjectionMatrix();
    for (const o of off) o.castShadow = false;
    const others = scene.children.filter((o) => o !== root && !o.isLight && o.visible && o !== farSun.target), eye = new THREE.PerspectiveCamera(1, 1, 0.1, 0.2), rt = new THREE.WebGLRenderTarget(1, 1);
    for (const o of others) o.visible = false;
    eye.position.y = 1e5; eye.lookAt(0, 2e5, 0); // olha para o vazio: so o passe de sombra interessa
    farSun.shadow.needsUpdate = true;
    renderer.setRenderTarget(rt); renderer.render(scene, eye); renderer.setRenderTarget(null);
    rt.dispose();
    for (const o of others) o.visible = true;
    for (const o of off) o.castShadow = true;
  }

  const sunOff = { x: -45, y: 90, z: 30 };
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, 0.5, capture ? 5500 : FAR);
  const size = { w: 1, h: 1, aspect: 16 / 9 };
  const shakeV = { x: 0, y: 0, z: 0 };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (!(w > 0 && h > 0)) return size.aspect;
    renderer.setDrawingBufferSize(w, h, Math.min(window.devicePixelRatio || 1, maxDpr));
    size.w = w; size.h = h; size.aspect = w / h;
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    return size.aspect;
  }
  resize();
  window.addEventListener('resize', resize);
  // Ultra por padrao em qualquer aparelho; para segurar 60 FPS a resolucao interna cai em degraus e, se ja estiver no
  // minimo e o FPS continuar baixo, a sombra perde nitidez (2048 -> 1024 -> 512). Quando sobra folga, volta tudo.
  // ultimo degrau (0) = sem sombra do sol; volta assim que sobrar folga
  const shadowIntensity = sun.shadow.intensity;
  const shadowSteps = [smSizeOf(), 1024, 512, 0].filter((v, i, a) => a.indexOf(v) === i);
  let shadowStep = 0, shadowOff = false, sunShadowWant = true, splitOn = false;
  function smSizeOf() { return capture ? 4096 : ultra ? 2048 : 1024; }
  function setShadowStep(k) {
    if (!shadows || k === shadowStep || k < 0 || k >= shadowSteps.length) return false;
    shadowStep = k;
    const sz = shadowSteps[k];
    shadowOff = sz === 0;
    // desligar a sombra pelo castShadow recompila todos os shaders (engasgo a cada sondagem do degrau); em vez disso o
    // mapa congela (sem passe de sombra) e a intensidade vai a zero
    sun.shadow.intensity = shadowOff ? 0 : shadowIntensity;
    if (shadowOff) { sun.shadow.autoUpdate = false; return true; }
    sun.shadow.mapSize.set(sz, sz);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    return true;
  }
  // alcance do detalhe miudo (setores com userData.detail): 0 = tudo visivel; depois fatores cada vez menores
  const detailSteps = [0, 1, 0.6, 0.35, 0.2];
  let detailStep = 0;
  // Degraus de corte, do mais barato de perder ao mais caro. A resolucao nunca entra: fica sempre na maxima do aparelho.
  const ladder = [[1, 0], [1, 1], [2, 1], [2, 2], [3, 3], [4, 3]].map(([d, sh]) => [d, Math.min(sh, shadowSteps.length - 1)]);
  let rung = 0, savedRung = 0, cutsceneOn = false;
  function applyRung(r) {
    const [d, sh] = r ? ladder[r - 1] : [0, 0];
    detailStep = d;
    setShadowStep(sh);
  }
  /** Restaura qualidade maxima (ultra, sombra 2048 e detalhe completo) ao iniciar nova pista. */
  function resetQuality() {
    cutsceneOn = false;
    rung = 0;
    savedRung = 0;
    applyRung(0);
  }
  /** Trava ultra com sombras e maximo detalhe durante cutscenes (introducao e acoes grandes). */
  function setCutscene(on) {
    on = !!on;
    if (on === cutsceneOn) return;
    cutsceneOn = on;
    if (on) {
      savedRung = rung;
      rung = 0;
      applyRung(0);
    } else {
      rung = savedRung;
      applyRung(rung);
    }
  }
  /** Qualidade maxima por padrao; so corta o que o aparelho nao aguenta (detalhe miudo e sombra), um degrau por vez, e devolve com folga. */
  function adjustResolution(delta) {
    if (capture || cutsceneOn || !delta) return false;
    const next = delta > 0 ? rung - 1 : rung + 1;
    if (next < 0 || next > ladder.length) return false;
    rung = next;
    applyRung(rung);
    return true;
  }

  /** Posiciona a camera Three a partir da ChaseCamera da simulacao. */
  function frame(cam) {
    // pose de render (rfov/ryaw/rpitch, vx..vz): subida sobre relevo/objetos e deslize da largada; a explosao abre um pouco o campo de visao
    camera.fov = (cam.rfov ?? cam.fov ?? CAMERA.fov) + Math.min(cam.shake || 0, CAMERA.shakeMax) * (CAMERA.kickFov || 0);
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    const sk = cam.shakeOffset(shakeV);
    camera.position.set((cam.vx ?? cam.x) + sk.x, (cam.vy ?? cam.y) + sk.y, (cam.vz ?? cam.z) + sk.z);
    const pitch = cam.rpitch ?? cam.pitch ?? CAMERA.pitch, cp = Math.cos(pitch), sp = Math.sin(pitch), yaw = cam.ryaw ?? cam.yaw;
    const fx = Math.cos(yaw) * cp, fz = Math.sin(yaw) * cp;
    camera.lookAt(camera.position.x + fx * 50, camera.position.y - sp * 50, camera.position.z + fz * 50);
    camera.updateMatrixWorld();
    // sombra e luz seguem o pelotao
    const scm = sun.shadow.camera, ext0 = capture ? 120 : 70;
    if (shadows && scm.right !== ext0) { scm.left = -ext0; scm.right = ext0; scm.top = ext0; scm.bottom = -ext0; scm.updateProjectionMatrix(); }
    aimSun(cam.ax, cam.ay, cam.az, ext0);
    if (rays) placeRays(cam.ay);
  }
  // Prende o centro da sombra a grade de texels do mapa no plano da luz: sem isso a borda da sombra treme quando a camera anda.
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), lz = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function aimSun(x, y, z, ext) {
    lz.copy(sunOff).normalize();
    lx.crossVectors(up, lz).normalize();
    ly.crossVectors(lz, lx);
    const texel = (2 * ext) / Math.max(1, sun.shadow.mapSize.x);
    const a = Math.round((x * lx.x + y * lx.y + z * lx.z) / texel) * texel - (x * lx.x + y * lx.y + z * lx.z);
    const b = Math.round((x * ly.x + y * ly.y + z * ly.z) / texel) * texel - (x * ly.x + y * ly.y + z * ly.z);
    x += lx.x * a + ly.x * b; y += lx.y * a + ly.y * b; z += lx.z * a + ly.z * b;
    sun.target.position.set(x, y, z);
    sun.position.set(x + sunOff.x, y + sunOff.y, z + sunOff.z);
    sun.target.updateMatrixWorld();
  }

  const v = new THREE.Vector3();
  /** Projeta um ponto do mundo para pixels da tela (behind = atras da camera). */
  function toScreen(x, y, z, out = { x: 0, y: 0, behind: false }) {
    v.set(x, y, z).project(camera);
    out.x = (v.x * 0.5 + 0.5) * size.w;
    out.y = (-v.y * 0.5 + 0.5) * size.h;
    out.behind = v.z > 1;
    return out;
  }

  /** Ceu, nevoa e luzes da pista (theme.sky/fog/hemi/sun/exposure); sem tema volta ao dia padrao. */
  function applyTheme(theme = {}) {
    // Cancela o panorama pendente da pista anterior.
    setSkyImage.gen = (setSkyImage.gen || 0) + 1;
    scene.background?.dispose?.();

    const sk = theme.sky || ['#2f7fe0', '#7cc4ff', '#dff3ff'];
    const f = theme.fog || [0xcfeaff, 190, 820];
    // no modo de gravacao do video (?capture), renderiza o mapa inteiro nitido sem nevoa embacando o fundo
    if (capture) scene.background = skyTexture(sk[0], sk[1], sk[2]);
    else scene.background = worldSky(sk);
    if (scene.fog) {
      // a nevoa termina na cor do ceu no horizonte (mesmo hex: nevoa e fundo saem sem tone mapping), entao o que se
      // afasta derrete no ceu sem faixa; e acaba antes do plano de corte da camera, para nada sumir de repente
      scene.fog.color.set(capture ? f[0] : sk[2]);
      scene.fog.far = capture ? 8500 : Math.min(f[2], FOG_END);
      scene.fog.near = (scene.fog.far / 1.6) * (theme.haze || 1); // `near` = escala da nevoa no shader (haze > 1: ar mais limpo)
    }
    const h = theme.hemi || [0xcfe8ff, 0x6b8a4a, 1.15];
    const s = theme.sun || [0xfff1d0, 2.6, -45, 90, 30];
    // Luz com direcao (1.2.1): sol mais baixo (35 graus, mesmo rumo do tema) e mais quente, ceu mais frio e mais fraco,
    // para cada objeto ter um lado claro e um lado escuro e sombras longas. A gravacao do video fica com a luz do tema.
    const look = !capture, tune = LOOK[theme.kind] || { exp: 1, sky: 0.8, warm: 0.5, rays: 0 };
    hemi.color.set(h[0]); hemi.groundColor.set(h[1]); hemi.intensity = h[2];
    sun.color.set(s[0]); sun.intensity = s[1]; sunOff.x = s[2]; sunOff.y = s[3]; sunOff.z = s[4];
    if (look) {
      hemi.color.lerp(COOL_SKY, 0.4); hemi.intensity *= tune.sky;
      sun.color.lerp(WARM_SUN, tune.warm); sun.intensity *= 1.25;
      const len = Math.hypot(sunOff.x, sunOff.y, sunOff.z), flat = Math.hypot(sunOff.x, sunOff.z) || 1, el = SUN_EL;
      sunOff.x *= (len * Math.cos(el)) / flat; sunOff.z *= (len * Math.cos(el)) / flat; sunOff.y = len * Math.sin(el);
    }
    renderer.toneMappingExposure = (theme.exposure ?? 1.05) * (look ? tune.exp : 1);
    if (rays) rays.power = theme.night ? 0 : tune.rays;
    // Geleira: a neve estourava em branco e a pista sumia. Exposicao mais baixa e a luz do ceu (o que ilumina a sombra)
    // bem azul: a neve ganha relevo, com sombra azulada e o lado do sol claro
    if (look && theme.kind === 'snow') { renderer.toneMappingExposure *= 0.85; hemi.color.set(0x7fa6ff); }
    const n = theme.night;
    mood = n && { a: [scene.fog?.color.clone(), hemi.color.clone(), hemi.groundColor.clone(), sun.color.clone()], b: [n.fog, n.hemi[0], n.hemi[1], n.sun[0]].map((c) => new THREE.Color(c)), num: [[hemi.intensity, n.hemi[2]], [sun.intensity, n.sun[1]], [renderer.toneMappingExposure, n.exposure]] };
  }
  /** Hora do dia (temas com `night`): 0 = como o tema descreve, 1 = noite. So cores e intensidades, sem recompilar nada. */
  let mood = null;
  function setMood(k) {
    if (!mood) return;
    [scene.fog?.color, hemi.color, hemi.groundColor, sun.color].forEach((c, i) => c && c.lerpColors(mood.a[i], mood.b[i], k));
    const v = mood.num.map(([a, b]) => a + (b - a) * k);
    hemi.intensity = v[0]; sun.intensity = v[1]; renderer.toneMappingExposure = v[2];
  }

  /**
   * Ceu de pista do SRB2Kart: o panorama SKYn (256 px) repetido 4x em volta, do zenite ao horizonte; abaixo do horizonte, a cor da
   * ultima linha. Vira o fundo equiretangular da cena; se a imagem falhar, fica o degrade do tema.
   */
  function setSkyImage(url) {
    const gen = (setSkyImage.gen = (setSkyImage.gen || 0) + 1);
    const img = new Image();
    img.onload = () => {
      if (gen !== setSkyImage.gen) return; // outra pista ja foi carregada
      const W = 1024, H = 512, cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      const t = document.createElement('canvas'); t.width = img.width; t.height = img.height;
      const tg = t.getContext('2d'); tg.drawImage(img, 0, 0);
      const px = tg.getImageData(0, img.height - 1, 1, 1).data;
      g.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
      g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += img.width * 1.0) g.drawImage(img, x, 0, img.width, H / 2); // zenite (topo) ao horizonte (meio)
      const tex = new THREE.CanvasTexture(cv);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      scene.background?.dispose?.();
      scene.background = tex;
    };
    img.src = url;
  }

  // ---- tela dividida: uma camera Three por celula, desenhada com viewport + scissor
  // Em GPUs sobrecarregadas, reutiliza a sombra por um quadro. A matriz da
  // luz e o mapa ficam juntos. Cada camera dividida precisa do seu proprio passe.
  let culler = null, batcher = null;
  const sunCam = new THREE.OrthographicCamera();
  /** Atualiza as matrizes e entrega ao Culler as cameras do quadro; quem chama desenha com `matrixWorldAutoUpdate` desligado. */
  function cull(cams) {
    scene.updateMatrixWorld();
    batcher?.check();
    if (!culler) return;
    const redraw = shadows && sun.castShadow && (sun.shadow.autoUpdate || sun.shadow.needsUpdate);
    if (redraw) {
      sunCam.projectionMatrix.copy(sun.shadow.camera.projectionMatrix);
      sunCam.position.copy(sun.position);
      sunCam.lookAt(sun.target.position);
      sunCam.updateMatrixWorld();
    }
    // distancia de desenho: fim da nevoa e meio pixel de raio na maior celula (gravacao e debug desenham tudo)
    if (capture || debug || noFar) culler.limit = null;
    else {
      let focal = 0;
      for (const c of cams) focal = Math.max(focal, renderer.domElement.height / 2 / Math.tan((c.fov * Math.PI) / 360));
      const lim = culler.limit || (culler.limit = { far: 0, px: 0 });
      lim.far = scene.fog ? scene.fog.far : 0; lim.px = focal / 0.5;
    }
    culler.update(cams, redraw ? sunCam : null);
  }
  const DETAIL_MIN = 150; // alem disto a camera de cima ja nao enxerga o chao
  function limitDetails(x, z, factor) {
    for (const m of DETAIL) {
      const bs = m.boundingSphere;
      const dx = bs.center.x - x, dz = bs.center.z - z;
      const reach = bs.radius + Math.max(DETAIL_MIN, m.userData.detail * factor); // perto da camera nada some
      m.visible = dx * dx + dz * dz < reach * reach;
    }
  }
  // A TV nunca esconde cenario para ganhar FPS: arvore que some ao longe e volta aparecendo do nada. `detailStep` so vale em renderViews.
  function render() {
    splitOn = false;
    sun.shadow.autoUpdate = !shadowOff; // sombra redesenhada em todo quadro: reaproveitar um quadro fazia a imagem alternar
    cull([camera]);
    scene.matrixWorldAutoUpdate = false;
    farCut([camera]);
    renderer.render(scene, camera);
    farBack();
    scene.matrixWorldAutoUpdate = true;
  }
  const viewCams = [];
  const sunTarget = new THREE.Vector3();
  const sunShadowOn = sun.castShadow;
  const vq = new THREE.Vector3();

  /** Liga/desliga a sombra do sol (com muitas celulas ela e re-renderizada em cada uma). */
  function setSunShadow(on) { sunShadowWant = on; if (shadows) sun.castShadow = on && sunShadowOn; if (farSun) farSun.castShadow = sun.castShadow; }

  /**
   * views: [{ rect:{x,y,w,h} (px CSS, origem no topo), fov (vertical), x,y,z (posicao), fx,fy,fz (frente),
   *           sunAt:{x,y,z} (para onde a luz/sombra aponta) }]. Preenche view.cam com a camera Three usada.
   */
  function renderViews(views) {
    // camera de kart: nevoa e plano de corte mais perto, para N celulas custarem perto de uma tela cheia
    const fog = scene.fog; let fogSave = null, kFar = 1400;
    splitOn = views.length > 1;

    sun.shadow.autoUpdate = !shadowOff;
    // uma unica sombra cobrindo todos os karts (centro e extensao ajustados ao grupo), reaproveitada em todas as celulas:
    // a tela dividida custa 1 passe de sombra, nao N, e por isso pode manter sombra e resolucao altas
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const v of views) if (v.sunAt) { sx += v.sunAt.x; sy += v.sunAt.y; sz += v.sunAt.z; n++; }
    if (n) {
      sx /= n; sy /= n; sz /= n;
      let spread = 0;
      for (const v of views) if (v.sunAt) spread = Math.max(spread, Math.hypot(v.sunAt.x - sx, v.sunAt.z - sz));
      const ext = Math.min(170, Math.ceil((70 + spread) / 10) * 10); // degraus de 10 u: o texel muda pouco e a borda nao treme
      const scm = sun.shadow.camera;
      if (scm.right !== ext) { scm.left = -ext; scm.right = ext; scm.top = ext; scm.bottom = -ext; scm.updateProjectionMatrix(); }
      aimSun(sx, sy, sz, ext);
    }
    const W = size.w, H = size.h;
    // setores de detalhe miudo que pertencem a cena atual (os de pistas anteriores saem da lista)
    const kd = Math.min(views.length >= 10 ? 0.35 : views.length >= 3 ? 0.55 : 1, detailStep ? detailSteps[detailStep] : 1); // com 3+ celulas (ou CPU no limite) o detalhe miudo alcanca menos
    // forgetWorld remove os setores da pista antiga quando a cena é desmontada.
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.setClearColor(0x05070c, 1);
    renderer.clear(); // divisorias e celulas livres
    renderer.setScissorTest(true);
    views.forEach((v, i) => {
      if (i === 0) {
        fogSave = fog && [fog.near, fog.far];
        kFar = capture ? 5500 : Math.min(globalThis.__kartFar ?? (views.length >= 10 ? 175 : views.length >= 3 ? 340 : KART_FAR), fog?.far ?? 1e9);
        if (fog && !capture) { fog.far = Math.min(fog.far, kFar - 20); fog.near = Math.min(fog.near, fog.far / 1.6); }
      }
      const c = viewCams[i] || (viewCams[i] = new THREE.PerspectiveCamera(60, 1, 0.5, 1400));
      const r = v.rect;
      c.fov = v.fov; c.aspect = r.w / r.h; c.far = kFar; c.updateProjectionMatrix();
      c.position.set(v.x, v.y, v.z);
      c.lookAt(v.x + v.fx * 50, v.y + v.fy * 50, v.z + v.fz * 50);
      c.updateMatrixWorld();
      v.cam = c;
    });
    // setores de detalhe que dividem um espelho (cull.js share) nao somem por celula: ficam os perto de alguma camera
    if (!capture) for (const m of DETAIL) {
      const bs = m.boundingSphere, reach = bs.radius + Math.max(DETAIL_MIN, m.userData.detail * kd);
      m.visible = views.some((v) => (bs.center.x - v.x) ** 2 + (bs.center.z - v.z) ** 2 < reach * reach);
    }
    cull(views.map((v) => v.cam));
    scene.matrixWorldAutoUpdate = false; // as matrizes do mundo ja foram atualizadas para todas as celulas
    views.forEach((v) => {
      const c = v.cam, r = v.rect;
      if (!capture) limitDetails(v.x, v.z, kd);
      const gy = H - r.y - r.h;
      renderer.setViewport(r.x, gy, r.w, r.h);
      renderer.setScissor(r.x, gy, r.w, r.h);
      farCut([c]);
      renderer.render(scene, c);
      farBack();
      sun.shadow.autoUpdate = false; // as proximas celulas usam o mesmo mapa de sombra
    });
    scene.matrixWorldAutoUpdate = true;
    sun.shadow.autoUpdate = !shadowOff;
    if (fogSave) { fog.near = fogSave[0]; fog.far = fogSave[1]; }
    for (const m of DETAIL) m.visible = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
  }

  /** Projeta um ponto do mundo para pixels da tela inteira usando a camera/celula de uma view ja desenhada. */
  function toScreenView(view, x, y, z, out = { x: 0, y: 0, behind: false }) {
    vq.set(x, y, z).project(view.cam);
    out.x = view.rect.x + (vq.x * 0.5 + 0.5) * view.rect.w;
    out.y = view.rect.y + (-vq.y * 0.5 + 0.5) * view.rect.h;
    out.behind = vq.z > 1;
    return out;
  }

  /** Esquece os setores de detalhe de um mundo que saiu da cena (troca de pista). */
  function forgetWorld(root) { culler = null; fogged = []; root.traverse((o) => { DETAIL.delete(o); }); }
  /** Mundo pronto na cena: passa a desenhar so o que aparece (render/cull.js). */
  function setWorld(root) {
    bakeFarShadow(root);
    batcher = capture || debug ? null : new Batcher(root); // antes do Culler: as originais juntadas ficam fora das listas dele
    culler = new Culler(root);
    // setores parados (relevo, cenario em lotes) que o Culler nao espelha: saem do quadro quando estao inteiros alem do
    // fim da nevoa, onde ja teriam a cor do ceu. Malha sem nevoa (montanhas de fundo, nuvens) fica sempre.
    fogged = [];
    root.traverse((o) => {
      if (!o.isMesh || o.userData.mirror || o.layers.mask !== 1 || !o.frustumCulled || o.matrixAutoUpdate || o.userData.noFar) return;
      const mt = o.material;
      if (Array.isArray(mt) || mt.fog === false || mt.transparent) return;
      const bs = o.isInstancedMesh ? (o.boundingSphere || (o.computeBoundingSphere(), o.boundingSphere)) : (o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere));
      if (bs && bs.radius > 0 && bs.radius < 400) fogged.push({ o, bs, c: new THREE.Vector3() });
    });
  }
  let fogged = [], noFar = false; // noFar: tools/check-cull.js desenha sem nenhum corte para comparar
  const hidFar = [];
  /** Esconde neste quadro os setores alem da nevoa para todas as `cams`; `farBack` devolve exatamente os que escondeu. */
  function farCut(cams) {
    if (capture || debug || noFar || !scene.fog) return;
    const far = scene.fog.far;
    for (const e of fogged) {
      const o = e.o;
      if (!o.visible) continue;
      e.c.copy(e.bs.center).applyMatrix4(o.matrixWorld);
      const r = e.bs.radius * o.matrixWorld.getMaxScaleOnAxis();
      let keep = false;
      for (const c of cams) { const d = e.c.distanceTo(c.position); if (d - r < far || e.c.y + r - c.position.y > d * 0.01) { keep = true; break; } } // topo acima do horizonte: silhueta fica
      if (!keep) { o.visible = false; hidFar.push(o); }
    }
  }
  function farBack() { for (const o of hidFar) o.visible = true; hidFar.length = 0; }
  /** Teto da resolucao interna (camera do celular: escolhido no teste antes da largada e fixo na corrida). */
  function setMaxDpr(v) { maxDpr = v; resize(); }
  return { THREE, renderer, scene, camera, sun, size, setMaxDpr, forgetWorld, setWorld, get culler() { return culler; }, get batcher() { return batcher; }, get noFar() { return noFar; }, set noFar(v) { noFar = v; }, resize, frame, aimSun: (x, y, z) => aimSun(x, y, z, sun.shadow.camera.right), applyTheme, setMood, setSkyImage, toScreen, render, adjustResolution, resetQuality, setCutscene, renderViews, toScreenView, setSunShadow, quality, shadows, get shadowStep() { return shadowStep; }, get detailStep() { return detailStep; }, get dpr() { return renderer.getPixelRatio(); }, get viewCams() { return viewCams; }, splitSharedMaterials };
}
