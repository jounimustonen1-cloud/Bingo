/* ============================================================
   YHTEYS: pelin luojan puhelin on palvelin
   1. Viestit kulkevat avointen välityspalvelinten kautta (Nostr), monen yhtä aikaa.
   2. Jos niihin ei saada yhteyttä, liittyjän puhelin avaa suoran yhteyden luojan
      puhelimeen (WebRTC, PeerJS esittelee puhelimet toisilleen). Suora yhteys on
      varareitti, koska selain voi kysyä siihen lupaa.
   Viestit salataan avaimella, joka lasketaan huonekoodista. Koodi on vain
   linkissä, joten välittäjät eivät näe nimiä.
   ============================================================ */
const RELAYS = ['wss://relay.primal.net', 'wss://nos.lol', 'wss://offchain.pub', 'wss://relay.ditto.pub', 'wss://nostr.mom', 'wss://soloco.nl', 'wss://nostr.data.haus'];
const PEERJS = 'kirjastot/peerjs-1.5.5.min.js', SECP = 'kirjastot/secp256k1-3.3.0.min.js';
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

/* ---------- välittäjä: avoimet Nostr-palvelimet (NIP-01) ----------
   Viesti on hetkellinen tapahtuma (kind 20000-29999): palvelin välittää sen
   heti kuuntelijoille eikä tallenna sitä. */
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const to64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const kindOf = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return 20000 + (h >>> 0) % 10000; };
let libs = {};
const lib = (src, ok) => libs[src] = libs[src] || new Promise((yes, no) => { if (ok()) return yes(); const s = document.createElement('script'); s.src = src; s.onload = yes; s.onerror = () => { delete libs[src]; no(new Error(src)); }; document.head.append(s); });
let signer = null;
async function eventOf(topic, data) {       // allekirjoitettu tapahtuma; avain arvotaan joka käynnillä uudestaan
  if (!signer) { await lib(SECP, () => window.schnorr); const sk = bytes(32); signer = { sk, pk: hex(schnorr.getPublicKey(sk)) }; }
  const e = { pubkey: signer.pk, created_at: Math.floor(now() / 1000), kind: kindOf(topic), tags: [['x', topic]], content: to64(data) };
  const id = new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));
  return JSON.stringify(['EVENT', { ...e, id: hex(id), sig: hex(await schnorr.signAsync(id, signer.sk)) }]);
}
class Relay {
  constructor(url, topic, got, change) { Object.assign(this, { url, topic, got, change, tries: 0, ready: false, dead: false, asked: 0, heard: 0 }); this.open(); }
  open() {
    if (this.dead) return; clearTimeout(this.again); this.asked = 0;
    let ws; try { ws = this.ws = new WebSocket(this.url); } catch { return this.later(); }
    const late = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => { ws.send(JSON.stringify(['REQ', 'bingo', { kinds: [kindOf(this.topic)], '#x': [this.topic], since: Math.floor(now() / 1000) - 60 }])); this.asked = Date.now(); };
    ws.onmessage = e => {
      if (this.ws !== ws) return; this.heard = Date.now(); this.asked = 0; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m[0] === 'EVENT' && m[2]?.tags?.some?.(t => t[0] === 'x' && t[1] === this.topic)) { try { this.got(from64(m[2].content)); } catch { /* ei meidän viestimme */ } }
      if (m[0] === 'EOSE' || m[0] === 'EVENT') { clearTimeout(late); if (!this.ready) { this.ready = true; this.tries = 0; this.change(); } }
      if (m[0] === 'CLOSED') { this.tries = Math.max(this.tries, 4); ws.close(); }       // palvelin ei ota kuuntelijaa, kokeillaan harvakseltaan
    };
    ws.onclose = () => { clearTimeout(late); if (this.ws !== ws) return; this.ready = false; this.change(); this.later(); };
  }
  later() { if (this.dead) return; clearTimeout(this.again); this.again = setTimeout(() => this.open(), Math.min(45000, 1200 * 2 ** this.tries++) * (.7 + Math.random() * .6)); }
  send(json) {
    if (!this.ready || this.ws.readyState !== 1) return;
    if (this.asked && Date.now() - this.asked > 12000) return this.wake(true);            // palvelin ei enää vastaa: verkko on vaihtunut
    try { this.ws.send(json); if (!this.asked) this.asked = Date.now(); } catch { /* suljettu, avataan uudelleen */ }
  }
  wake(force) { if (!force && this.ready && this.ws.readyState === 1 && Date.now() - this.heard < 20000) return; const old = this.ws; this.tries = 0; this.ready = false; this.open(); try { old?.close(); } catch { /* jo kiinni */ } }
  close() { this.dead = true; clearTimeout(this.again); try { this.ws?.close(); } catch { /* jo kiinni */ } }
}

/* ---------- suora yhteys puhelimesta toiseen ---------- */
class Direct {
  constructor(host, id, token, got, change) { Object.assign(this, { host, id, token, got, change, conns: new Set(), tries: 0, dead: false }); this.start(); }
  start() {
    if (this.dead) return; clearTimeout(this.again); this.peer?.destroy(); this.peer = null;
    if (!window.RTCPeerConnection) return;
    lib(PEERJS, () => window.Peer).then(() => {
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
      if (this.dead) return; this.key = key; this.to = topic + (host ? '-kaikki' : '-palvelin'); const take = via => data => this.take(data, via), tell = () => this.dead || this.change();
      this.relays = RELAYS.map(u => new Relay(u, topic + (host ? '-palvelin' : '-kaikki'), take('välittäjä'), tell));
      this.goDirect = () => { if (!this.direct && !this.dead) this.direct = new Direct(host, 'bingolive-' + topic, token, take('suora'), tell); };
      if (host) this.goDirect();                                              // luoja odottaa suoria yhteyksiä valmiiksi
    });
  }
  /* near: vain suoria yhteyksiä pitkin, jottei toistuva liikenne kuormita välittäjiä turhaan */
  async send(m, near) {
    await this.up; if (this.dead) return; const iv = bytes(12), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, utf8(JSON.stringify({ ...m, i: rid() })))), out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
    this.direct?.send(out); if (near || !this.relays.some(r => r.ready)) return;
    try { const e = await eventOf(this.to, out); for (const r of this.relays) r.send(e); } catch { /* allekirjoituskirjasto ei latautunut: suora yhteys riittää */ }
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
