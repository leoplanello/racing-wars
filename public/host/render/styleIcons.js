// Icones 3D de acoes de estilo na TV: cores e acabamento proprios para atalho (verde-ciano),
// destruicao pequena (ambar) e destruicao grande (vermelho vivo, 3 pontos).
import * as THREE from 'three';
import { iconImage } from '/shared/icons.js';

export const STYLE_PALETTE = {
  shortcut: {
    main: '#00e676',
    light: '#b9ffdb',
    glow: 'rgba(0, 230, 118, 0.58)',
    bg: 'rgba(4, 24, 15, 0.88)',
    ring: '#00e676',
  },
  small: {
    main: '#ffb000',
    light: '#ffe28a',
    glow: 'rgba(255, 176, 0, 0.58)',
    bg: 'rgba(24, 16, 4, 0.88)',
    ring: '#ffb000',
  },
  big: {
    main: '#ff2e4c',
    light: '#ff9cab',
    glow: 'rgba(255, 46, 76, 0.72)',
    bg: 'rgba(34, 5, 11, 0.92)',
    ring: '#ff2e4c',
  },
};

/**
 * Textura 256x256 com halo suave, circulo de alto contraste, anel colorido e icone SVG central.
 * Para acao grande (`category === 'big'`), desenha 3 pontos luminosos na borda inferior (custo 3).
 */
export function makeStyleIconMaterial(category = 'small', svgName = 'blast') {
  if (typeof document === 'undefined') {
    return new THREE.SpriteMaterial({ depthTest: false, transparent: true });
  }
  const pal = STYLE_PALETTE[category] || STYLE_PALETTE.small;
  const isBig = category === 'big';
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const r = isBig ? 94 : 88;

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  const drawBase = () => {
    ctx.clearRect(0, 0, size, size);
    // Halo radial externo para destacar o icone sobre qualquer mapa (neve, asfalto, mato, areia)
    const halo = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, size * 0.49);
    halo.addColorStop(0, pal.glow);
    halo.addColorStop(0.55, pal.glow.replace(/[\d.]+\)$/, '0.22)'));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
    ctx.fill();

    // Disco interno escuro com contraste forte
    ctx.fillStyle = pal.bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Brilho interno sutil no topo
    const sheen = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
    ctx.fill();

    // Anel externo principal
    ctx.lineWidth = isBig ? 14 : 12;
    ctx.strokeStyle = pal.ring;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Contorno fino interno claro para definicao
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = pal.light;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(cx, cy, r - (isBig ? 11 : 9), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Acao grande: 3 marcadores luminosos na base indicando custo 3
    if (isBig) {
      for (let k = -1; k <= 1; k++) {
        const px = cx + k * 24;
        const py = cy + r - 24;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = pal.main;
        ctx.stroke();
      }
    }
  };

  drawBase();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = iconImage(svgName, pal.main);
  img.onload = () => {
    drawBase();
    const iconSize = isBig ? 104 : 114;
    const iy = isBig ? cy - iconSize / 2 - 12 : cy - iconSize / 2;
    ctx.save();
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 14;
    ctx.drawImage(img, cx - iconSize / 2, iy, iconSize, iconSize);
    ctx.restore();
    tex.needsUpdate = true;
  };
  return new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
}

/** Anima flutuacao vertical e pulso de escala (mais forte em acao grande ou alvo prioritario). */
export function animateStyleIcon(sprite, baseY, baseScale, time, { primary = false, big = false } = {}) {
  const speed = big ? 5.2 : 4.2;
  const ampY = big ? 0.65 : 0.42;
  const pulseAmp = big ? 0.12 : primary ? 0.09 : 0.04;
  const boost = primary ? 1.12 : 1;
  sprite.position.y = baseY + Math.sin(time * speed) * ampY;
  sprite.scale.setScalar(baseScale * boost * (1 + Math.sin(time * speed * 1.15) * pulseAmp));
}
