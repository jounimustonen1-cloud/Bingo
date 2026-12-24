// Luoja avaa oman linkkinsä toiseen välilehteen: viimeisin jatkaa palvelimena
const { world, ok } = require('./apu.js'); (async () => { const W = await world(), h = await W.host('Jouni'), a = await W.phone('Sanna', { hash: h.code }); await a.join('Sanna');
const t = await h.context().newPage(); await t.goto('https://bingo.test/Bingo/#' + h.code); const till = (p, f) => p.waitForFunction(f, null, { polling: 100, timeout: 9000 }).then(() => true, () => false);
ok('uusi välilehti jatkaa luojana', await till(t, () => window.__t && __t.R?.host && __t.S.g.names.length === 2)); ok('vanha välilehti luovuttaa', await till(h, () => !__t.R && !document.querySelector('#home').hidden));
const b = await W.phone('Mikko', { hash: h.code }); ok('liittyminen uuteen välilehteen', await b.join('Mikko')); ok('näkyy kaikille', await till(t, () => __t.S.g.names.join() === 'Jouni,Sanna,Mikko') && await till(a, () => __t.S.g.names.length === 3));
await t.click('#begin'); ok('arvonta alkaa', await till(a, () => __t.S.p.start < 8e15) && await till(b, () => __t.S.p.start < 8e15)); await W.end(); })();
