const { world, ok, sig } = require('./apu.js'); (async () => { const W = await world(), sleep = ms => new Promise(r => setTimeout(r, ms));
const h = await W.host('Jouni', { skew: 0 }, { rounds: 1 }); ok('odotushuone ja koodi', /^[A-Z2-9]{8}$/.test(h.code), h.code);
const t0 = Date.now(), a = await W.phone('Sanna', { hash: h.code, skew: 7300 }), b = await W.phone('Mikko', { hash: h.code, skew: -3100, p2p: false }), c = await W.phone('Liisa', { hash: h.code, relays: false });
ok('Sanna liittyi (molemmat reitit)', await a.join('Sanna')); ok('Mikko liittyi (vain välittäjä)', await b.join('Mikko')); ok('Liisa liittyi (vain suora, varareitti)', await c.join('Liisa')); console.log('     liittymiset', Date.now() - t0, 'ms');
const names = p => p.is(() => __t.S.g.names.join()); await sleep(1500); const all = await Promise.all([h, a, b, c].map(names)); ok('sama lista kaikilla', new Set(all).size === 1, all[0]);
ok('reitit', true, JSON.stringify(await Promise.all([h, a, b, c].map(p => p.is(() => __t.R.net.status)))));
await sleep(4500); await h.click('#begin'); ok('arvonta alkaa kaikilla', (await Promise.all([h, a, b, c].map(p => p.till(() => __t.R.state.run && __t.S.p.start < 8e15)))).every(Boolean));
const s = await Promise.all([h, a, b, c].map(sig)); ok('sama arvonta, kortit ja voittajat', new Set(s).size === 1, s[0]);
const clocks = []; for (let i = 0; i < 6; i++) { clocks.push(await Promise.all([h, a, b, c].map(p => p.is(() => __t.now() - __real())))); await sleep(700); }
const w = clocks.at(-1); ok('kellot samassa (ero ms)', w.every(x => Math.abs(x - w[0]) < 60), w.map(x => Math.round(x - w[0])).join(' '));
const m = await Promise.all([h, a, b, c].map(p => p.is(() => { const s = __t.moment(__t.S.p, __t.now()); return s.phase + s.k + ':' + document.querySelector('#num').textContent; }))); ok('sama hetki ruudulla', new Set(m).size === 1, m[0]);
ok('viallisia tapahtumia välittäjällä', W.net.stat.bad === 0, W.net.stat.events + ' tapahtumaa'); await W.end(); })();
