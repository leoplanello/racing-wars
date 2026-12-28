// Icones do jogo em SVG (1.0.0): nada de emoji em nenhuma tela. Todos em grade 24x24, cor por `currentColor`
// (o CSS escolhe), e o SVG ocupa 100% da caixa onde entra, entao nunca vaza do botao.
// icon(nome, classe) devolve o <svg>; ICONS[nome] e o desenho cru (para canvas: iconImage).

const S = (d) => `<path d="${d}"/>`; // preenchido
const L = (d, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; // traco
const C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const CL = (x, y, r, w = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;

export const ICONS = {
  // ---------- poderes
  nitro: S('M9 2h6v2h-1v2.2c2.4.8 4 3 4 5.6V20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8.2c0-2.6 1.6-4.8 4-5.6V4H9z') + `<path d="M12 10.5c1.6 1.4 2.4 2.7 2.4 4.1a2.4 2.4 0 0 1-4.8 0c0-.9.4-1.7 1.1-2.4.2.8.6 1.2 1.1 1.3-.3-1.1-.2-2 .2-3z" fill="#000" fill-opacity=".35"/>`,
  mine: C(12, 13, 6.2) + S('M11 2.5h2v3.6h-2zM11 19.9h2v2.6h-2zM2.5 12h3.6v2H2.5zM17.9 12h3.6v2h-3.6zM5.1 5.6l1.4-1.4 2.5 2.5-1.4 1.4zM15 17.5l1.4-1.4 2.5 2.5-1.4 1.4zM17.5 4.2l1.4 1.4-2.5 2.5-1.4-1.4zM5.1 18.6l2.5-2.5 1.4 1.4-2.5 2.5z') + `<circle cx="10" cy="11" r="1.6" fill="#fff" fill-opacity=".55"/>`,
  missile: S('M20.8 3.2c-3.6-.4-7 .9-9.6 3.5L7.5 10.4l-3.9.6L2 12.6l4.3 1.2 3.9 3.9L11.4 22l1.6-1.6.6-3.9 3.7-3.7c2.6-2.6 3.9-6 3.5-9.6z') + `<circle cx="15.6" cy="8.4" r="1.7" fill="#000" fill-opacity=".35"/>` + S('M5.6 15.6l2.8 2.8-3.9 2.6-1.5-1.5z'),
  whomp: C(12, 12, 3) + L('M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4M3.5 3.5a12 12 0 0 0 0 17M20.5 3.5a12 12 0 0 1 0 17'),
  ice: L('M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 3.8L12 6l3-2.2M9 20.2l3-2.2 3 2.2M3.6 10.4L6 12l-2.4 1.6M20.4 10.4L18 12l2.4 1.6', 1.9),
  claw: S('M10 2h4v6h-4z') + L('M12 8v3M12 11c-4 0-6.5 2.6-6.5 6.2 0 1.6.7 3 1.7 3.8M12 11c4 0 6.5 2.6 6.5 6.2 0 1.6-.7 3-1.7 3.8M12 11v7.5', 2.4) + C(12, 11, 2),
  laser: S('M2 8.5h12.5l2.2-2.2H21v7.4h-4.3l-2.2-2.2H9.2L7.5 15H4.4l1.2-3.5H2z') + `<path d="M15 22l1.8-6.2M19 21l.6-4.6M11 21.8l3-5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`,
  oil: S('M12 2.5S5.5 10 5.5 14.4a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5z') + `<path d="M9 14.5a3 3 0 0 0 3 3" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>`,
  // ---------- acoes e cenario
  tree: S('M12 1.5l5.5 7.2h-2.6l4.2 5.6h-2.8l4.2 5.7H3.5l4.2-5.7H4.9l4.2-5.6H6.5z') + S('M10.8 19.5h2.4V23h-2.4z'),
  blast: S('M12 1l2.3 5.4 5.5-2.2-2.2 5.5L23 12l-5.4 2.3 2.2 5.5-5.5-2.2L12 23l-2.3-5.4-5.5 2.2 2.2-5.5L1 12l5.4-2.3-2.2-5.5 5.5 2.2z') + `<circle cx="12" cy="12" r="4" fill="#fff" fill-opacity=".45"/>`,
  shortcut: L('M6 21v-8a6 6 0 0 1 6-6h6', 2.8) + S('M15 2.5L21.5 7 15 11.5z') + `<path d="M6 11.5V3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".45"/>`,
  demolish: S('M2.5 20h19v2.2h-19z') + S('M4.5 19.5V8l4.2-2v13.5z') + S('M10 19.5v-8l4-2.4v10.4z') + S('M15.2 19.5v-5.2l3.4-1.5v6.7z') + S('M16.6 1.6l1.3 2.7 2.9-.8-1.4 2.6 2.4 1.6-2.9.5.3 2.9-2.4-1.7-2.3 1.7.4-2.9-2.9-.5 2.4-1.6-1.4-2.6 2.9.8z'),
  star: S('M12 2l2.9 6.4 7 .7-5.3 4.7 1.5 6.9L12 17.1l-6.1 3.6 1.5-6.9-5.3-4.7 7-.7z'),
  warning: S('M12 2.5L1.5 21h21zm-1.2 6h2.4l-.3 6.5h-1.8zm1.2 8.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z'),
  skull: S('M12 2C7 2 3.5 5.6 3.5 10.2c0 2.8 1.3 4.9 3.3 6.1V20a1 1 0 0 0 1 1h1.7v-2h1.6v2h1.8v-2h1.6v2h1.7a1 1 0 0 0 1-1v-3.7c2-1.2 3.3-3.3 3.3-6.1C20.5 5.6 17 2 12 2z') + `<circle cx="8.6" cy="11" r="2.2" fill="#000" fill-opacity=".55"/><circle cx="15.4" cy="11" r="2.2" fill="#000" fill-opacity=".55"/>`,
  trophy: S('M7 2h10v2h4v3a5 5 0 0 1-4.6 5 5.5 5.5 0 0 1-3.4 3v3h3v3H8v-3h3v-3a5.5 5.5 0 0 1-3.4-3A5 5 0 0 1 3 7V4h4zm0 4H5v1a3 3 0 0 0 2 2.8zm10 0v3.8A3 3 0 0 0 19 7V6z'),
  crown: S('M2.5 7.5l5 4 4.5-7 4.5 7 5-4-2 11.5h-15zM5 20.5h14V22H5z'),
  // ---------- copas
  flag: S('M4 2h2v20H4z') + S('M7 3h3v3H7zM13 3h3v3h-3zM10 6h3v3h-3zM16 6h3v3h-3zM7 9h3v3H7zM13 9h3v3h-3z') + `<path d="M7 3h12v9H7z" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
  bolt: S('M13.5 1.5L4 13.5h6.5L9 22.5l10-12.5h-6.6z'),
  // ---------- pistas
  bridge: S('M1 15h22v2.5H1z') + L('M3 15V9.5c3 0 6-2 9-4.5 3 2.5 6 4.5 9 4.5V15M7 15v-4.2M12 15V6.5M17 15v-4.2', 1.8) + S('M3 17.5h2V22H3zM19 17.5h2V22h-2z'),
  mountain: S('M1 21L9 6.5l3.8 6.4 2.5-3.6L23 21z') + `<path d="M9 6.5l2.2 3.8-1.4 1-.8-1.4-1 1.6-1.4-.8z" fill="#fff" fill-opacity=".7"/>`,
  wheat: L('M12 22V7', 1.8) + S('M12 3.5c1.6 1.2 1.6 3.4 0 4.6-1.6-1.2-1.6-3.4 0-4.6zM12 8.5c2-.4 3.6.8 3.8 2.8-2 .4-3.6-.8-3.8-2.8zM12 8.5c-2-.4-3.6.8-3.8 2.8 2 .4 3.6-.8 3.8-2.8zM12 12.8c2-.4 3.6.8 3.8 2.8-2 .4-3.6-.8-3.8-2.8zM12 12.8c-2-.4-3.6.8-3.8 2.8 2 .4 3.6-.8 3.8-2.8z'),
  snow: L('M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 3.8L12 6l3-2.2M9 20.2l3-2.2 3 2.2M3.6 10.4L6 12l-2.4 1.6M20.4 10.4L18 12l2.4 1.6', 1.9),
  wave: S('M1 14.5c2.2-4.8 6-8 10.6-8 3.2 0 5.6 1.6 6.8 4-2.4-.9-5 .1-5.6 2.4 1.6-.8 3.4-.4 4.4.8 1.6-1 3.6-.9 5.8.8v5H1z') + L('M1 21c1.8 0 1.8-1.2 3.6-1.2S6.4 21 8.2 21s1.8-1.2 3.6-1.2S13.6 21 15.4 21s1.8-1.2 3.6-1.2S20.8 21 23 21', 1.4),
  cactus: S('M10 22V5.5a2 2 0 0 1 4 0V22zM14 13h2.2a1.3 1.3 0 0 0 1.3-1.3V8.5a1.5 1.5 0 0 1 3 0v3.6a4 4 0 0 1-4 4H14zM10 15H7.8a4 4 0 0 1-4-4V8.8a1.5 1.5 0 0 1 3 0v2.4a1.3 1.3 0 0 0 1.3 1.3H10z') + S('M7 21.5h10V23H7z'),
  ring: CL(12, 12, 8.2, 3.2) + `<circle cx="12" cy="12" r="8.2" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1" stroke-dasharray="3 5"/>`,
  // ---------- interface
  music: S('M9 4.5l11-2.3v13.5a3 3 0 1 1-2-2.8V7.6l-7 1.5v9.1a3 3 0 1 1-2-2.8z'),
  musicOff: S('M9 4.5l11-2.3v13.5a3 3 0 1 1-2-2.8V7.6l-7 1.5v9.1a3 3 0 1 1-2-2.8z') + L('M3 3l18 18', 2.4),
  sound: S('M3 9h4l5-4.5v15L7 15H3z') + L('M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6'),
  soundOff: S('M3 9h4l5-4.5v15L7 15H3z') + L('M16 9l5 6M21 9l-5 6'),
  soundLow: S('M3 9h4l5-4.5v15L7 15H3z') + L('M15.5 8.5a5 5 0 0 1 0 7'),
  video: S('M2 6.5h13a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM17 10.5l6-3.5v10l-6-3.5z'),
  gamepad: S('M7 6.5h10a5.5 5.5 0 0 1 5.4 6.6l-.9 4.4a2.5 2.5 0 0 1-4.3 1.2L14.8 16H9.2l-2.4 2.7a2.5 2.5 0 0 1-4.3-1.2l-.9-4.4A5.5 5.5 0 0 1 7 6.5z') + `<path d="M7.5 9.5v4M5.5 11.5h4" stroke="#000" stroke-opacity=".5" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="10.5" r="1.2" fill="#000" fill-opacity=".5"/><circle cx="18" cy="12.8" r="1.2" fill="#000" fill-opacity=".5"/>`,
  phone: S('M7 1.5h10a2 2 0 0 1 2 2v17a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-17a2 2 0 0 1 2-2z') + `<rect x="7" y="4" width="10" height="14" rx=".6" fill="#000" fill-opacity=".45"/><circle cx="12" cy="20.2" r="1" fill="#000" fill-opacity=".45"/>`,
  monitor: S('M2.5 3h19a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-19A1.5 1.5 0 0 1 1 15.5v-11A1.5 1.5 0 0 1 2.5 3zM9 17h6l1 3.5H8z') + `<rect x="3" y="5" width="18" height="10" rx=".5" fill="#000" fill-opacity=".45"/>`,
  bot: S('M11 1.5h2v3h5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2h5zM1 9.5h2v5H1zM21 9.5h2v5h-2zM8 20h8v2.5H8z') + `<circle cx="8.8" cy="10.5" r="1.9" fill="#000" fill-opacity=".55"/><circle cx="15.2" cy="10.5" r="1.9" fill="#000" fill-opacity=".55"/><rect x="8" y="14" width="8" height="1.8" rx=".9" fill="#000" fill-opacity=".55"/>`,
  keyboard: S('M2 6h20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z') + `<path d="M4 9h2M8 9h2M12 9h2M16 9h2M20 9h0M5 12h2M9 12h2M13 12h2M17 12h2M7 15h10" stroke="#000" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/>`,
  photo: S('M8.5 4h7l1.6 2.5H21a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 21 20.5H3A1.5 1.5 0 0 1 1.5 19V8A1.5 1.5 0 0 1 3 6.5h3.9z') + `<circle cx="12" cy="13" r="4.2" fill="#000" fill-opacity=".45"/><circle cx="12" cy="13" r="2.4" fill="currentColor"/>`,
  folder: S('M2 5.5A1.5 1.5 0 0 1 3.5 4h5.6l2 2.5h9.4A1.5 1.5 0 0 1 22 8v10.5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5z'),
  lock: S('M6 10V7.5a6 6 0 0 1 12 0V10h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2.5 0h7V7.5a3.5 3.5 0 0 0-7 0z'),
  fullscreen: L('M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6', 2.4),
  edit: S('M15.5 3.5l5 5L9 20l-6 1.5L4.5 15.5zM13.8 5.2l5 5'),
  close: L('M5 5l14 14M19 5L5 19', 2.8),
  left: S('M16.5 3.5v17L4 12z'),
  right: S('M7.5 3.5v17L20 12z'),
  up: S('M3.5 16.5h17L12 4z'),
  down: S('M3.5 7.5h17L12 20z'),
  play: S('M7 3.5v17L20 12z'),
  next: S('M3 4v16l9-8zM12 4v16l9-8z'),
  dot: C(12, 12, 6),
  check: L('M4 12.5l5 5L20 6.5', 3),
  cross: L('M6 6l12 12M18 6L6 18', 3),
  user: C(12, 7.5, 4.5) + S('M3 21.5c.6-4.8 4.3-8 9-8s8.4 3.2 9 8z'),
  share: L('M12 3v12M7 8l5-5 5 5M5 13v7h14v-7', 2.2),
  addhome: L('M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 8v8M8 12h8', 2.2),
  // ---------- avatares do perfil (av:nome)
  'av:capacete': S('M12 2.5a9.5 9.5 0 0 0-9.5 9.5v4.5A2.5 2.5 0 0 0 5 19h10.5l2.5 2.5H21v-9.5A9.5 9.5 0 0 0 12 2.5z') + `<path d="M8 9.5h12.5v4.5H11a3 3 0 0 1-3-3z" fill="#000" fill-opacity=".55"/><path d="M4 6l7 3" stroke="#fff" stroke-opacity=".5" stroke-width="1.6"/>`,
  'av:estrela': S('M12 2l2.9 6.4 7 .7-5.3 4.7 1.5 6.9L12 17.1l-6.1 3.6 1.5-6.9-5.3-4.7 7-.7z'),
  'av:fogo': S('M12.5 1.5c.6 3.3 4.5 5.4 5.5 9.4a7 7 0 1 1-13.4 2.5c.2-2.3 1.4-3.9 2.6-5.1.2 1.6.9 2.9 2 3.5-.6-3.7 1.2-7.2 3.3-10.3z') + `<path d="M12 12.5c1.8 1.6 2.7 3 2.7 4.5a2.7 2.7 0 0 1-5.4 0c0-1 .4-1.9 1.2-2.7.2.9.7 1.4 1.2 1.5-.3-1.2-.2-2.2.3-3.3z" fill="#fff" fill-opacity=".5"/>`,
  'av:raio': S('M13.5 1.5L4 13.5h6.5L9 22.5l10-12.5h-6.6z'),
  'av:coroa': S('M2.5 7.5l5 4 4.5-7 4.5 7 5-4-2 11.5h-15zM5 20.5h14V22H5z'),
  'av:caveira': S('M12 2C7 2 3.5 5.6 3.5 10.2c0 2.8 1.3 4.9 3.3 6.1V20a1 1 0 0 0 1 1h1.7v-2h1.6v2h1.8v-2h1.6v2h1.7a1 1 0 0 0 1-1v-3.7c2-1.2 3.3-3.3 3.3-6.1C20.5 5.6 17 2 12 2z') + `<circle cx="8.6" cy="11" r="2.2" fill="#000" fill-opacity=".55"/><circle cx="15.4" cy="11" r="2.2" fill="#000" fill-opacity=".55"/>`,
  'av:fantasma': S('M12 2a8 8 0 0 0-8 8v12l2.7-2 2.6 2 2.7-2 2.7 2 2.6-2L20 22V10a8 8 0 0 0-8-8z') + `<circle cx="9" cy="10" r="1.8" fill="#000" fill-opacity=".6"/><circle cx="15" cy="10" r="1.8" fill="#000" fill-opacity=".6"/><ellipse cx="12" cy="14.6" rx="1.6" ry="2" fill="#000" fill-opacity=".6"/>`,
  'av:alien': S('M12 2C6.8 2 3 5.8 3 10.5 3 16 8 22 12 22s9-6 9-11.5C21 5.8 17.2 2 12 2z') + `<path d="M6.2 10.5c2.4-.2 4.2 1.2 4.6 3.6-2.4.3-4.3-1.2-4.6-3.6zM17.8 10.5c-2.4-.2-4.2 1.2-4.6 3.6 2.4.3 4.3-1.2 4.6-3.6z" fill="#000" fill-opacity=".65"/>`,
  'av:robo': S('M11 1.5h2v3h5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2h5zM1 9.5h2v5H1zM21 9.5h2v5h-2zM8 20h8v2.5H8z') + `<circle cx="8.8" cy="10.5" r="1.9" fill="#000" fill-opacity=".55"/><circle cx="15.2" cy="10.5" r="1.9" fill="#000" fill-opacity=".55"/><rect x="8" y="14" width="8" height="1.8" rx=".9" fill="#000" fill-opacity=".55"/>`,
  'av:gato': S('M3 2.5l5 4.2a10 10 0 0 1 8 0l5-4.2V13a9 9 0 0 1-18 0z') + `<ellipse cx="8.5" cy="12" rx="1.5" ry="2" fill="#000" fill-opacity=".6"/><ellipse cx="15.5" cy="12" rx="1.5" ry="2" fill="#000" fill-opacity=".6"/><path d="M11 15.5h2L12 17z" fill="#000" fill-opacity=".6"/>`,
  'av:raposa': S('M2 3l6 4.5h8L22 3l-1 8.5c-.9 5.7-4.5 10-9 10.5-4.5-.5-8.1-4.8-9-10.5z') + `<path d="M5 12c2.3 0 4.5 1.8 7 5.5 2.5-3.7 4.7-5.5 7-5.5-1 4.8-3.8 8-7 8.4-3.2-.4-6-3.6-7-8.4z" fill="#fff" fill-opacity=".55"/><circle cx="8.6" cy="11.3" r="1.3" fill="#000" fill-opacity=".65"/><circle cx="15.4" cy="11.3" r="1.3" fill="#000" fill-opacity=".65"/>`,
  'av:chapeu': S('M8.5 4.5c1.2-.6 2.4.4 3.5.4s2.3-1 3.5-.4c1.4.7 1.7 4.6 1.9 8.2 1.8.3 3.4.8 4.6 1.6-1.2 2.3-5.4 3.7-10 3.7s-8.8-1.4-10-3.7c1.2-.8 2.8-1.3 4.6-1.6.2-3.6.5-7.5 1.9-8.2z') + `<path d="M6.8 11.5c3.4.7 7 .7 10.4 0" stroke="#000" stroke-opacity=".5" stroke-width="1.6" fill="none"/>`,
};

export const AVATARS = Object.keys(ICONS).filter((k) => k.startsWith('av:'));

/** <svg> do icone. Sem nome conhecido devolve '' (quem chama decide o que mostrar). */
export function icon(name, cls = 'ic') {
  const d = ICONS[name];
  return d ? `<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">${d}</svg>` : '';
}

/** Imagem do icone para desenhar num canvas (textura 3D): cor fixa. */
export function iconImage(name, color = '#fff') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}" color="${color}">${ICONS[name] || ''}</svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return img;
}

/** Avatar do perfil: foto, avatar desenhado (av:nome) ou o capacete padrao (texto antigo/emoji nao aparece mais). */
export function avatarSvg(a) {
  return icon(a && ICONS[a] && a.startsWith('av:') ? a : 'av:capacete', 'ic av');
}
