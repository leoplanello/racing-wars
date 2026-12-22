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
export const ITEM_ICON = { nitro: '🚀', mine: '💣', missile: '🎯', whomp: '🧲', ice: '❄️', claw: '🦾', laser: '🔫', oil: '🛢️' };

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

/** Foto de perfil vinda do celular: emoji curto ou data URL de imagem pequena; qualquer outra coisa vira ''. */
const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const AVATAR_MAX = 12000;
export function cleanAvatar(a) {
  if (typeof a !== 'string') return '';
  if (a.startsWith('data:')) return a.length <= AVATAR_MAX && AVATAR_RE.test(a) ? a : '';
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
];
export const cleanBody = (value) => (Number.isInteger(value) && value >= 0 && value < CARS.length ? value : null);
export const carSvg = (i, hex) => `<svg viewBox="0 0 48 22" aria-hidden="true"><path d="${CARS[i].path}" fill="${hex}" fill-rule="evenodd" stroke="#fff" stroke-opacity=".6" stroke-linejoin="round"/><g fill="#15161b" stroke="#c9ced8" stroke-width="1.6"><circle cx="12" cy="16" r="4.4"/><circle cx="37" cy="16" r="4.4"/></g></svg>`;
