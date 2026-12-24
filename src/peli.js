/* ============================================================
   PELI: sattuma, kortit ja aikataulu
   Arvonnan alkaessa jokainen puhelin saa samat lähtötiedot ja laskee niistä
   samat kortit, saman pallojärjestyksen ja samat kellonajat. Siksi arvonta
   jatkuu, vaikka yhteys muihin puhelimiin katkeaisi.
   ============================================================ */
const LETTERS = 'BINGO';
const COLORS = ['#2f86ff', '#25bf66', '#a044f0', '#f5ab12', '#ff5340'];
const EMOJI = ['🎱', '🍻', '🎄', '🎉', '⭐', '🍀', '🔥', '❤️'];
const GAPS = [8000, 11000, 16000];          // pallojen väli, ms
const MODES = [[1], [1, 9], [1, 2, 3, 9]];  // voitot järjestyksessä, 9 = koko kortti
const ROUNDS = [1, 3, 5, 10];
const MAX_PLAYERS = 24, MAX_NAME = 14, MAX_TITLE = 28;

const REVEAL = 4900;      // pallon paljastus arvonnan alusta
const WIN_DELAY = 3300;   // paljastuksesta juhlaan
const WIN_LEN = 11000;    // juhlan kesto
const BREAK = 40000;      // tauko kierrosten välissä

const col = n => (n - 1) / 15 | 0;
const letter = n => LETTERS[col(n)];
const label = n => letter(n) + '-' + n;

/* ---------- sattuma ---------- */
function rng(...key) {
  const s = key.join('/');
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < s.length; i++) {
    const k = s.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  let a = Math.imul(h3 ^ (h1 >>> 18), 597399067), b = Math.imul(h4 ^ (h2 >>> 22), 2869860233),
      c = Math.imul(h1 ^ (h3 >>> 17), 951274213), d = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const next = () => {
    const t = (a + b | 0) + d | 0;
    d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = c << 21 | c >>> 11; c = c + t | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 15; i++) next();
  return n => { const top = 4294967296 - 4294967296 % n; let x; do x = next(); while (x >= top); return x % n; };
}
function shuffled(list, pick) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const range = (n, from = 0) => Array.from({ length: n }, (_, i) => i + from);

