// Kaksi peliä peräkkäin samalla porukalla, luoja käy etusivulla, katselija, pelkkä arvonta ilman pelaajia
const { world, ok, sig } = require('./apu.js'); (async () => { const W = await world(), sleep = ms => new Promise(r => setTimeout(r, ms)); const shot = (p, n) => p.screenshot({ path: `/tmp/r_${n}.png` });
const h = await W.host('Jouni', {}, { rounds: 1, mode: 0 }), a = await W.phone('Sanna', { hash: h.code }), k = await W.phone('katselija', { hash: h.code }); await a.join('Sanna');
await k.waitForSelector('#dlg-name[open]'); await k.till(() => __t.R.heard); await k.click('#n-look'); ok('katselija näkee odotushuoneen', await k.till(() => document.querySelector('#hits').textContent.includes('Jouni')), await k.textContent('#hits')); await shot(k, 'k1');
await h.click('#begin'); await Promise.all([a, k].map(p => p.till(() => __t.S.p.start < 8e15))); const c1 = await a.is(() => __t.S.p.plan[0].cards[1].join());
// kelataan peli loppuun: siirretään jokaisen puhelimen kelloa yhtä paljon
const end = await h.is(() => __t.S.p.end - __t.now()); for (const p of [h, a, k]) await p.is(ms => { __t.clock.adj += ms; }, end + 1500); await sleep(1500);
ok('peli päättyi kaikilla', (await Promise.all([h, a, k].map(p => p.is(() => document.body.dataset.phase)))).join() === 'over,over,over'); await shot(h, 'h1'); await shot(a, 'a1'); ok('kaverille kerrotaan, kuka aloittaa', /Jouni voi aloittaa/.test(await a.textContent('#results')));
await h.click('#results .big'); ok('uusi odotushuone', await h.till(() => document.querySelector('#lobby')) && await a.till(() => __t.S.p.start === 8e15 && __t.S.me === 1)); for (const p of [h, a, k]) await p.is(() => { __t.clock.adj = 0; }); const off = await Promise.all([h, a, k].map(p => p.is(() => __t.now() - __real()))); ok('oma hienosäätö ei siirrä muiden kelloa', Math.max(...off) - Math.min(...off) < 40, off.map(Math.round).join(' '));
ok('uudet kortit', c1 !== await a.is(() => __t.S.p.plan[0].cards[1].join())); await shot(a, 'a2');
// katselija päättää liittyä valikosta
await k.click('#menu'); ok('valikossa Liity mukaan', (await k.textContent('#m-who')) === 'Liity mukaan pelaajaksi'); await k.click('#m-who'); await k.fill('#n-name', 'Kalle'); await k.click('#n-ok'); ok('katselijasta pelaaja', await k.till(() => __t.S.me === 2));
// luoja käy etusivulla ja jatkaa
await h.click('#menu'); await h.click('#m-leave'); ok('luojan etusivulla Jatka-nappi', await h.isVisible('#resume'), await h.textContent('#resume')); await sleep(500); await h.click('#resume'); ok('luoja takaisin, kaikki tallella', await h.till(() => __t.R?.host && __t.S.g.names.join() === 'Jouni,Sanna,Kalle'));
await h.click('#begin'); ok('toinen peli alkaa', (await Promise.all([a, k].map(p => p.till(() => __t.S.p.start < 8e15, null, 20000)))).every(Boolean)); const s = await Promise.all([h, a, k].map(sig)); ok('sama arvonta', new Set(s).size === 1);
// uudelleen ladattu kaveri kesken pelin, kun luoja on pois
await h.close(); await a.reload(); ok('lataus ilman luojaa: peli jatkuu', await a.till(() => window.__t && __t.S.p && __t.S.me === 1 && __t.S.p.start < 8e15)); ok('ei kysy nimeä', !(await a.is(() => document.querySelector('#dlg-name').open))); const d = await Promise.all([a, k].map(p => p.is(() => __t.now() - __real()))); ok('kello säilyi latauksessa', Math.abs(d[0] - d[1]) < 80, d.join(' '));
// pelkkä arvonta ilman pelaajia (paperikortit)
W.phones = W.phones.filter(p => p !== h); const e = await W.host('', {}, {}); ok('pelkkä arvonta: ei pelaajia', (await e.is(() => __t.S.g.names.length)) === 0); await shot(e, 'e1'); await e.click('#begin'); ok('alkaa ilman pelaajia', await e.till(() => __t.S.p.start < 8e15)); await sleep(800); await shot(e, 'e2');
await W.end(); })();
