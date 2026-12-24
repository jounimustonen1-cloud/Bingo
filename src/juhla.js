/* ============================================================
   JUHLA JA ÄÄNET: konfetti, ilotulitus, tehosteet, kuuluttaja
   ============================================================ */
const fx = {
  c: null, g: null, list: [], w: 0, h: 0, next: 0, dirty: false,
  init() { this.c = $('#fx'); this.g = this.c.getContext('2d'); this.size(); },
  size() { const d = Math.min(devicePixelRatio || 1, 1.5); this.d = d; this.w = innerWidth; this.h = innerHeight; this.c.width = this.w * d; this.c.height = this.h * d; },
  paper(n, x, y, angle, spread, power) {
    if (calm) return;
    const cols = ['#ffcf4a', '#ff9f1c', '#ff6a5b', '#62e2e6', '#a044f0', '#fff1b8'];
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - .5) * spread, v = power * (.45 + Math.random() * .75);
      this.list.push({ k: 'c', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * 9, p: Math.random() * 6, vp: 5 + Math.random() * 9, w: 5 + Math.random() * 6, h: 8 + Math.random() * 9, c: cols[Math.random() * cols.length | 0], life: 4.5 + Math.random() * 2 });
    }
  },
  rocket() {
    const x = this.w * (.12 + Math.random() * .76);
    this.list.push({ k: 'r', x, y: this.h + 10, vx: (Math.random() - .5) * 60, vy: -this.h * (.95 + Math.random() * .25), top: this.h * (.10 + Math.random() * .34), c: ['255,200,80', '255,120,96', '98,226,230', '190,120,255', '255,240,190'][Math.random() * 5 | 0], life: 3 });
  },
  burst(x, y, c) {
    const n = 64, R = Math.min(this.w, this.h) * (.42 + Math.random() * .28);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .1, v = R * (.72 + Math.random() * .38) * (i % 3 ? 1 : .55), m = .9 + Math.random() * .7; this.list.push({ k: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: i % 7 ? c : '255,255,255', life: m, max: m }); }
    this.list.push({ k: 'f', x, y, c, life: .35, max: .35, R }); snd.boom(.5 + Math.random() * .5, x / this.w * 2 - 1);
  },
  frame(dt, party) {
    if (party && !calm && (this.next -= dt) <= 0) { this.rocket(); if (Math.random() < .35) this.rocket(); this.next = .4 + Math.random() * .5; }
    const g = this.g, L = this.list;
    if (!L.length) { if (this.dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.c.width, this.c.height); this.dirty = false; } return; }
    this.dirty = true; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const o of L) {
      o.life -= dt;
      if (o.k === 'c') continue;
      if (o.k === 'f') { const a = o.life / o.max, gr = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.R * .7); gr.addColorStop(0, `rgba(${o.c},${.55 * a})`); gr.addColorStop(1, `rgba(${o.c},0)`); g.fillStyle = gr; g.fillRect(o.x - o.R, o.y - o.R, o.R * 2, o.R * 2); continue; }
      if (o.k === 's') { const f = Math.exp(-dt * 2.1); o.vx *= f; o.vy = o.vy * f + 150 * dt; }
      o.x += o.vx * dt; o.y += o.vy * dt;
      const a = o.k === 's' ? clamp(o.life / o.max * 1.5) : 1, q = o.k === 's' ? .05 : .06;
      g.strokeStyle = `rgba(${o.c},${a})`; g.lineWidth = o.k === 's' ? 2.4 : 3.2; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x - o.vx * q, o.y - o.vy * q); g.stroke();
      if (o.k === 'r' && o.y < o.top) { o.life = 0; this.burst(o.x, o.y, o.c); }
    }
    g.globalCompositeOperation = 'source-over';
    for (const o of L) if (o.k === 'c') {
      const f = Math.exp(-dt * 1.5); o.vx = o.vx * f + Math.sin(o.p) * 26 * dt; o.vy = o.vy * f + 330 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.vr * dt; o.p += o.vp * dt;
      if (o.y > this.h + 30) o.life = 0;
      const s = Math.cos(o.p), d = this.d, C = Math.cos(o.r), S = Math.sin(o.r); g.setTransform(C * d, S * d, -S * s * d, C * s * d, o.x * d, o.y * d); g.globalAlpha = clamp(o.life); g.fillStyle = o.c; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
    }
    g.globalAlpha = 1; this.list = this.list.filter(o => o.life > 0);
  },
};

