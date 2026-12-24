/* ============================================================
   YHTEYS: pelin luojan puhelin on palvelin
   Viestit kulkevat kahta reittiä yhtä aikaa, ja perille riittää toinen:
   1. suoraan puhelimesta toiseen (WebRTC, PeerJS esittelee puhelimet toisilleen)
   2. ilmaisten julkisten MQTT-välittäjien kautta, kun suora yhteys ei aukea
   Viestit salataan avaimella, joka lasketaan huonekoodista. Koodi on vain
   linkissä, joten välittäjät eivät näe nimiä.
   ============================================================ */
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const PEERJS = 'kirjastot/peerjs-1.5.5.min.js';
const ROOM_AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const utf8 = s => new TextEncoder().encode(s);
const bytes = n => crypto.getRandomValues(new Uint8Array(n));
const rid = (n = 8) => [...bytes(n)].map(b => (b % 36).toString(36)).join('');
const newRoom = () => [...bytes(8)].map(b => ROOM_AB[b & 31]).join('');
function roomOf(text) {                    // huonekoodi linkistä, viestistä tai käsin kirjoitettuna
  const t = String(text || ''), m = /#([A-HJ-NP-Z2-9]{8})(?![0-9A-Z])/i.exec(t), c = (m ? m[1] : t.replace(/[\s-]+/g, '')).toUpperCase();
  return /^[A-HJ-NP-Z2-9]{8}$/.test(c) ? c : null;
}
async function secrets(code) {
  const raw = await crypto.subtle.importKey('raw', utf8(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8('bingo-live/1'), iterations: 120000 }, raw, 512));
  return { key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), topic: [...bits.slice(32, 44)].map(b => b.toString(16).padStart(2, '0')).join('') };
}

/* ---------- välittäjä: pieni MQTT 3.1.1 -asiakas ---------- */
const mstr = s => { const b = utf8(s); return [b.length >> 8, b.length & 255, ...b]; };
class Relay {
  constructor(url, sub, pub, got, change) { Object.assign(this, { url, sub, pub, got, change, tries: 0, ready: false, dead: false }); this.open(); }
  open() {
    if (this.dead) return; clearTimeout(this.again); this.buf = new Uint8Array(0); this.heard = Date.now();
    let ws; try { ws = this.ws = new WebSocket(this.url, ['mqtt']); } catch { return this.later(); }
    ws.binaryType = 'arraybuffer'; const late = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => this.put(0x10, [...mstr('MQTT'), 4, 2, 0, 45, ...mstr('bl' + rid(14))]);
    ws.onmessage = e => { if (this.ws === ws) { this.heard = Date.now(); this.feed(new Uint8Array(e.data)); if (this.ready) clearTimeout(late); } };
    ws.onclose = () => { clearTimeout(late); if (this.ws !== ws) return; clearInterval(this.beat); this.ready = false; this.change(); this.later(); };
  }
  later() { if (this.dead) return; clearTimeout(this.again); this.again = setTimeout(() => this.open(), Math.min(20000, 1000 * 2 ** this.tries++) * (.7 + Math.random() * .6)); }
  put(head, body) {
    const len = []; let n = body.length; do { len.push(n % 128 | (n > 127 ? 128 : 0)); n = n / 128 | 0; } while (n);
    const out = new Uint8Array(1 + len.length + body.length); out[0] = head; out.set(len, 1); out.set(body, 1 + len.length);
    try { this.ws.send(out); } catch { /* yhteys ehti katketa, avataan uudelleen */ }
  }
  feed(part) {                             // paketit voivat tulla pätkinä tai useita kerralla
    let b = part, at = 0; if (this.buf.length) { b = new Uint8Array(this.buf.length + part.length); b.set(this.buf); b.set(part, this.buf.length); }
    while (b.length - at > 1) {
      let len = 0, i = at + 1, k = 0, x = 128;
      while (x & 128 && k < 4 && i < b.length) { x = b[i++]; len += (x & 127) * 128 ** k++; }
      if (x & 128 || b.length < i + len) break;
      this.packet(b[at], b.slice(i, i + len)); at = i + len;
    }
    this.buf = b.slice(at);
  }
  packet(head, body) {
    const type = head >> 4;
    if (type === 2) { if (body[1]) this.ws.close(); else this.put(0x82, [0, 1, ...mstr(this.sub), 0]); }
    else if (type === 9) { if (body[2] > 2) return this.ws.close(); this.ready = true; this.tries = 0; clearInterval(this.beat); this.beat = setInterval(() => this.ping(), 15000); this.change(); }
    else if (type === 3) { const n = body[0] << 8 | body[1]; this.got(body.slice(2 + n + (head & 6 ? 2 : 0))); }
  }
  ping() { if (Date.now() - this.heard > 40000) this.ws.close(); else this.put(0xC0, []); }
  send(data) { if (this.ready) this.put(0x30, [...mstr(this.pub), ...data]); }
  wake() { if (this.ready && this.ws.readyState === 1 && Date.now() - this.heard < 30000) return this.put(0xC0, []); this.tries = 0; const old = this.ws; this.ready = false; clearInterval(this.beat); this.open(); try { old?.close(); } catch { /* jo kiinni */ } }
  close() { this.dead = true; clearTimeout(this.again); clearInterval(this.beat); try { this.ws?.close(); } catch { /* jo kiinni */ } }
}

