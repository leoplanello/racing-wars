// Cliente WebSocket do host (tela principal).
import { decodeHostInput, HOST_INPUT, PAD_INPUT } from '/shared/protocol.js';
import { wsUrl } from '/shared/wsurl.js';

// STUN publicos gratuitos (multiplos para nao travar se um falhar em redes moveis); sem TURN: fallback via WebSocket.
export const ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export class HostNet {
  constructor(h) {
    this.h = h; // { onRoom, onConnect, onDisconnect, onMaster, onInput, onFrom, onStatus }
    this.ws = null;
    this.code = null;
    this.rec = { id: 0, steer: 0, buttons: 0, seq: 0 };
    this.retry = 0;
    this.rtcGen = 0;
    this.peers = new Map(); // deviceId -> { pc, chain, gen }
  }

  connect() {
    const cfg = window.RW || {};
    if (cfg.static && !cfg.relay) { this.h.onStatus?.('offline'); return; } // Pages sem relay: so teclado
    const ws = new WebSocket(wsUrl(document.baseURI, cfg.relay));
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      let code = null;
      try { code = sessionStorage.getItem('rw-room'); } catch {}
      ws.send(JSON.stringify({ t: 'host', code }));
      this.h.onStatus?.('online');
    };
    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') {
        const b = new Uint8Array(ev.data);
        if (b.length === 5 && b[0] === HOST_INPUT) this.h.onInput(decodeHostInput(b, this.rec));
        return;
      }
      const m = JSON.parse(ev.data);
      switch (m.t) {
        case 'room':
          this.code = m.code;
          try { sessionStorage.setItem('rw-room', m.code); } catch {}
          this.h.onRoom(m.code);
          break;
        case 'connect': this.rtcOpen(m.id); this.h.onConnect(m); break;
        case 'disconnect': this.rtcClose(m.id); this.h.onDisconnect(m); break;
        case 'master': this.h.onMaster(m.id); break;
        case 'from':
          if (m.data?.t === 'rtc') this.rtcSignal(m.id, m.data);
          else this.h.onFrom(m.id, m.data);
          break;
        case 'err': this.h.onStatus?.(m.reason === 'busy' ? 'busy' : 'offline'); break;
      }
    };
    ws.onclose = () => {
      for (const id of [...this.peers.keys()]) this.rtcClose(id);
      this.h.onStatus?.('offline');
      setTimeout(() => this.connect(), Math.min(4000, 400 * ++this.retry));
    };
    ws.onerror = () => ws.close();
  }

  /** Canal direto celular -> tela (sem passar pelo servidor): canais negociados id 0 ('input') e id 1 ('view'). */
  rtcOpen(id, attempt = 0) {
    if (typeof RTCPeerConnection === 'undefined') return;
    this.rtcClose(id);
    const gen = ++this.rtcGen;
    const pc = new RTCPeerConnection({ iceServers: ICE, iceCandidatePoolSize: 2, bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' });
    const peer = { pc, gen, chain: Promise.resolve(), dc: null, viewDc: null, remoteSet: false, pendingCands: [], retryT: 0, attempt };
    this.peers.set(id, peer);
    // negotiated: true elimina a corrida do ondatachannel em Android/Samsung/Xiaomi e abre 1 RTT mais rapido
    const dc = pc.createDataChannel('input', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    dc.binaryType = 'arraybuffer';
    peer.dc = dc;
    const viewDc = pc.createDataChannel('view', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    viewDc.binaryType = 'arraybuffer';
    peer.viewDc = viewDc;
    const pkt = new Uint8Array(5);
    pkt[0] = HOST_INPUT;
    pkt[1] = id;
    dc.onmessage = (ev) => {
      const b = new Uint8Array(ev.data);
      if (b.length !== 4 || b[0] !== PAD_INPUT) return;
      pkt.set(b.subarray(1), 2);
      this.h.onInput(decodeHostInput(pkt, this.rec));
    };
    const scheduleRetry = () => {
      if (this.peers.get(id) !== peer || peer.retryT || attempt >= 4) return;
      const delay = [5000, 12000, 25000, 45000][attempt] || 45000;
      peer.retryT = setTimeout(() => {
        peer.retryT = 0;
        if (this.peers.get(id) === peer && !this.hasDirect(id)) this.rtcOpen(id, attempt + 1);
      }, delay);
    };
    // Se o P2P nao fechar em 6 s (Wi-Fi/mDNS/Android), tenta de novo para nao ficar preso no relay
    peer.initT = setTimeout(() => {
      if (this.peers.get(id) === peer && !this.hasDirect(id)) scheduleRetry();
    }, 6000);
    dc.onopen = () => { clearTimeout(peer.initT); clearTimeout(peer.retryT); peer.retryT = 0; peer.attempt = 0; };
    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (this.peers.get(id) !== peer) return;
      if (st === 'failed' || st === 'disconnected' || st === 'closed') scheduleRetry();
    };
    pc.onicecandidate = (e) => e.candidate && this.sendTo(id, { t: 'rtc', gen, cand: e.candidate.toJSON() });
    pc.createOffer()
      .then((o) => pc.setLocalDescription(o))
      .then(() => this.sendTo(id, { t: 'rtc', gen, sdp: pc.localDescription.toJSON() }))
      .catch(() => scheduleRetry());
  }
  rtcSignal(id, m) {
    const peer = this.peers.get(id);
    if (!peer || (m.gen && m.gen !== peer.gen)) return;
    // Guarda candidatos que chegarem antes da resposta SDP (muito comum em celulares Android)
    if (m.cand && !peer.remoteSet) { peer.pendingCands.push(m.cand); return; }
    peer.chain = peer.chain.then(async () => {
      if (m.sdp) {
        await peer.pc.setRemoteDescription(m.sdp);
        peer.remoteSet = true;
        while (peer.pendingCands.length) {
          const c = peer.pendingCands.shift();
          try { await peer.pc.addIceCandidate(c); } catch {}
        }
      } else if (m.cand) {
        await peer.pc.addIceCandidate(m.cand);
      }
    }).catch(() => {});
  }
  rtcClose(id) {
    const p = this.peers.get(id);
    if (!p) return;
    clearTimeout(p.initT);
    clearTimeout(p.retryT);
    try { p.pc.close(); } catch {}
    this.peers.delete(id);
  }

  /** Canal direto aberto e saudavel com este celular? */
  hasDirect(id) {
    const p = this.peers.get(id);
    if (!p || p.dc?.readyState !== 'open') return false;
    const ice = p.pc?.iceConnectionState;
    return !ice || ice === 'connected' || ice === 'completed' || ice === 'checking' || ice === 'new';
  }
  /** WebSocket do host livre de congestionamento? (evita acumular pacotes 3D e atrasar o controle) */
  wsClear(maxBytes = 16384) { return !!(this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount <= maxBytes); }
  /** Binario pelo canal direto (estado da corrida para a camera do celular); usa o canal 'view' dedicado quando aberto. */
  sendDirect(id, buf) {
    const p = this.peers.get(id);
    const dc = p?.viewDc?.readyState === 'open' ? p.viewDc : p?.dc;
    if (!dc || dc.readyState !== 'open' || dc.bufferedAmount > 32 * 1024) return false;
    try { dc.send(buf); return true; } catch { return false; }
  }

  sendTo(id, data) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'to', id, data }));
  }
  sendAll(data) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'all', data }));
  }
  sendTelemetry(data) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'telemetry', data }));
  }
}
