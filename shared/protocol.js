// Protocolo compartilhado entre servidor, host e controle (roda no navegador e no Node).

export const MAX_PLAYERS = 30;
export const ROOM_CODE_LEN = 4;
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I e O

export const PAD_INPUT = 0x01; // celular -> servidor
export const HOST_INPUT = 0x81; // servidor -> host

export const BTN_FIRE = 1;
export const BTN_AWAY = 2;
export const BTN_REV = 4; // as duas setas juntas = re em linha reta
export const BTN_TRAP = 8; // derruba a armadilha a frente (barra de acao)

// Uma cor por vaga. Preserve os índices dos jogadores antigos.
export const COLORS = [
  { name: 'Vermelho', hex: '#e8202a' },
  { name: 'Azul', hex: '#1f6bff' },
  { name: 'Amarelo', hex: '#ffd60a' },
  { name: 'Verde', hex: '#1fc04a' },
  { name: 'Laranja', hex: '#ff8a00' },
  { name: 'Roxo', hex: '#9b3dff' },
  { name: 'Ciano', hex: '#12d3e6' },
  { name: 'Rosa', hex: '#ff4fa3' },
  { name: 'Branco', hex: '#f4f4f4' },
  { name: 'Lima', hex: '#b5ff2e' },
  { name: 'Marrom', hex: '#9a6a3c' },
  { name: 'Cinza', hex: '#8c939c' },
  { name: 'Dourado', hex: '#e0b43a' },
  { name: 'Vinho', hex: '#8e1b3c' },
  { name: 'Turquesa', hex: '#2ee6b8' },
  { name: 'Coral', hex: '#ff6655' },
  { name: 'Lavanda', hex: '#c5a0ff' },
  { name: 'Petróleo', hex: '#006969' },
  { name: 'Creme', hex: '#fff0ae' },
  { name: 'Magenta', hex: '#d400df' },
  { name: 'Musgo', hex: '#657722' },
  { name: 'Céu', hex: '#88ccff' },
  { name: 'Cobre', hex: '#bc5426' },
  { name: 'Grafite', hex: '#363347' },
  { name: 'Hortelã', hex: '#92ffb9' },
  { name: 'Índigo', hex: '#4136aa' },
  { name: 'Pêssego', hex: '#ffb589' },
  { name: 'Esmeralda', hex: '#008457' },
  { name: 'Cereja', hex: '#d70868' },
  { name: 'Safira', hex: '#003e80' },
];

export const ITEMS = ['nitro', 'mine', 'missile', 'whomp', 'ice', 'claw', 'laser', 'oil'];
export const ITEM_LABEL = { nitro: 'NITRO', mine: 'MINA', missile: 'MÍSSIL', whomp: 'WHOMP', ice: 'GELO', claw: 'GARRA', laser: 'LASER', oil: 'ÓLEO' };
export const ITEM_ICON = { nitro: 'nitro', mine: 'mine', missile: 'missile', whomp: 'whomp', ice: 'ice', claw: 'claw', laser: 'laser', oil: 'oil' }; // nome do icone SVG em shared/icons.js

/** Codifica o input do celular em 4 bytes: [tipo, steer(int8), botoes, seq]. */
export function encodeInput(steer, buttons, seq, out = new Uint8Array(4)) {
  const s = Math.max(-1, Math.min(1, steer));
  out[0] = PAD_INPUT;
  out[1] = Math.round(s * 127) & 0xff;
  out[2] = buttons & 0xff;
  out[3] = seq & 0xff;
  return out;
}

/** Decodifica o frame que o host recebe: [0x81, deviceId, steer, botoes, seq]. */
export function decodeHostInput(bytes, out = { id: 0, steer: 0, buttons: 0, seq: 0 }) {
  out.id = bytes[1];
  const s = bytes[2] > 127 ? bytes[2] - 256 : bytes[2];
  out.steer = s / 127;
  out.buttons = bytes[3];
  out.seq = bytes[4];
  return out;
}

/** Pacote mais velho que o ultimo recebido? O canal direto nao garante a ordem: atrasado, ele "apertaria" de novo a seta ja solta. */
export const lateInput = (seq, last) => last !== undefined && ((seq - last) & 255) > 200;

