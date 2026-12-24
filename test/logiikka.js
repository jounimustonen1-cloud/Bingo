// Kesken peliä liittynyt ei saa muuttaa mennyttä eikä käynnissä olevaa kierrosta. Aja: node test/logiikka.js
const fs = require('fs'), src = fs.readFileSync(__dirname + '/../src/peli.js', 'utf8') + '\nmodule.exports={plan,moment,ones,missing,range,MODES,GAPS,ROUNDS,GOALS,FREE,ALL};';
const m = { exports: {} }; new Function('module', 'location', 'fetch', src)(m, { protocol: 'x:' }); const { plan, moment, missing, MODES, GAPS, ALL } = m.exports;
let games = 0, rounds = 0; const R = n => Math.random() * n | 0, key = () => Math.random().toString(36).slice(2, 8);
for (let k = 0; k < 250; k++) {
  const n = 1 + R(8), g = { seed: R(2 ** 30), ball: R(2 ** 30), start: 1e12, gap: GAPS[R(3)], mode: R(3), rounds: [1, 3, 5][R(3)], names: Array.from({ length: n }, (_, i) => 'P' + i), keys: Array.from({ length: n }, key), from: Array(n).fill(0) };
  const a = plan(g), r = R(g.rounds), late = { ...g, names: [...g.names, 'Uusi'], keys: [...g.keys, key()], from: [...g.from, r + 1 < g.rounds ? r + 1 : 99] }, b = plan(late); games++;
  for (let i = 0; i <= r; i++) { const x = a.plan[i], y = b.plan[i]; rounds++; const f = q => JSON.stringify([q.start, q.end, q.balls.map(b => [b.n, b.t0, b.at, b.hit, b.masks.slice(0, n), b.left.slice(0, n)]), q.wins, q.cards.slice(0, n)]); if (f(x) !== f(y)) throw new Error('kierros muuttui ' + i); if (y.inn[n]) throw new Error('uusi mukana liian aikaisin'); }
  for (const q of b.plan.slice(r + 1)) if (!q.inn[n]) throw new Error('uusi ei päässyt mukaan');
  for (const q of b.plan) for (const w of q.wins) { for (const i of w.who) if (!q.inn[i] || missing(q.balls[w.k].masks[i], w.goal)) throw new Error('väärä voittaja'); for (let i = 0; i <= n; i++) if (q.inn[i] && !missing(q.balls[w.k].masks[i], w.goal) && !w.who.includes(i)) throw new Error('voittaja puuttuu'); }
}
const none = plan({ seed: 1, ball: 2, start: 0, gap: 8000, mode: 0, rounds: 1, names: [], keys: [], from: [] }); if (none.plan[0].balls.length !== 75) throw new Error('ilman pelaajia arvotaan kaikki');
console.log('logiikka ok:', games, 'peliä,', rounds, 'kierrosta verrattu');