/* ---------- kortit ja rivit (25 ruutua = 25 bittiä) ---------- */
const FREE = 1 << 12, ALL = (1 << 25) - 1;
const LINES = (() => {
  const bits = cells => cells.reduce((m, i) => m | 1 << i, 0), five = range(5);
  return [
    ...five.map(r => bits(five.map(c => r * 5 + c))),
    ...five.map(c => bits(five.map(r => r * 5 + c))),
    bits(five.map(i => i * 6)), bits(five.map(i => i * 4 + 4)),
  ];
})();
const GOALS = (() => {
  const two = [], three = [];
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) {
    two.push(LINES[a] | LINES[b]);
    for (let c = b + 1; c < 12; c++) three.push(LINES[a] | LINES[b] | LINES[c]);
  }
  return { 1: LINES, 2: two, 3: three, 9: [ALL] };
})();
function ones(x) {
  x -= x >>> 1 & 0x55555555; x = (x & 0x33333333) + (x >>> 2 & 0x33333333);
  return Math.imul(x + (x >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24;
}
function missing(mask, goal) {            // montako numeroa puuttuu voitosta
  let best = 25;
  for (const g of GOALS[goal]) { const n = ones(g & ~mask); if (n < best) best = n; }
  return best;
}
function neededNumbers(card, mask, goal) { // numerot, joista mikä tahansa riittää (kun yksi puuttuu)
  const out = new Set();
  for (const g of GOALS[goal]) { const m = g & ~mask; if (ones(m) === 1) out.add(card[31 - Math.clz32(m)]); }
  return [...out].sort((a, b) => a - b);
}
function makeCard(pick) {
  const card = Array(25).fill(0);
  for (let c = 0; c < 5; c++) {
    const nums = shuffled(range(15, c * 15 + 1), pick);
    for (let r = 0; r < 5; r++) if (r !== 2 || c !== 2) card[r * 5 + c] = nums[r];
  }
  return card;
}

/* ---------- aikataulu: kaikki kierrokset valmiiksi laskettuna ----------
   g.keys: pelaajan pysyvä avain, josta kortti arvotaan (ilman sitä järjestysnumero)
   g.from: millä kierroksella pelaaja tulee mukaan (kesken peliä liittyneet) */
function plan(g) {
  const rounds = [], who = range(g.names.length), goals = MODES[g.mode];
  let t = g.start;
  for (let r = 0; r < g.rounds; r++) {
    const inn = who.map(i => !((g.from?.[i] || 0) > r)), play = who.filter(i => inn[i]);
    const cards = who.map(i => makeCard(rng(g.seed, r, 'kortti', g.keys ? g.keys[i] : i)));
    const spot = cards.map(c => new Map(c.map((n, i) => [n, i])));
    const order = shuffled(range(75, 1), rng(g.ball ?? g.seed, r, 'pallot'));
    const round = { r, start: t, cards, inn, balls: [], wins: [] };
    let masks = who.map(() => FREE), s = 0;
    for (let k = 0; k < 75; k++) {
      const n = order[k], goal = goals[Math.min(s, goals.length - 1)];
      const hit = play.filter(i => spot[i].has(n));
      masks = masks.map((m, i) => inn[i] && spot[i].has(n) ? m | 1 << spot[i].get(n) : m);
      round.balls.push({ k, n, t0: t, at: t + REVEAL, hit, masks, goal, left: masks.map((m, i) => inn[i] ? missing(m, goal) : 99) });
      t += g.gap;
      let from = round.balls[k].at + WIN_DELAY;
      while (s < goals.length) {
        const won = play.filter(i => missing(masks[i], goals[s]) === 0);
        if (!won.length) break;
        round.wins.push({ k, goal: goals[s], who: won, from, to: from + WIN_LEN, last: s === goals.length - 1 });
        from += WIN_LEN; s++; t = Math.max(t, from + 600);
      }
      if (play.length && s === goals.length) break;
    }
    round.end = t; t += BREAK;
    rounds.push(round);
  }
  return { ...g, plan: rounds, end: rounds[rounds.length - 1].end };
}

/* Missä mennään juuri nyt? Riippuu vain kellosta, joten kesken mukaan
   tullut näkee heti saman tilanteen kuin muut. */
function moment(p, now) {
  if (now < p.start) return { phase: 'lobby', r: 0, k: -1, tau: 0, shown: 0, left: p.start - now, round: p.plan[0] };
  let r = 0;
  while (r + 1 < p.plan.length && now >= p.plan[r + 1].start) r++;
  const round = p.plan[r], total = round.balls.length;
  if (now >= round.end) {
    const over = r === p.plan.length - 1;
    return { phase: over ? 'over' : 'break', r, k: total - 1, tau: 1e9, shown: total, round,
             left: over ? 0 : p.plan[r + 1].start - now };
  }
  let lo = 0, hi = total - 1;
  while (lo < hi) { const m = lo + hi + 1 >> 1; if (round.balls[m].t0 <= now) lo = m; else hi = m - 1; }
  const ball = round.balls[lo], tau = now - ball.t0, shown = lo + (tau >= REVEAL ? 1 : 0);
  const win = round.wins.find(w => now >= w.from && now < w.to) || null;
  const coming = tau < REVEAL ? ball : round.balls[lo + 1];
  return { phase: win ? 'win' : 'draw', r, k: lo, ball, tau, shown, win, round,
           left: coming ? coming.at - now : round.end - now, ending: !coming };
}

/* ---------- kello: sama aika kaikissa puhelimissa ---------- */
const clock = { off: 0, adj: 0, synced: false, host: false };   // host: aika seuraa pelin luojan puhelinta
const shared = () => Date.now() + clock.off;            // yhteinen aika
const now = () => shared() + clock.adj;                 // + oma hienosäätö valikosta
async function syncClock() {
  // Palvelimen vastauksessa on kellonaika sekunnin tarkkuudella. Usea näyte
  // eri kohdista sekuntia rajaa puhelimen kellon virheen noin sadasosiin.
  if (!/^https?:$/.test(location.protocol)) return;
  let lo = -Infinity, hi = Infinity; const seen = new Set();
  for (let i = 0; i < 9; i++) {
    const a = Date.now(); let date, b;
    try {
      const r = await fetch(location.href.split('#')[0], { method: 'HEAD', cache: 'no-store' });
      b = Date.now(); date = Date.parse(r.headers.get('date'));
      if (!r.ok || !date || Number(r.headers.get('age')) > 0) return;
    } catch { return; }
    if (b - a < 1500) { lo = Math.max(lo, date - b); hi = Math.min(hi, date + 1000 - a); seen.add(date); }
    await new Promise(ok => setTimeout(ok, 130 + 97 * (i % 3)));
  }
  if (seen.size > 1 && lo <= hi && !clock.host) { clock.off = Math.round((lo + hi) / 2); clock.synced = true; }
}
