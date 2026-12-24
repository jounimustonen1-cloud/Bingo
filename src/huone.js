/* ============================================================
   HUONE: kuka on mukana ja milloin arvonta alkaa
   Pelin luojan puhelin pitää listaa ja lähettää tilanteen muille.
   Liittyjän puhelin kertoo nimensä ja kysyy kellonajan.

   Tilanne: { n: monesko peli, q: monesko muutos, run: arvonta käynnissä,
     title, emoji, mode, gap, rounds, seed: kortit, ball: pallot, start: alkuhetki,
     by: luojan nimi, p: [[puhelin, nimi, mukana kierroksesta, kortin avain], ...] }
   ============================================================ */
const SILENT = 46000;                       // näin kauan vaiennut puhelin on kadonnut
const FAR = 8e15;                           // odotushuoneessa alkuhetki on kaukana tulevaisuudessa
const seed30 = () => crypto.getRandomValues(new Uint32Array(1))[0] % 2 ** 30;
const clean = s => String(s ?? '').replace(/[\s\u200b-\u200f\u2028-\u202e\u2060-\u206f]+/g, ' ').trim();
const clip = (s, n) => [...clean(s)].slice(0, n).join('').trim();
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const phoneId = id => typeof id === 'string' && /^[a-z0-9]{4,12}$/.test(id);

function sane(m) {                          // verkosta tullut tilanne tarkistetaan aina ennen käyttöä
  if (!m || !int(m.n, 1, 1e6) || !int(m.q, 1, 1e9) || !int(m.emoji, 0, EMOJI.length - 1) || !int(m.mode, 0, MODES.length - 1) || !GAPS.includes(m.gap) || !ROUNDS.includes(m.rounds)
    || !int(m.seed, 0, 2 ** 30) || !int(m.ball, 0, 2 ** 30) || !int(m.start, 0, FAR) || !Array.isArray(m.p)) return null;
  const p = [], ids = new Set();
  for (const x of m.p.slice(0, MAX_PLAYERS)) if (Array.isArray(x) && phoneId(x[0]) && phoneId(x[3]) && !ids.has(x[0])) { ids.add(x[0]); p.push([x[0], clip(x[1], MAX_NAME) || 'Pelaaja', int(x[2], 0, 99) ? x[2] : 0, x[3]]); }
  return { n: m.n, q: m.q, run: !!m.run, title: clip(m.title, MAX_TITLE) || 'Bingo', emoji: m.emoji, mode: m.mode, gap: m.gap, rounds: m.rounds, seed: m.seed, ball: m.ball, start: m.start, by: clip(m.by, MAX_NAME), p };
}
const gameOf = (st, code) => ({ code: [code, st.n, st.run ? st.start : 'aula'].join('-'), seed: st.seed, ball: st.ball, start: st.run ? st.start : FAR, gap: st.gap, mode: st.mode, rounds: st.run ? st.rounds : 1,
  emoji: st.emoji, title: st.title, names: st.p.map(x => x[1]), from: st.p.map(x => x[2]), keys: st.p.map(x => x[3]) });

class Room {
  /* on: { change: tilanne muuttui, link: yhteys muuttui, joined: joku liittyi, refused: ei päästetty mukaan } */
  constructor(code, { host, id, state = null, on }) {
    Object.assign(this, { code, host, id, state, on, want: null, heard: 0, born: Date.now(), phones: new Map(), pings: [], sent: {}, dead: false, up: false });
    this.net = new Net(code, host, id + code.toLowerCase(), m => this.got(m), () => this.linked());
    this.timer = setInterval(() => this.tick(), 500);
  }
  every(what, ms) { const t = Date.now(); if (t - (this.sent[what] || 0) < ms) return false; this.sent[what] = t; return true; }
  linked() { if (this.dead) return; const s = this.net.status, up = this.net.online; if (up && (!this.up || s.direct !== this.direct)) { this.sent = {}; this.tick(); } this.up = up; this.direct = s.direct; this.on.link(); }
  get near() { return this.net.status.direct > 0; }
  get fresh() { return this.host || Date.now() - this.heard < 40000; }         // onko luojan puhelin juuri nyt tavoitettavissa
  mine() { return this.state ? this.state.p.findIndex(x => x[0] === this.id) : -1; }

