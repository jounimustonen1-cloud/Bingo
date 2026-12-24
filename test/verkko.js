// Paikallinen "internet": avoin välittäjä (Nostr, NIP-01) ja PeerJS-esittelijä testejä varten
const { WebSocketServer } = require('ws'), http = require('http'), { createHash, webcrypto } = require('crypto');
exports.start = async () => {
  const { schnorr } = await import('@noble/secp256k1'); const subs = new Set(), stat = { events: 0, bad: 0, down: false, bytes: 0 };
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  wss.on('connection', ws => {
    if (stat.down) return ws.close(); const me = { ws, f: null, id: null }; subs.add(me); ws.on('close', () => subs.delete(me));
    ws.on('message', async raw => {
      if (stat.down) return ws.close(); let m; try { m = JSON.parse(raw); } catch { return ws.send(JSON.stringify(['NOTICE', 'ei JSON'])); }
      if (m[0] === 'REQ') { me.id = m[1]; me.f = m[2]; ws.send(JSON.stringify(['EOSE', m[1]])); }
      if (m[0] === 'EVENT') {
        const e = m[1], id = createHash('sha256').update(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])).digest('hex');
        const ok = id === e.id && e.kind >= 20000 && e.kind < 30000 && Math.abs(e.created_at - Date.now() / 1000) < 600 && await schnorr.verifyAsync(Buffer.from(e.sig, 'hex'), Buffer.from(e.id, 'hex'), Buffer.from(e.pubkey, 'hex'));
        stat.events++; stat.bytes += raw.length; if (!ok) stat.bad++; ws.send(JSON.stringify(['OK', e.id, ok, ok ? '' : 'invalid: tarkistus']));
        if (ok) for (const s of subs) if (s.f && s.f.kinds.includes(e.kind) && e.tags.some(t => t[0] === 'x' && s.f['#x'].includes(t[1]))) setTimeout(() => s.ws.readyState === 1 && s.ws.send(JSON.stringify(['EVENT', s.id, e])), 30 + Math.random() * 60);
      }
    });
  });
  await new Promise(r => wss.on('listening', r)); const nostr = wss.address().port;
  const { PeerServer } = require('peer'); const peer = 40000 + Math.random() * 9000 | 0; await new Promise(r => PeerServer({ port: peer, host: '127.0.0.1', path: '/', allow_discovery: false }, r));
  return { nostr, peer, stat, drop() { stat.down = true; for (const s of subs) s.ws.close(); }, back() { stat.down = false; }, stop() { wss.close(); } };
};