/* Äänet ovat oikeita tallenteita kahdessa tiedostossa. Luvut: aloituskohta ja kesto sekunteina.
   aanet.mp3: muovinoppien kolahdukset (@3d-dice/dice-box-threejs, MIT, (c) 2022 3D Dice), hurraava yleisö
   (Freesound 221567 ja 221568, AlaskaRobotics, CC0), ilotulitus (Freesound 117615, soundmary, CC0),
   rumpu, kellot ja tikitys (SFX Kit by Wyzowl, CC0).
   kuuluttaja-jarmo.mp3: ElevenLabs, ääni "Jarmo - Energetic, Persuasive Announcer".
   MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
   associated documentation files, to deal in the Software without restriction, including without limitation the rights
   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, subject to the
   condition that the above copyright notice and this permission notice shall be included in all copies or substantial
   portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND. */
const SOUNDS = {
  aanet: {"osuma0":[0.51,0.2241], "osuma1":[0.8541,0.2536], "osuma2":[1.2277,0.2386], "osuma3":[1.5863,0.21], "osuma4":[1.9163,0.21], "osuma5":[2.2463,0.21], "osuma6":[2.5763,0.21], "osuma7":[2.9062,0.2698], "osuma8":[3.296,0.21], "osuma9":[3.626,0.21], "hakki0":[3.956,0.3439], "hakki1":[4.4198,0.2678], "hakki2":[4.8076,0.2619], "hakki3":[5.1895,0.255], "kolina":[5.7144,3.6], "putki":[9.5844,1.3], "ulos":[11.0044,0.491], "paljastus":[11.6154,2.3], "oma":[14.0354,1.0465], "tikki":[15.2019,0.09], "kipina":[15.4119,0.16], "pamaus0":[15.6919,1.6091], "pamaus1":[17.4209,1.6091], "pamaus2":[19.15,1.5091], "yleiso":[20.7791,4.5]},
  kuuluttaja: {"1":[0.51,1.042], "2":[1.682,0.88], "3":[2.692,0.801], "4":[3.623,0.848], "5":[4.601,1.023], "6":[5.754,0.969], "7":[6.852,1.082], "8":[8.065,1.202], "9":[9.397,1.341], "10":[10.868,1.192], "11":[12.19,1.278], "12":[13.598,1.467], "13":[15.195,1.414], "14":[16.739,1.542], "15":[18.411,1.418], "16":[19.959,1.113], "17":[21.202,1.503], "18":[22.835,1.231], "19":[24.196,1.272], "20":[25.598,1.183], "21":[26.91,1.544], "22":[28.584,1.475], "23":[30.189,1.494], "24":[31.814,1.47], "25":[33.414,1.482], "26":[35.025,1.506], "27":[36.662,1.485], "28":[38.277,1.667], "29":[40.074,1.419], "30":[41.624,1.127], "31":[42.881,1.678], "32":[44.689,1.516], "33":[46.335,1.587], "34":[48.052,1.608], "35":[49.79,1.653], "36":[51.573,1.609], "37":[53.312,1.653], "38":[55.095,2.03], "39":[57.255,1.939], "40":[59.325,1.629], "41":[61.083,1.392], "42":[62.606,1.488], "43":[64.223,1.915], "44":[66.268,1.613], "45":[68.011,1.767], "46":[69.908,2.085], "47":[72.123,1.875], "48":[74.128,1.79], "49":[76.048,1.913], "50":[78.091,1.488], "51":[79.709,1.505], "52":[81.344,1.617], "53":[83.091,1.72], "54":[84.941,1.667], "55":[86.738,1.606], "56":[88.474,1.512], "57":[90.115,1.694], "58":[91.939,1.676], "59":[93.745,1.705], "60":[95.58,1.196], "61":[96.906,1.616], "62":[98.653,1.635], "63":[100.417,1.489], "64":[102.036,1.538], "65":[103.704,1.557], "66":[105.392,1.627], "67":[107.149,1.866], "68":[109.145,1.803], "69":[111.078,1.864], "70":[113.072,1.549], "71":[114.751,1.787], "72":[116.668,1.759], "73":[118.557,1.691], "74":[120.378,1.643], "75":[122.151,1.613], "alku":[123.894,2.336], "voitto1":[126.36,2.324], "voitto2":[128.813,2.291], "voitto3":[131.234,2.396], "voitto9":[133.761,3.394], "kierros":[137.284,1.746], "loppu":[139.16,2.361]},
};
const FILES = { aanet: 'aanet.mp3', kuuluttaja: 'kuuluttaja-jarmo.mp3' };
const any = n => Math.random() * n | 0;
const snd = {
  ctx: null, on: true, voice: false, bank: {}, wait: {}, budget: 0,
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = this.ctx = new C(), comp = this.end = c.createDynamicsCompressor(), soft = c.createWaveShaper(); this.out = c.createGain(); this.out.connect(comp);
      comp.threshold.value = -15; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .22;
      soft.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.15) * .93); comp.connect(soft); soft.connect(c.destination); this.last = soft;   // pehmeä rajoitin, ei säröä
      const b = this.buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (this.on) this.load('aanet'); if (this.voice) this.load('kuuluttaja');
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  load(name) {                          // haetaan kerran; jos haku ei onnistu, pelissä soivat varaäänet
    return this.wait[name] = this.wait[name] || (async () => {
      const raw = await (await fetch(FILES[name])).arrayBuffer(), C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const decode = rate => new Promise((ok, no) => { const p = new C(1, 1, rate).decodeAudioData(raw.slice(0), ok, no); p?.catch?.(no); });
      const buf = name === 'aanet' ? await decode(44100) : await decode(24000).catch(() => decode(44100));
      // Selaimet jättävät MP3:n alkuun eripituisen tauon: tahtimerkki 0,2 s kohdalla kertoo todellisen siirtymän.
      const d = buf.getChannelData(0), stop = Math.min(d.length, buf.sampleRate * .45); let i = 0; while (i < stop && Math.abs(d[i]) < .35) i++;
      this.bank[name] = { buf, off: i < stop ? i / buf.sampleRate - .2 : 0, map: SOUNDS[name] };
    })().catch(() => { delete this.wait[name]; });
  },
  ok() { return this.on && this.ctx && this.ctx.state === 'running' && !document.hidden; },
  play(id, { g = 1, rate = 1, pan = 0, at = 0, from = 'aanet', to = this.out } = {}) {
    const b = this.bank[from], spot = b?.map[id]; if (!spot || !this.ctx || this.ctx.state !== 'running' || document.hidden) return null;
    const c = this.ctx, n = c.createBufferSource(), a = c.createGain(); n.buffer = b.buf; n.playbackRate.value = rate; a.gain.value = g; n.connect(a);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); a.connect(p); p.connect(to); } else a.connect(to);
    n.start(c.currentTime + at, spot[0] + b.off, spot[1]); return n;
  },
  fx(id, o) { return this.on && this.play(id, o); },
  tone(f, at, dur, { type = 'sine', g = .2, to, lp } = {}) {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0008, t + dur); let n = o; if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q); n = q; } n.connect(a); a.connect(this.out); o.start(t); o.stop(t + dur + .05);
  },
  hiss(at, dur, { f = 2000, to, q = 1, g = .2, type = 'bandpass', swell = 0 } = {}) {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime + at, n = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); n.buffer = this.buf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur);
    a.gain.setValueAtTime(swell ? .0008 : g, t); if (swell) a.gain.exponentialRampToValueAtTime(g, t + swell); a.gain.exponentialRampToValueAtTime(.0008, t + dur); n.connect(b); b.connect(a); a.connect(this.out); n.start(t, Math.random()); n.stop(t + dur + .02);
  },
  /* Jokainen kuulan törmäys kuuluu: kovimmat osumat soivat omina kolahduksinaan siitä suunnasta, missä pallo on. */
  knocks(hits, dt) {
    this.budget = Math.min(4, this.budget + dt * 26); if (!hits.length || !this.on) return;
    hits.sort((a, b) => b[0] - a[0]);
    for (const [v, x, wall] of hits.slice(0, 3)) {
      if (this.budget < 1) break; this.budget--; const g = clamp((v - 1) / 7, .05, 1) ** 1.2;
      if (this.bank.aanet) { this.fx('osuma' + any(10), { g: g * .75, rate: .86 + Math.random() * .34, pan: x * .8 }); if (wall && v > 3.4) this.fx('hakki' + any(4), { g: g * .28, rate: .95 + Math.random() * .3, pan: x * .8 }); }
      else this.hiss(0, .024, { f: 1700 + Math.random() * 2700, q: 3, g: .4 + g });
    }
  },
  spin(v) {                             // kymmenien pallojen yhteinen kolina, voimistuu pyörimisen mukana
    const b = this.bank.aanet; if (!this.ctx || !b) return;
    if (!this.bed) { const c = this.ctx, n = c.createBufferSource(), [s, l] = b.map.kolina; n.buffer = b.buf; n.loop = true; n.loopStart = s + b.off; n.loopEnd = s + l + b.off; this.bed = c.createGain(); this.bed.gain.value = 0; n.connect(this.bed); this.bed.connect(this.out); n.start(0, n.loopStart); this.bedNode = n; }
    const t = this.ctx.currentTime; this.bed.gain.setTargetAtTime(this.on && !document.hidden ? v * .62 : 0, t, .09); this.bedNode.playbackRate.setTargetAtTime(.86 + v * .2, t, .15);
  },
  zap() { this.fx('kipina', { g: .16, rate: 1 + Math.random() * .7, pan: Math.random() * 1.6 - .8 }) || this.hiss(0, .07, { f: 4200, q: .6, g: .3, type: 'highpass' }); },
  tube() { this.fx('putki', { g: .9, pan: -.5 }) || this.hiss(0, .95, { f: 320, to: 3000, q: 1.6, g: .75, swell: .6 }); },
  pop() { this.fx('ulos', { g: .8, pan: -.25 }) || this.tone(230, 0, .14, { to: 820, g: .42 }); this.hiss(0, .7, { f: 900, to: 5200, q: .8, g: .22, swell: .55 }); },
  reveal() { if (this.fx('paljastus', { g: .95 })) return; this.tone(170, 0, .6, { to: 40, g: .62 }); [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.tone(f, i * .05, 1.5, { type: 'triangle', g: .17 })); },
  mine() { if (this.fx('oma', { g: .8 })) return; this.tone(1318.5, 0, .5, { type: 'triangle', g: .16 }); this.tone(1975.5, .11, .8, { type: 'triangle', g: .16 }); },
  tick(last) { this.fx('tikki', { g: .9, rate: last ? 1.25 : 1 }); if (last || !this.bank.aanet) this.tone(last ? 1320 : 880, 0, last ? .5 : .12, { type: 'triangle', g: .22 }); },
  heart() { this.tone(62, 0, .16, { to: 44, g: .42 }); this.tone(58, .2, .18, { to: 40, g: .3 }); },
  boom(v, x = 0) { if (this.fx('pamaus' + any(3), { g: .35 + .5 * v, rate: .85 + Math.random() * .3, pan: x * .8 })) return; this.tone(95, 0, .5, { to: 34, g: .5 * v }); this.hiss(0, .6, { f: 900, to: 160, q: .4, g: .5 * v, type: 'lowpass' }); },
  win(mine) {
    if (this.fx('yleiso', { g: mine ? 1 : .85 })) { this.fx('yleiso', { g: mine ? .8 : .55, rate: .94, at: 2.7 }); if (mine) this.fx('yleiso', { g: .6, rate: 1.05, at: 5.6 }); this.fx('paljastus', { g: .8 }); return; }
    [[392, 0, .16], [523.3, .13, .16], [659.3, .26, .16], [784, .39, .3], [659.3, .66, .14], [784, .79, 1.3]].forEach(([f, t, d]) => { for (const [m, g] of [[1, .13], [1.005, .1], [.5, .08]]) this.tone(f * m, t, d + .25, { type: 'sawtooth', g, lp: 2600 }); }); this.reveal();
  },
  canSpeak() { return !!(window.AudioContext || window.webkitAudioContext); },
  quiet() { try { this.talk?.stop(); } catch { /* ehti jo loppua */ } this.talk = null; if ('speechSynthesis' in window) speechSynthesis.cancel(); },
  /* Kuuluttaja: oma tallenne, muut äänet vaimenevat puheen alle. Varalla puhelimen oma suomenkielinen ääni. */
  say(id, text, at = 0) {
    if (!this.voice || document.hidden) return; this.quiet();
    const spot = this.bank.kuuluttaja?.map[id];
    if (spot && this.ctx?.state === 'running') {
      this.talk = this.play(id, { from: 'kuuluttaja', g: 1.25, at, to: this.end }); const t = this.ctx.currentTime + at, d = this.out.gain;
      d.cancelScheduledValues(t); d.setTargetAtTime(.42, Math.max(0, t - .08), .06); d.setTargetAtTime(1, t + spot[1], .25); return;
    }
    if (!('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(text); u.lang = 'fi-FI'; u.rate = .95; try { const v = speechSynthesis.getVoices().find(v => /^fi/i.test(v.lang)); if (v) u.voice = v; } catch { /* oletusääni */ }
    setTimeout(() => speechSynthesis.speak(u), at * 1000);
  },
};
const SPOKEN = { B: 'Bee', I: 'Ii', N: 'Än', G: 'Gee', O: 'Oo' };

/* Näyttö ei saa sammua kesken arvonnan. */
let awake = null;
async function keepAwake() {
  if (awake) return; awake = true;
  try { const lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { awake = null; }); return; } catch { /* seuraava keino */ }
  try {
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.srcObject = c.captureStream(2); v.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.02;pointer-events:none'; v.setAttribute('aria-hidden', 'true');
    let on = 0; setInterval(() => { g.fillStyle = (on ^= 1) ? '#101040' : '#111142'; g.fillRect(0, 0, 16, 16); }, 500); document.body.append(v); await v.play();
  } catch { /* näyttö voi himmetä puhelimen omien asetusten mukaan */ }
}