/* ---------- suora yhteys puhelimesta toiseen ---------- */
let peerLib = null;
const loadPeer = () => peerLib = peerLib || new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = PEERJS; s.onload = ok; s.onerror = () => { peerLib = null; no(); }; document.head.append(s); });
class Direct {
  constructor(host, id, token, got, change) { Object.assign(this, { host, id, token, got, change, conns: new Set(), tries: 0, dead: false }); this.start(); }
  start() {
    if (this.dead) return; clearTimeout(this.again); this.peer?.destroy(); this.peer = null;
    if (!window.RTCPeerConnection) return;
    loadPeer().then(() => {
      if (this.dead || this.peer) return;
      const p = this.peer = this.host ? new Peer(this.id, { debug: 0, token: this.token }) : new Peer({ debug: 0 });
      p.on('open', () => { this.tries = 0; this.open = true; this.change(); if (!this.host) this.dial(); });
      p.on('connection', c => this.add(c));
      p.on('disconnected', () => { this.open = false; this.change(); setTimeout(() => { if (this.peer === p && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { this.later(); } }, 1500); });
      p.on('error', e => { if (this.peer !== p) return; if (e.type === 'peer-unavailable') return this.redial(3500); if (e.type === 'webrtc') return; this.open = false; this.change(); this.later(); });
    }).catch(() => this.later());
  }
  later() { if (this.dead) return; clearTimeout(this.again); this.again = setTimeout(() => this.start(), Math.min(30000, 2500 * 1.7 ** this.tries++)); }
  redial(ms) { if (this.host || this.dead) return; clearTimeout(this.next); this.next = setTimeout(() => this.dial(), ms); }
  dial() {
    if (this.dead || !this.peer || this.peer.destroyed || [...this.conns].some(c => c.open)) return; if (this.peer.disconnected) return this.redial(2500);
    const c = this.peer.connect(this.id, { reliable: true, serialization: 'raw' }); if (!c) return this.redial(4000);
    this.add(c); clearTimeout(this.wait); this.wait = setTimeout(() => { if (!c.open) { c.close(); this.conns.delete(c); this.redial(3000); } }, 12000);
  }
  add(c) {
    const gone = () => { if (!this.conns.delete(c)) return; this.change(); this.redial(1500); };
    this.conns.add(c); c.on('open', () => this.change()); c.on('data', d => this.got(new Uint8Array(d))); c.on('close', gone); c.on('error', gone);
  }
  get live() { return [...this.conns].filter(c => c.open).length; }
  send(data) { for (const c of this.conns) if (c.open) try { c.send(data); } catch { /* katkennut yhteys poistuu listalta itse */ } }
  wake() { if (!this.peer || this.peer.destroyed) this.start(); else if (this.peer.disconnected) try { this.peer.reconnect(); } catch { this.start(); } if (!this.host) this.redial(200); }
  close() { this.dead = true; clearTimeout(this.again); clearTimeout(this.next); clearTimeout(this.wait); this.peer?.destroy(); }
}

/* ---------- molemmat reitit yhdessä ---------- */
class Net {
  constructor(code, host, token, got, change = () => {}) {
    Object.assign(this, { host, got, change, seen: new Set(), relays: [], direct: null, dead: false });
    this.up = secrets(code).then(({ key, topic }) => {
      if (this.dead) return; this.key = key; const take = via => data => this.take(data, via), to = 'bingolive/1/' + topic + '/', tell = () => this.dead || this.change();
      this.relays = RELAYS.map(u => new Relay(u, to + (host ? 'palvelin' : 'kaikki'), to + (host ? 'kaikki' : 'palvelin'), take('välittäjä'), tell));
      this.direct = new Direct(host, 'bingolive-' + topic, token, take('suora'), tell);
    });
  }
  async send(m) {
    await this.up; if (this.dead) return; const iv = bytes(12), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, utf8(JSON.stringify({ ...m, i: rid() })))), out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
    for (const r of this.relays) r.send(out); this.direct?.send(out);
  }
  async take(data, via) {
    if (data.length < 30 || data.length > 60000) return; let m;
    try { m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, this.key, data.slice(12)))); } catch { return; }
    if (this.dead || !m || typeof m !== 'object' || this.seen.has(m.i)) return;        // sama viesti tulee usein kahta reittiä
    this.seen.add(m.i); if (this.seen.size > 500) this.seen = new Set([...this.seen].slice(-250));
    this.got(m, via);
  }
  get status() { return { relays: this.relays.filter(r => r.ready).length, direct: this.direct?.live || 0, intro: !!this.direct?.open }; }
  get online() { const s = this.status; return s.relays > 0 || s.direct > 0 || (this.host && s.intro); }
  wake() { this.relays.forEach(r => r.wake()); this.direct?.wake(); }
  close() { this.dead = true; this.relays.forEach(r => r.close()); this.direct?.close(); }
}
