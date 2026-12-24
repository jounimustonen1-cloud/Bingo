const { world, ok, sig } = require('./apu.js'); (async () => { const W = await world(), sleep = ms => new Promise(r => setTimeout(r, ms));
const names = p => p.is(() => __t.S.g.names.join());
const h = await W.host('Jouni', {}, { rounds: 3, mode: 0 }), a = await W.phone('Sanna', { hash: h.code }); await a.join('Sanna');
// sama nimi estetään, uusi nimi kelpaa
const b = await W.phone('Toinen Sanna', { hash: h.code }); await b.waitForSelector('#dlg-name[open]'); await b.fill('#n-name', 'sanna'); await b.click('#n-ok'); ok('sama nimi estetään', await b.till(() => !document.querySelector('#n-err').hidden), await b.textContent('#n-err'));
await b.fill('#n-name', 'Pekka'); await b.click('#n-ok'); ok('toinen nimi kelpaa', await b.till(() => __t.S.me === 2));
// luoja lisää itse, sama nimi puhelimella ottaa paikan
await h.click('#lobby .two button:nth-child(2)'); await h.fill('#n-name', 'Timo'); await h.click('#n-ok'); ok('luoja lisää Timon', (await names(h)) === 'Jouni,Sanna,Pekka,Timo');
const t = await W.phone('Timo', { hash: h.code }); await t.join('timo'); ok('Timo ottaa valmiin paikkansa', (await names(t)) === 'Jouni,Sanna,Pekka,Timo' && await t.is(() => __t.S.me) === 3);
// nimen vaihto
await b.click('#menu'); await b.click('#m-who'); await b.fill('#n-name', 'Pekka K'); await b.click('#n-ok'); ok('nimen vaihto näkyy muille', await a.till(() => __t.S.g.names[2] === 'Pekka K'), await names(a));
// liittyjän sivu latautuu uudelleen: sama paikka, ei kysytä
const card = await a.is(() => __t.S.p.plan[0].cards[1].join()); await a.reload(); ok('lataus: Sanna on yhä mukana', await a.till(() => window.__t && __t.S.me === 1) && !(await a.is(() => document.querySelector('#dlg-name').open))); ok('sama kortti', card === await a.is(() => __t.S.p.plan[0].cards[1].join()));
// luojan sivu latautuu uudelleen: peli ja lista säilyvät, liittyminen toimii
await h.reload(); ok('luojan lataus: odotushuone palaa', await h.till(() => window.__t && __t.R?.host && document.querySelector('#lobby') && __t.S.g.names.length === 4)); const c = await W.phone('Emmi', { hash: h.code }); ok('liittyminen luojan latauksen jälkeen', await c.join('Emmi')); await c.waitForTimeout(400); ok('Emmi näkyy kaikille', (await a.till(() => __t.S.g.names.length === 5)) && await h.till(() => __t.S.g.names.length === 5));
// poisto odotushuoneesta
await h.click('.pl[data-i="4"]'); await h.click('#p-body .neon'); ok('poistettu näkee nimikysymyksen', await c.till(() => __t.S.me === -1 && document.querySelector('#dlg-name').open)); await c.fill('#n-name', 'Emmi'); await c.click('#n-ok'); ok('voi liittyä uudelleen', await c.till(() => __t.S.me === 4));
// poistuminen itse
await c.click('#menu'); await c.click('#m-leave'); ok('poistuja lähtee listalta', await h.till(() => __t.S.g.names.length === 4)); ok('poistuja etusivulla', await c.isVisible('#home'));
// asetukset odotushuoneessa
await h.click('#menu'); await h.click('#m-set'); await h.fill('#f-title', 'Tapaninbingo'); await h.click('#f-ok'); ok('asetukset näkyvät muille', await a.till(() => document.querySelector('#title').textContent.startsWith('Tapaninbingo')));
// luojan puhelin katoaa hetkeksi verkosta
h.net.set('relays', false); h.net.set('p2p', false); await sleep(1500); const e1 = await W.phone('Ville', { hash: h.code }); await e1.waitForSelector('#dlg-name[open]'); await e1.fill('#n-name', 'Ville'); await e1.click('#n-ok'); await sleep(9500); ok('liittyjä näkee, mitä odotetaan', /Odotetaan/.test(await e1.textContent('#n-wait')), await e1.textContent('#n-wait'));
h.net.set('relays', true); h.net.set('p2p', true); await h.is(() => __t.R.wake()); ok('yhteyden palattua liittyminen menee läpi', await e1.till(() => __t.S.me >= 0, null, 60000));
await h.click('#begin'); const all = [h, a, b, t, e1]; ok('arvonta alkaa', (await Promise.all(all.map(p => p.till(() => __t.S.p.start < 8e15, null, 20000)))).every(Boolean)); const s1 = await Promise.all(all.map(sig)); ok('sama arvonta kaikilla', new Set(s1).size === 1);
// kesken tullut: tämän kierroksen arvonta ei muutu, mukaan seuraavalta
await sleep(9500); const r0 = p => p.is(() => JSON.stringify([__t.S.p.plan[0].balls.map(b => [b.n, b.t0, b.hit]), __t.S.p.plan[0].wins])); const before = await r0(a);
const z = await W.phone('Myöhäinen', { hash: h.code }); ok('kesken peliä liittyminen', await z.join('Heidi')); await sleep(1200); const s2 = await Promise.all([...all, z].map(sig)); ok('sama arvonta kaikilla myöhäisen jälkeen', new Set(s2).size === 1); ok('käynnissä oleva kierros ennallaan', before === await r0(a) && before === await r0(z));
ok('myöhäinen odottaa kierrosta 2', await z.is(() => !__t.S.p.plan[0].inn[__t.S.me] && __t.S.p.plan[1].inn[__t.S.me]), await z.textContent('#ticker'));
// luojan puhelin sammuu: muilla jatkuu
await h.close(); await sleep(3000); const m = await Promise.all([a, b, t, z].map(p => p.is(() => { const s = __t.moment(__t.S.p, __t.now()); return s.phase + s.k; }))); ok('luojan puhelin kiinni, arvonta jatkuu samassa tahdissa', new Set(m).size === 1 && /draw|win/.test(m[0]), m.join(' '));
W.phones = W.phones.filter(p => p !== h); await W.end(); })();
