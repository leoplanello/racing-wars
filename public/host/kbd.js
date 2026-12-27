// Teclado do host: navegacao de menu e jogador local (setas/AD + espaco).
// Tambem entende controle remoto de TV: TVs antigas mandam e.key 'Unidentified' (vale o keyCode) e o
// Voltar tem codigo proprio (webOS 461, Tizen 10009, Android 4).
const CODE = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 13: 'Enter', 27: 'Escape', 32: ' ', 461: 'Escape', 10009: 'Escape', 4: 'Escape' };
const BACK = new Set(['GoBack', 'BrowserBack', 'XF86Back', 'Back', 'Backspace', 'Esc']);
const keyOf = (e) => {
  if (e.code === 'Escape' || e.keyCode === 27) return 'Escape';
  const k = !e.key || e.key === 'Unidentified' ? CODE[e.keyCode] || '' : e.key;
  return BACK.has(k) ? 'Escape' : k === 'Left' || k === 'Right' || k === 'Up' || k === 'Down' ? 'Arrow' + k : k;
};

export class Keyboard {
  constructor() {
    this.left = false;
    this.right = false;
    this.last = 0; // ultima seta apertada
    this.tap = 0;
    this.fireQueued = false;
    this.trapQueued = false;
    this.onNav = null; // (k) => void
    this.onKey = null; // (letra) => void
    addEventListener('keydown', (e) => {
      const k = keyOf(e);
      // ESC funciona a qualquer momento (mesmo com foco em campo de texto ou botao)
      if (k === 'Escape') {
        e.preventDefault();
        if (e.target?.matches?.('input, textarea, select')) e.target.blur?.();
        if (!e.repeat) this.onNav?.('back');
        return;
      }
      if (e.target?.matches?.('input, textarea, select')) return; // digitando no painel de debug
      if (k.startsWith('Arrow')) e.preventDefault(); // setas nao rolam a pagina
      if (e.repeat) {
        if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
          this.onNav?.(k.slice(5).toLowerCase(), true);
        }
        return;
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { this.left = true; this.last = this.tap = -1; this.onNav?.('left'); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { this.right = true; this.last = this.tap = 1; this.onNav?.('right'); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') this.onNav?.('up');
      else if (k === 'ArrowDown' || k === 's' || k === 'S') this.onNav?.('down');
      else if (k === 'Enter') this.onNav?.('ok');
      else if (k === ' ') { this.fireQueued = true; this.onNav?.('ok'); e.preventDefault(); }
      else if (k === 'Shift' || k === 'e' || k === 'E') this.trapQueued = true; // armadilha
      else if (k.length === 1) this.onKey?.(k.toLowerCase());
    }, { capture: true });
    addEventListener('keyup', (e) => {
      const k = keyOf(e);
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.left = false;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') this.right = false;
    });
    // janela perde o foco (menu da TV, troca de app): solta as setas para o carro nao ficar virando sozinho
    addEventListener('blur', () => { this.left = this.right = false; });
  }
  get rev() { return this.left && this.right; } // as duas setas juntas = re
  get steer() { return this.rev ? this.last : (this.right ? 1 : 0) - (this.left ? 1 : 0); } // cruzadas, vale a ultima: igual ao celular (pad.js)
  takeSteer() { const s = this.steer || this.tap; this.tap = 0; return s; } // toque mais curto que um quadro da tela tambem conta
  takeFire() { const f = this.fireQueued; this.fireQueued = false; return f; }
  takeTrap() { const f = this.trapQueued; this.trapQueued = false; return f; }
}