  tick() {
    if (this.dead) return;
    if (this.host) {
      if (this.state && this.every('tila', 9000)) this.net.send({ t: 'tila', ...this.state }, true);
      const gone = this.state?.p.filter(x => this.lost(x[0])).length; if (gone !== this.gone) { this.gone = gone; this.on.link(); }
      return;
    }
    const st = this.state, t = Date.now(), quiet = t - Math.max(this.heard, this.born), gap = this.near ? 6000 : st?.run ? 45000 : 14000, ok = !!st && t - this.heard < gap * 2.3, near = ok && this.near;
    if (t - this.born > 9000 && (!this.net.online || !this.heard)) this.net.goDirect?.();      // välittäjät eivät auta: kokeillaan suoraan
    if (!this.net.online) return;
    if (this.every('moi', ok ? gap : quiet < 60000 ? 2500 : 7000)) this.net.send({ t: 'moi', id: this.id, n: st?.n, q: st?.q, near }, near);
    if (this.want && this.every('nimi', 2500)) this.net.send({ t: 'nimi', id: this.id, name: this.want });
    if (ok && this.every('aika', this.pings.length < 6 ? 700 : near ? 20000 : 60000)) this.net.send({ t: 'aika', id: this.id, a: Date.now(), near }, near);
    const fresh = this.fresh; if (fresh !== this.was) { this.was = fresh; this.on.link(); }
  }
  got(m) {
    if (this.dead) return;
    if (this.host) {
      if (!phoneId(m.id)) return; const was = this.lost(m.id); this.phones.set(m.id, Date.now()); if (was) this.on.link();
      if (m.t === 'moi') { const { n, q } = this.state; if (m.n !== n || m.q !== q) this.tell(300); else if (this.every(m.near ? 'lähi' : 'väli', 6000)) this.net.send({ t: 'olen', n, q }, m.near === true); }
      else if (m.t === 'nimi') this.admit(m.id, m.name);
      else if (m.t === 'pois' && !this.state.run) this.remove(m.id);
      else if (m.t === 'aika' && Number.isFinite(m.a)) this.net.send({ t: 'kello', to: m.id, a: m.a, h: shared(), o: clock.off }, m.near === true);
      return;
    }
    if (m.t === 'tila') {
      const st = sane(m), old = this.state; if (!st) return; this.heard = Date.now();
      if (old && (st.n < old.n || (st.n === old.n && st.q < old.q))) return;
      const me = st.p.find(x => x[0] === this.id); if (me && this.want && me[1].toLowerCase() === this.want.toLowerCase()) this.want = null;
      this.state = st; if (!old || st.n !== old.n || st.q !== old.q) this.on.change();
    } else if (m.t === 'olen') {
      this.heard = Date.now(); if (this.state && (m.n !== this.state.n || m.q !== this.state.q)) { this.sent.moi = 0; this.state.q > m.q && m.n === this.state.n || this.tick(); }
    } else if (m.t === 'kello' && m.to === this.id && Number.isFinite(m.a) && Number.isFinite(m.h)) {
      const b = Date.now(), rtt = b - m.a; if (rtt < 0 || rtt > 5000) return;
      this.pings = [...this.pings, { rtt, off: m.h - (m.a + b) / 2, b, o: m.o }].filter(x => b - x.b < 600000 && x.o === m.o).slice(-14);     // luojan kello tarkentui: vanhat näytteet pois
      const best = this.pings.reduce((p, x) => x.rtt < p.rtt ? x : p); clock.off = Math.round(best.off); clock.host = clock.synced = true;
    } else if (m.t === 'ei' && m.to === this.id && this.want) { this.want = null; this.on.refused(m.why); }
  }

  /* ---- liittyjä ---- */
  join(name) { this.want = clip(name, MAX_NAME); this.sent.nimi = 0; this.tick(); }
  bye() { if (!this.host && this.state && !this.state.run) this.net.send({ t: 'pois', id: this.id }); }

  /* ---- pelin luoja ---- */
  tell(wait = 40) { clearTimeout(this.soon); this.soon = setTimeout(() => { this.sent.tila = Date.now(); if (!this.dead) this.net.send({ t: 'tila', ...this.state }); }, wait); }
  edit(change) { Object.assign(this.state, change); this.state.q++; this.tell(); this.on.change(); }
  lost(id) { return id !== this.id && id[0] !== '0' && Date.now() - (this.phones.get(id) || this.born) > SILENT; }   // 0-alkuiset luoja on lisännyt itse, niillä ei ole puhelinta
  round() {                                 // mistä kierroksesta juuri nyt tullut pääsee mukaan
    const st = this.state; if (!st.run || shared() < st.start - 2500) return 0;
    const r = moment(plan(gameOf(st, this.code)), shared()).r + 1; return r < st.rounds ? r : 99;
  }
  admit(id, name) {
    const st = this.state; name = clip(name, MAX_NAME); if (!name) return;
    const me = st.p.find(x => x[0] === id), same = st.p.find(x => x[0] !== id && x[1].toLowerCase() === name.toLowerCase());
    if (same) {
      if (me || same[0] === this.id || (same[0][0] !== '0' && !this.lost(same[0]))) return this.net.send({ t: 'ei', to: id, why: 'nimi' });
      same[0] = id; this.on.joined(name, same[2]); return this.edit({});       // sama ihminen palasi toisella selaimella, tai luoja oli lisännyt hänet valmiiksi
    }
    if (me) { if (me[1] === name) return this.tell(); me[1] = name; return this.edit(id === this.id ? { by: name } : {}); }
    if (st.p.length >= MAX_PLAYERS) return this.net.send({ t: 'ei', to: id, why: 'tila' });
    const from = this.round(); st.p.push([id, name, from, rid(6)]); this.on.joined(name, from); this.edit({});
  }
  add(name) { name = clip(name, MAX_NAME); const st = this.state; if (!name || st.p.length >= MAX_PLAYERS || st.p.some(x => x[1].toLowerCase() === name.toLowerCase())) return false; this.admit('0' + rid(7), name); return true; }
  remove(id) { const p = this.state.p.filter(x => x[0] !== id); if (p.length !== this.state.p.length) this.edit({ p }); }
  begin() { this.edit({ run: true, ball: seed30(), start: shared() + 8000 }); }
  again() { this.edit({ n: this.state.n + 1, run: false, seed: seed30(), ball: 0, start: 0, p: this.state.p.map(x => [x[0], x[1], 0, x[3]]) }); }

  wake() { this.net.wake(); this.sent = {}; if (this.host && this.state) this.tell(400); }
  close() { this.dead = true; clearInterval(this.timer); clearTimeout(this.soon); setTimeout(() => this.net.close(), 400); }
}
