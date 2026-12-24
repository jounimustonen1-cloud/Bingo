const { chromium } = (() => { try { return require('playwright'); } catch { return require('/opt/npm-tools/node_modules/playwright'); } })(), fs = require('fs'), WS = require('ws'), http = require('http'), verkko = require('./verkko.js');
const ROOT = require('path').join(__dirname, '..') + '/', TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', mp3: 'audio/mpeg', woff2: 'font/woff2', png: 'image/png', jpg: 'image/jpeg', webmanifest: 'application/manifest+json' };
exports.world = async () => {
  const net = await verkko.start(), b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'] });
  const W = { net, b, phones: [], async phone(who, { w = 390, h = 700, d = 1, hash = '', relays = true, p2p = true, skew = 0, gl = false, store = null, touch = true } = {}) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d, hasTouch: touch, isMobile: touch && w < 900, locale: 'fi-FI', timezoneId: 'Europe/Helsinki', permissions: ['clipboard-read', 'clipboard-write'] }); const st = { relays, p2p };
    await c.route('**/*', async r => { const u = new URL(r.request().url());
      if (u.hostname === 'bingo.test') { let f = u.pathname.replace('/Bingo/', '') || 'test/sivu.html'; if (r.request().method() === 'HEAD') return r.fulfill({ status: 200, headers: { date: new Date().toUTCString() } }); if (f.includes('three') && !gl) return r.abort(); return fs.existsSync(ROOT + f) ? r.fulfill({ path: ROOT + f, contentType: TYPE[f.split('.').pop()] }) : r.fulfill({ status: 404 }); }
      if (u.hostname === '0.peerjs.com') { if (!st.p2p) return r.abort(); return r.fulfill({ body: 'v' + Math.random().toString(36).slice(2, 14), headers: { 'access-control-allow-origin': '*' } }); }
      return r.abort(); });
    const socks = new Set();
    await c.routeWebSocket(/.*/, ws => { const u = new URL(ws.url()), peer = u.hostname === '0.peerjs.com'; if (peer ? !st.p2p : !st.relays) return ws.close(); const up = new WS(peer ? `ws://127.0.0.1:${net.peer}/peerjs${u.search}` : `ws://127.0.0.1:${net.nostr}`), q = []; socks.add({ ws, up, peer });
      up.on('open', () => q.splice(0).forEach(m => up.send(m))); up.on('message', (m, bin) => { try { ws.send(bin ? m : m.toString()); } catch {} }); up.on('close', () => { try { ws.close(); } catch {} }); up.on('error', () => { try { ws.close(); } catch {} });
      ws.onMessage(m => up.readyState === 1 ? up.send(m) : q.push(m)); ws.onClose(() => up.close()); });
    const p = await c.newPage(); p.who = who; p.errs = []; p.on('pageerror', e => p.errs.push(who + ': ' + e.stack.slice(0, 500))); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|WebSocket|404|PeerJS|net::/.test(m.text())) p.errs.push(who + ': ' + m.text().slice(0, 300)); });
    await p.addInitScript(({ skew, store }) => { const real = Date.now.bind(Date), D = Date; if (skew) { Date.now = () => real() + skew; } window.__real = real; if (store) localStorage.setItem('bingo', JSON.stringify(store)); }, { skew, store });
    p.net = { set(k, v) { st[k] = v; if (!v) for (const s of socks) if (s.peer === (k === 'p2p')) { s.up.close(); socks.delete(s); } } };
    await p.goto('https://bingo.test/Bingo/' + (hash ? '#' + hash : '')); await p.waitForFunction(() => window.__t, null, { polling: 100 });
    p.is = (f, a) => p.evaluate(f, a); p.till = (f, a, ms = 15000) => p.waitForFunction(f, a, { polling: 100, timeout: ms }).then(() => true, () => false);
    p.join = async name => { await p.waitForSelector('#dlg-name[open]', { timeout: 15000 }); await p.fill('#n-name', name); await p.click('#n-ok'); return p.till(() => __t.S.me !== null && __t.S.me >= 0, null, 25000); };
    W.phones.push(p); return p; },
    async host(name = 'Jouni', o = {}, set = {}) { const p = await W.phone('luoja', o); await p.click('#new'); if (set.title) await p.fill('#f-title', set.title); await p.fill('#f-name', name); if (set.rounds) await p.is(n => [...document.querySelectorAll('#f-rounds button')].find(b => b.textContent === String(n)).click(), set.rounds); if (set.mode != null) await p.is(n => document.querySelectorAll('#f-mode button')[n].click(), set.mode); await p.click('#f-ok'); await p.waitForSelector('#lobby', { timeout: 8000 }); p.code = await p.is(() => __t.R.code); return p; },
    async end() { const e = W.phones.flatMap(p => p.errs); console.log(e.length ? 'VIRHEET:\n' + [...new Set(e)].join('\n') : 'ei virheitä'); await b.close(); net.stop(); process.exit(e.length ? 1 : 0); } };
  return W;
};
let bad = 0; exports.ok = (n, v, x = '') => { if (!v) bad++; console.log((v ? 'ok   ' : 'VIKA ') + n + (x === '' ? '' : ' | ' + x)); return v; }; exports.bad = () => bad;
exports.sig = p => p.is(() => { const h = s => { let a = 5381; for (const c of s) a = (Math.imul(a, 33) ^ c.charCodeAt(0)) >>> 0; return a.toString(36); }; return h(JSON.stringify([__t.S.p.plan.map(r => [r.start, r.end, r.cards, r.inn, r.balls.map(b => [b.n, b.t0, b.hit]), r.wins]), __t.S.g.names])); });