/** Foto de perfil vinda do celular: emoji curto ou data URL de imagem pequena; qualquer outra coisa vira ''. */
const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const AVATAR_MAX = 12000;
export function cleanAvatar(a) {
  if (typeof a !== 'string') return '';
  if (a.startsWith('data:')) return a.length <= AVATAR_MAX && AVATAR_RE.test(a) ? a : '';
  if (/^av:[a-z]{2,12}$/.test(a)) return a; // avatar desenhado (shared/icons.js)
  return [...a].length <= 8 && !/[<>&"'\s]/.test(a) ? a : '';
}

// A pintura não muda o identificador nem a cor do controle.
export function cleanPaint(value) {
  return Number.isInteger(value) && value >= 0 && value < COLORS.length ? value : null;
}

// Modelos de carro, na mesma ordem de BODIES (render/models.js): nome e silhueta de lado (viewBox 0 0 48 22, frente a direita).
export const CARS = [
  { name: 'Picape', path: 'M3 15V9h15l3-6h10l4 6 9 1 1 5Z' },
  { name: 'Muscle', path: 'M3 15V5h5v3l6-4h9l7 4 12 1 3 6Z' },
  { name: 'Buggy', path: 'M5 15V9h8l4-6h12l5 6 10 3v3ZM19 6l-2 4h12l-3-4Z' },
  { name: 'Van', path: 'M3 15V6l3-4h28l6 7 4 1 1 5Z' },
  { name: 'Esportivo', path: 'M3 15v-5h3V7h3v3l7-5h11l8 5 9 2 1 3Z' },
  { name: 'Jipe 4x4', path: 'M2 15V9h4V4h22l4 5h11l2 6Z' },
  { name: 'Fórmula', path: 'M3 15V6h4v4h10l4-4h6l5 4 12 2 1 3Z' },
  { name: 'Monster', path: 'M3 13V7h14l4-5h12l4 5h8v6Z' },
];
export const cleanBody = (value) => (Number.isInteger(value) && value >= 0 && value < CARS.length ? value : null);
export const carSvg = (i, hex) => `<svg viewBox="0 0 48 22" aria-hidden="true"><path d="${CARS[i].path}" fill="${hex}" fill-rule="evenodd" stroke="#fff" stroke-opacity=".6" stroke-linejoin="round"/><g fill="#15161b" stroke="#c9ced8" stroke-width="1.6"><circle cx="12" cy="16" r="4.4"/><circle cx="37" cy="16" r="4.4"/></g></svg>`;

// ------------------------------------------------------------------ estado da corrida para a camera do celular
// Tela -> celular pelo canal direto (sem ordem nem retransmissao), ~20x/s: [0x91, n, tempo f32, n x carro].
// Carro (24 bytes): id u8, flags u8, x f32, z f32, y f32, q 4 x i16 (x32767), velocidade u8 (x2), volante i8 (x127).
export const VIEW_STATE = 0x91;
export const VIEW_CAR_BYTES = 24;
const VSTATES = ['run', 'wreck', 'falling', 'dead', 'stun', 'grid'];
export function encodeViewState(cars, time, out) {
  const n = Math.min(255, cars.length), size = 6 + n * VIEW_CAR_BYTES;
  const buf = out && out.byteLength === size ? out : new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint8(0, VIEW_STATE); v.setUint8(1, n); v.setFloat32(2, time, true);
  for (let i = 0; i < n; i++) {
    const c = cars[i], o = 6 + i * VIEW_CAR_BYTES, st = Math.max(0, VSTATES.indexOf(c.state));
    v.setUint8(o, c.id);
    v.setUint8(o + 1, (c.alive ? 1 : 0) | (c.air ? 2 : 0) | (c.boost > 0 ? 4 : 0) | (c.hidden ? 8 : 0) | (st << 4));
    v.setFloat32(o + 2, c.x, true); v.setFloat32(o + 6, c.z, true); v.setFloat32(o + 10, c.y || 0, true);
    const q = c.q || [0, 0, 0, 1];
    for (let k = 0; k < 4; k++) v.setInt16(o + 14 + k * 2, Math.round(Math.max(-1, Math.min(1, q[k])) * 32767), true);
    v.setUint8(o + 22, Math.min(255, Math.round((c.speed || 0) * 2)));
    v.setInt8(o + 23, Math.round(Math.max(-1, Math.min(1, c.steerSm || 0)) * 127));
  }
  return buf;
}
/** Decodifica em `into` (Map id -> carro): devolve o tempo da tela, ou -1 se o pacote nao e de estado. */
export function decodeViewState(buf, into) {
  const v = new DataView(buf);
  if (buf.byteLength < 6 || v.getUint8(0) !== VIEW_STATE) return -1;
  const n = v.getUint8(1);
  if (buf.byteLength < 6 + n * VIEW_CAR_BYTES) return -1;
  for (let i = 0; i < n; i++) {
    const o = 6 + i * VIEW_CAR_BYTES, id = v.getUint8(o), f = v.getUint8(o + 1);
    let c = into.get(id);
    if (!c) into.set(id, (c = { id, q: [0, 0, 0, 1] }));
    c.alive = !!(f & 1); c.air = !!(f & 2); c.boost = f & 4 ? 1 : 0; c.hidden = !!(f & 8); c.state = VSTATES[(f >> 4) & 7] || 'run';
    c.x = v.getFloat32(o + 2, true); c.z = v.getFloat32(o + 6, true); c.y = v.getFloat32(o + 10, true);
    for (let k = 0; k < 4; k++) c.q[k] = v.getInt16(o + 14 + k * 2, true) / 32767;
    c.speed = v.getUint8(o + 22) / 2; c.steerSm = v.getInt8(o + 23) / 127;
  }
  return v.getFloat32(2, true);
}
