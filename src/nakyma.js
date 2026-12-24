/* ============================================================
   NÄKYMÄ: pelaajat, kortit, ikkunat ja pääsilmukka
   ============================================================ */
const $ = s => document.querySelector(s);
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x)));
  return e;
}
const put = (box, ...kids) => { (typeof box === 'string' ? $(box) : box).replaceChildren(...kids.flat().filter(Boolean)); };
const text = (s, t) => { const e = $(s); if (e.textContent !== t) e.textContent = t; };
function svg(d, box = '0 0 24 24') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); for (const p of [].concat(d)) { const e = document.createElementNS(s.namespaceURI, 'path'); e.setAttribute('d', p); s.append(e); } return s; }

const mem = {};
const store = {
  all() { try { return JSON.parse(localStorage.getItem('bingo') || '{}'); } catch { return mem; } },
  set(o) { const next = { ...this.all(), ...o }; Object.assign(mem, next); try { localStorage.setItem('bingo', JSON.stringify(next)); } catch { /* yksityinen selaus */ } },
};

/* S.me: pelaajan numero, -1 = katselija, null = ei vielä valittu */
const S = { g: null, p: null, me: null, view: 'draw', key: '', demo: false, sec: '' };
const wide = matchMedia('(min-width:900px),(min-width:620px) and (max-height:520px)');
let machine = null, idle = null, prevS = null, R = null;      // R: huone, jossa ollaan (null etusivulla ja esittelyssä)
const waiting = () => !!R?.state && !R.state.run;             // odotushuone: arvontaa ei ole vielä käynnistetty
const inRound = (s, i) => i !== null && i >= 0 && s.round.inn[i];

const GOAL = { 1: ['1. rivi', '1. rivi valmis!'], 2: ['2 riviä', '2 riviä valmiina!'], 3: ['3 riviä', '3 riviä valmiina!'], 9: ['koko kortti', 'Koko kortti täynnä!'] };
const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ja ' + a[a.length - 1];
const nameOf = i => i === S.me ? 'Sinä' : S.g.names[i];
const people = (list, small) => { const mine = list.includes(S.me), rest = list.filter(i => i !== S.me).map(i => S.g.names[i]); return and(mine ? [small ? 'sinä' : 'Sinä', ...rest] : rest); };
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${s / 3600 | 0} t ${(s % 3600) / 60 | 0} min` : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
const hhmm = t => { const d = new Date(t); return `${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}`; };
const when = t => { const d = new Date(t), today = d.toDateString() === new Date(now()).toDateString(); return `${today ? '' : `${['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'][d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}. `}klo ${hhmm(t)}`; };
const hue = i => Math.round(212 + i * 137.5) % 360;
function avatar(i, names = S.g.names) {
  const chars = [...names[i]], same = names.some((n, j) => j !== i && [...n][0]?.toLowerCase() === chars[0]?.toLowerCase());
  return el('span', { class: 'av', style: `--h:${hue(i)}`, 'aria-hidden': 'true' }, ((chars[0] || '?').toUpperCase() + (same ? chars[1] || '' : '')));
}

/* ---------- tilanne pelaajittain ---------- */
function standing(s) {
  const goals = MODES[S.g.mode], t = now(), done = s.round.wins.filter(w => t >= w.to).length;
  const goal = goals[Math.min(done, goals.length - 1)], masks = s.shown ? s.round.balls[s.shown - 1].masks : S.g.names.map(() => FREE);
  return { goal, masks, left: masks.map((m, i) => s.round.inn[i] ? missing(m, goal) : 99) };
}

/* ---------- kortti ja numerotaulu ---------- */
function cardOf(card, mask, { fresh, need = [], lines = 0 } = {}) {
  const said = m => card.filter((n, i) => n && !!(mask >> i & 1) === m).join(', ') || 'ei yhtään';
  const box = el('div', { class: 'card', role: 'img', 'aria-label': `Bingokortti. Merkitty: ${said(true)}. Merkitsemättä: ${said(false)}.` });
  for (let c = 0; c < 5; c++) box.append(el('h3', { style: `--c:${COLORS[c]}` }, LETTERS[c]));
  card.forEach((n, i) => {
    const on = mask >> i & 1, line = lines >> i & 1;
    const cls = ['cell', on && 'on', n && n === fresh && 'new', !on && need.includes(n) && 'need', (line || !n) && 'gold0'].filter(Boolean).join(' ');
    box.append(el('div', { class: cls, style: line || !n ? null : `--c:${COLORS[i % 5]}` }, n ? el('span', null, n) : svg('M12 2l3 6.6 7 .8-5.2 4.8 1.4 7L12 17.7 5.8 21.200l1.400-7L2 9.400l7-.8z')));
  });
  return box;
}
function boardOf(balls) {
  const drawn = new Set(balls.map(b => b.n)), last = balls.length ? balls[balls.length - 1].n : 0, box = el('div', { class: 'board' });
  for (let c = 0; c < 5; c++) { box.append(el('h3', { style: `--c:${COLORS[c]}` }, LETTERS[c])); for (let r = 1; r <= 15; r++) { const n = c * 15 + r; box.append(el('span', { class: (drawn.has(n) ? 'on' : '') + (n === last ? ' last' : ''), style: `--c:${COLORS[c]}` }, n)); } }
  return box;
}
const ballOf = (n, cls = '') => el('li', { class: 'ball ' + cls, style: `--c:${COLORS[col(n)]}` }, label(n));

/* ---------- piirto, kun jokin muuttuu ---------- */
function render(s) {
  const g = S.g, many = g.names.length, st = standing(s), live = s.phase === 'draw' || s.phase === 'win', shownNow = live && s.tau >= REVEAL;
  document.body.dataset.view = wide.matches ? 'draw' : S.view; document.body.dataset.phase = s.phase;
  text('#title', g.title + ' ' + EMOJI[g.emoji]);
  text('#round', S.demo ? 'Esittelypeli, keksityt pelaajat' : g.rounds > 1 ? `Bingo Live • Kierros ${s.r + 1}/${g.rounds}` : 'Bingo Live'); document.body.dataset.wait = waiting() ? R.host ? 'luoja' : 'vieras' : '';
  text('#live', waiting() ? 'Odotetaan' : s.phase === 'lobby' ? 'Alkaa pian' : s.phase === 'over' ? 'Päättyi' : 'LIVE' + (many ? ` • ${many} ${many === 1 ? 'pelaaja' : 'pelaajaa'}` : ''));
  $('#live').classList.toggle('wait', s.phase === 'lobby' || s.phase === 'over');
  renderPlayers(s, st);

  // numero ja sen osumat
  const ball = s.ball, over = $('#over'), num = $('#num');
  const showing = s.phase === 'lobby' ? 'lobby' : shownNow ? 'n' + ball.n : 'spin';
  if (num.dataset.is !== showing) {
    num.dataset.is = showing; $('#pop').className = '';
    if (shownNow) { void $('#pop').offsetWidth; $('#pop').className = 'pop'; }
  }
  if (waiting()) { over.textContent = S.me >= 0 ? 'Olet mukana' : 'Liittyminen on auki'; setNum(`${many} ${many === 1 ? 'pelaaja' : 'pelaajaa'}`); text('#hits', R.fresh ? `${R.state.by || 'Pelin luoja'} käynnistää arvonnan` : 'Yhteyttä pelin luojaan haetaan'); }
  else if (s.phase === 'lobby') { over.textContent = 'Arvonta alkaa'; text('#hits', many ? 'Onnea peliin!' : 'Pallot ovat kuulassa'); }
  else if (shownNow) {
    over.textContent = 'Uusi numero'; setNum(letter(ball.n) + '–' + ball.n);
    const hit = ball.hit, mine = hit.includes(S.me), rest = hit.length - (mine ? 1 : 0);
    text('#hits', !many ? '' : mine ? (rest ? `Osui sinulle ja ${rest} muulle!` : 'Osui vain sinulle!') : !hit.length ? 'Ei osumia tällä kertaa' : hit.length <= 3 ? 'Osui: ' + people(hit) : `Osui ${hit.length} pelaajalle`);
  } else if (live) { over.textContent = `Pallo ${s.k + 1}`; setNum('Arvotaan…'); text('#hits', many ? `Tavoitteena ${GOAL[st.goal][0]}` : ''); }

  // viimeisimmät pallot: edellinen lentää paikalleen vasta uuden arvonnan alussa
  const past = s.round.balls.slice(0, live ? s.k : s.shown).reverse(), flying = live && s.k > 0 && s.tau < 500 && machine;
  put('#rack', past.slice(0, wide.matches ? 7 : 5).map((b, i) => ballOf(b.n, i === 0 && flying ? 'none' : '')));
  if (!past.length) put('#rack', el('li', { class: 'hint', style: 'align-self:center' }, 'Arvotut pallot tulevat tähän'));

  renderTicker(s, st); renderFeed(s); renderCard(s, st, shownNow ? ball.n : 0); renderToggle(s, st); renderResults(s); renderParty(s); renderLobby();
  if (!machine) { const h = $('#hero'), n = ball ? ball.n : 0; h.dataset.n = shownNow ? label(n) : '?'; h.style.setProperty('--c', shownNow ? COLORS[col(n)] : '#7b5cff'); h.classList.toggle('spin', live && !shownNow); }
  S.moveUntil = performance.now() + 700;
}
function setNum(t) { const n = $('#num'); if (n.textContent !== t) { n.textContent = t; n.dataset.t = t; n.classList.toggle('txt', t.length > 5); } }

function renderPlayers(s, st) {
  const box = $('#players'), many = S.g.names.length; box.hidden = !many; if (!many) return;
  const live = s.phase === 'draw' || s.phase === 'win', order = range(many).sort((a, b) => (b === S.me) - (a === S.me) || (live ? st.left[a] - st.left[b] : 0) || a - b);
  const old = new Map([...box.children].map(e => [e.dataset.i, e.offsetLeft]));
  const now_ = S.g.code + S.me + S.g.names.join();
  if (box.children.length !== many || box.dataset.g !== now_) {
    box.dataset.g = now_;
    const keys = S.g.keys || S.g.names;                          // juuri liittynyt pomppaa riviin
    put(box, order.map(i => el('button', { class: 'pl' + (i === S.me ? ' me' : '') + (S.fresh && !S.fresh.has(keys[i]) ? ' tuli' : ''), 'data-i': i, onclick: () => peek(i) }, avatar(i), el('em'), el('span', null, nameOf(i))))); S.fresh = new Set(keys);
  }
  const wins = winCount(s);
  for (const i of order) {
    const e = box.querySelector(`[data-i="${i}"]`), left = st.left[i], won = live && left === 0, tag = e.querySelector('em');
    const off = !s.round.inn[i], away = waiting() && R.host && R.lost(R.state.p[i][0]);
    tag.textContent = off ? 'odottaa' : away ? 'ei yhteyttä' : won ? 'BINGO!' : live ? (left === 1 ? 'Enää 1!' : left + ' jäljellä') : s.phase === 'lobby' ? 'mukana' : wins[i] === 1 ? '1 voitto' : wins[i] + ' voittoa';
    e.classList.toggle('near', live && left === 1); e.classList.toggle('off', !off && !live && s.phase !== 'lobby' && !wins[i]); e.classList.toggle('idle', off || away); e.classList.toggle('won', won || (!live && s.phase !== 'lobby' && wins[i] > 0));
  }
  if ([...box.children].some((e, n) => +e.dataset.i !== order[n])) {
    order.forEach(i => box.append(box.querySelector(`[data-i="${i}"]`)));
    if (!calm) for (const e of box.children) { const d = (old.get(e.dataset.i) ?? e.offsetLeft) - e.offsetLeft; if (d) e.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,1.2,.4,1)' }); }
  }
}
function winCount(s) {
  const out = S.g.names.map(() => 0), t = now();
  for (const r of S.p.plan) for (const w of r.wins) if (t >= w.from) w.who.forEach(i => out[i]++);
  return out;
}
function renderTicker(s, st) {
  const box = $('#ticker'), near = st.left.map((l, i) => l === 1 ? i : -1).filter(i => i >= 0), live = s.phase === 'draw' || s.phase === 'win';
  let t = '', hot = false;
  if (live && S.g.names.length) {
    if (near.includes(S.me)) { const need = neededNumbers(s.round.cards[S.me], st.masks[S.me], st.goal).map(label); t = need.length <= 3 ? `Sinulta puuttuu enää ${need.length > 1 ? need.slice(0, -1).join(', ') + ' tai ' + need[need.length - 1] : need[0]}!` : 'Sinulta puuttuu enää yksi numero!'; hot = true; }
    else if (near.length) { t = near.length === 1 ? `${S.g.names[near[0]]} on 1 pallon päässä bingosta!` : near.length <= 3 ? `${people(near)} ovat 1 pallon päässä bingosta!` : `${near.length} pelaajaa on 1 pallon päässä bingosta!`; hot = true; }
    else if (s.shown && st.left.some(l => l < 99)) { const min = Math.min(...st.left), who = st.left.flatMap((l, i) => l === min ? [i] : []); t = min ? `Lähimpänä: ${who.length <= 3 ? people(who) : who.length + ' pelaajaa'}, ${min} puuttuu` : ''; }
  } else if (live) t = `${s.shown}/75 palloa arvottu`;
  else if (s.phase === 'lobby') t = 'Voit katsoa korttiasi jo nyt';
  if (s.phase === 'lobby' && !(S.me >= 0 && S.me !== null)) t = '';
  if (!hot && S.me >= 0 && S.me !== null && !s.round.inn[S.me]) t = S.g.from[S.me] < S.g.rounds ? `Pääset mukaan ${S.g.from[S.me] + 1}. kierroksella` : 'Pääset mukaan seuraavassa pelissä';
  const bolt = () => svg('M13 2L4 14h6l-1 8 9-12h-6z');
  put(box, hot && bolt(), t, hot && bolt()); box.classList.toggle('hot', hot);
}
function renderFeed(s) {
  const out = [], names = S.g.names; if (!names.length) { put('#feed'); $('#feed').style.display = 'none'; return; } $('#feed').style.display = '';
  const add = (i, t) => out.push(el('li', null, avatar(i), el('span', null, t)));
  for (let k = s.shown - 1; k >= 0 && out.length < 4; k--) {
    const b = s.round.balls[k], before = k ? s.round.balls[k - 1] : null, t = now();
    for (const w of s.round.wins) if (w.k === k && t >= w.from) w.who.forEach(i => add(i, `${nameOf(i)}: ${GOAL[w.goal][1]}`));
    b.hit.forEach(i => { if (b.left[i] === 1 && (!before || before.left[i] > 1 || before.goal !== b.goal)) add(i, `${nameOf(i)}: ${label(b.n)} osui, enää 1 puuttuu!`); else if (names.length <= 6 || i === S.me) add(i, `${nameOf(i)}: ${label(b.n)} osui`); });
  }
  if (!out.length) { const i = S.me >= 0 && S.me !== null ? S.me : 0; add(i, s.phase === 'lobby' ? 'Osumat ja voitot näkyvät tässä' : 'Ei osumia vielä'); }
  put('#feed', out.slice(0, 4));
}
function renderCard(s, st, fresh) {
  const box = $('#mycard'), bar = $('#bar'), play = inRound(s, S.me);
  const key = [S.g.code, S.g.seed, s.r, s.shown, S.me, st.goal, play && st.left[S.me]].join();
  bar.hidden = !play; if (box.dataset.k === key) return;
  box.dataset.k = key;
  if (!play) { put(box, boardOf(s.round.balls.slice(0, s.shown))); return; }
  const mask = st.masks[S.me], card = s.round.cards[S.me], need = st.left[S.me] === 1 ? neededNumbers(card, mask, st.goal) : [];
  const lines = LINES.reduce((m, l) => (l & ~mask) === 0 ? m | l : m, 0);
  put(box, cardOf(card, mask, { fresh, need, lines }));
  const n = ones(mask); bar.querySelector('i').style.setProperty('--p', n / 25); bar.querySelector('span').textContent = `Koko kortti: ${n}/25`;
}
function renderToggle(s, st) {
  const b = $('#toggle'), play = inRound(s, S.me), back = S.view === 'card', tag = b.querySelector('b');
  b.querySelector('span').textContent = back ? 'Katso arvontaa' : play ? 'Oma kortti' : 'Numerotaulu';
  const live = s.phase === 'draw' || s.phase === 'win'; tag.hidden = back || !play || !live;
  if (!tag.hidden) { const l = st.left[S.me]; tag.textContent = l === 0 ? 'BINGO!' : st.goal === 1 ? `${5 - l}/5` : l === 1 ? '1 puuttuu!' : `${l} jäljellä`; tag.classList.toggle('hot', l <= 1); }
}

/* ---------- kierroksen tulos ---------- */
function renderResults(s) {
  const main = $('#main'); let box = $('#results'); const open = s.phase === 'break' || s.phase === 'over';
  if (!open) { box?.remove(); return; }
  if (box && box.dataset.k === s.phase + s.r) return; box?.remove();
  const over = s.phase === 'over', wins = winCount(s), order = range(S.g.names.length).sort((a, b) => wins[b] - wins[a]).filter(i => wins[i]);
  box = el('div', { id: 'results', 'data-k': s.phase + s.r },
    el('h2', null, el('b', { class: 'gold', 'data-t': over ? 'Peli päättyi' : `${s.r + 1}. kierros ohi` }, over ? 'Peli päättyi' : `${s.r + 1}. kierros ohi`)),
    S.g.names.length ? el('ol', { class: 'score' }, (over && S.g.rounds > 1 ? [] : s.round.wins).map(w => el('li', null, avatar(w.who[0]), el('span', null, people(w.who)), el('b', null, GOAL[w.goal][0]))),
      (over && S.g.rounds > 1) ? order.map(i => el('li', null, avatar(i), el('span', null, nameOf(i)), el('b', null, wins[i] === 1 ? '1 voitto' : wins[i] + ' voittoa'))) : []) : el('p', null, 'Kaikki 75 palloa on arvottu.'),
    over ? [S.demo ? el('button', { class: 'big', onclick: () => { leave(); openNew(); } }, 'Luo oma peli') : R?.host ? el('button', { class: 'big', onclick: () => { snd.unlock(); R.again(); } }, 'Uusi peli samalla porukalla') : el('p', null, `${R?.state?.by || 'Pelin luoja'} voi aloittaa uuden pelin. Pysy tällä sivulla, niin olet mukana.`), el('button', { class: 'neon', onclick: leave }, 'Etusivulle')]
      : [el('p', null, 'Seuraava kierros alkaa'), el('time', { id: 'breaktime' })]);
  main.append(box);
}

/* ---------- BINGO! ---------- */
function laurel(i) {
  const leaf = [], NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-50 -50 100 100');
  for (const side of [-1, 1]) for (let k = 0; k < 8; k++) for (const out of [0, 1]) {
    const a = (160 - k * 18.5) * Math.PI / 180, r = out ? 46 : 38.5, e = document.createElementNS(NS, 'ellipse');
    const x = Math.sin(a) * r * side, y = -Math.cos(a) * r; e.setAttribute('rx', 7.4 - k * .35); e.setAttribute('ry', 3.1); e.setAttribute('fill', out ? '#ffcf4a' : '#f0a020'); e.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(side * ((160 - k * 18.5) - 90 + (out ? -52 : 40)) + (side < 0 ? 180 : 0)).toFixed(0)})`); leaf.push(e);
  }
  s.append(...leaf); return el('div', { class: 'laurel' }, s, avatar(i));
}
function renderParty(s) {
  const box = $('#party'), w = s.win, key = w ? s.r + ':' + w.goal : '';
  if (box.dataset.k === key) return; box.dataset.k = key; box.classList.toggle('on', !!w);
  if (!w) { setTimeout(() => { if (!box.dataset.k) put('#show'); }, 400); return; }
  const mine = w.who.includes(S.me), solo = w.who.length === 1, verb = mine ? (solo ? 'sait' : 'saitte') : solo ? 'sai' : 'saivat';
  const masks = s.round.balls[w.k].masks, all = mine ? [S.me, ...w.who.filter(i => i !== S.me)] : w.who, shown = all.slice(0, 2);
  put('#show', el('h2', null, el('b', { class: 'gold', 'data-t': 'BINGO!' }, 'BINGO!')),
    el('div', { class: solo ? 'crown' : 'crown many' }, el('div', null, all.slice(0, 3).map(laurel)), el('div', { class: 'plate' }, w.who.length > 3 ? (mine ? `Sinä ja ${w.who.length - 1} muuta saitte bingon!` : `${w.who.length} pelaajaa sai bingon!`) : `${people(w.who)} ${verb} bingon!`)),
    el('div', { class: 'ribbon' }, GOAL[w.goal][1]),
    el('div', { class: 'pairs' }, shown.map(i => { const m = masks[i], lines = w.goal === 9 ? ALL : LINES.reduce((q, l) => (l & ~m) === 0 ? q | l : q, 0); return el('div', null, solo ? null : nameOf(i), cardOf(s.round.cards[i], m, { lines })); })),
    el('p', null, w.last ? (s.r + 1 < S.g.rounds ? 'Kierros ratkesi!' : 'Peli ratkesi!') : ['Peli jatkuu, seuraavaksi ', GOAL[MODES[S.g.mode][MODES[S.g.mode].indexOf(w.goal) + 1]][0], '. ', el('b', { id: 'partytime' })]));
}

/* ---------- sekuntikellot ---------- */
function clocks(s) {
  const sec = [s.phase, Math.ceil(s.left / 1000), S.view, s.tau < REVEAL].join(); const ring = $('#ring');
  if (s.phase === 'draw' && !s.ending) ring.style.setProperty('--p', clamp(1 - s.left / S.g.gap).toFixed(3));
  if (sec === S.sec) return; S.sec = sec;
  const next = $('#next'); next.style.visibility = s.phase === 'draw' && !s.ending ? 'visible' : 'hidden';
  if (s.phase === 'lobby') { if (!waiting()) { setNum(mmss(s.left)); if (s.left < 5500 && s.left > 200) snd.tick(false); } }
  else if (s.phase === 'draw') { text('#nextlabel', s.tau < REVEAL ? 'Numero selviää' : 'Seuraava numero'); text('#count', mmss(s.left)); }
  const b = $('#breaktime'); if (b) b.textContent = mmss(s.left);
  const p = $('#partytime'); if (p && s.win) p.textContent = mmss(s.win.to - now());
}

/* ---------- arvonnan hetket: äänet ja tärinä ---------- */
function moments(s) {
  const a = prevS; prevS = s; if (!a || a.g !== S.p) { s.g = S.p; return; } s.g = S.p;
  const live = s.phase === 'draw' || s.phase === 'win', same = a.r === s.r && a.k === s.k, at = t => live && same && a.tau < t && s.tau >= t && s.tau - a.tau < 1200;
  if (idle) { if (at(REVEAL)) machine?.boom(); return; }      // etusivun näytös on äänetön
  if (live && !same && s.tau < 800 && s.r === a.r) snd.tick(true);
  if (s.r === 0 && a.phase === 'lobby' && s.phase === 'lobby' && a.left > 3400 && s.left <= 3400) snd.say('alku', 'Tervetuloa bingoon! Arvonta alkaa.');
  if (s.phase !== a.phase && s.phase === 'break') snd.say('kierros', 'Seuraava kierros alkaa pian.', .5);
  if (s.phase !== a.phase && s.phase === 'over') snd.say('loppu', 'Peli on päättynyt. Kiitos kaikille!', .5);
  if (at(T_TUBE)) snd.tube();
  if (at(T_OUT)) snd.pop();
  if (at(REVEAL)) {
    const n = s.ball.n; machine?.boom(); snd.reveal(); text('#say', `Uusi numero ${label(n)}`); snd.say(n, `${SPOKEN[letter(n)]}. ${n}.`, .62);
    const mine = s.ball.hit.includes(S.me); try { navigator.vibrate?.(mine ? [30, 60, 60] : 25); } catch { /* ei tärinää */ }
    if (mine) { setTimeout(() => snd.mine(), snd.voice ? 380 : 620); fx.paper(26, innerWidth / 2, innerHeight * .46, -Math.PI / 2, 2.6, 420); }
  }
  if (s.win && a.win !== s.win) {
    const mine = s.win.who.includes(S.me); snd.win(mine); snd.say('voitto' + s.win.goal, `Bingo! ${GOAL[s.win.goal][1]}`, .9);
    const n = mine ? 130 : 70; fx.paper(n, 0, innerHeight * .8, -1.05, .7, 1250); fx.paper(n, innerWidth, innerHeight * .8, -2.09, .7, 1250); fx.next = .15; try { navigator.vibrate?.(mine ? [80, 60, 80, 60, 240] : 60); } catch { /* ei tärinää */ }
  }
}

/* ---------- pääsilmukka ---------- */
let rectCache = null, rectAt = 0, lastT = 0, beat = 0;
function rects(t) {
  if (rectCache && t - rectAt < 250 && t > (S.moveUntil || 0)) return rectCache; rectAt = t;
  const box = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const st = box(S.p ? $('#stage') : $('#home .stage')), hero = box(S.p ? $('#hero') : $('#home .hero')), slot = S.p && S.view === 'draw' ? $('#rack .ball') : null;
  if (!S.p || S.view === 'draw' || wide.matches) st.h -= hero.h * .42;
  return rectCache = { stage: st, hero, slot: slot && box(slot) };
}
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.1, (t - lastT) / 1000 || .016); lastT = t;
  if (!S.p && (!idle || now() > idle.end - 2000)) idle = plan({ seed: Math.random() * 1e9 | 0, start: Math.round(now()) + 1600, gap: 11000, mode: 0, rounds: 1, names: [], title: '', emoji: 0 });
  const p = S.p || idle, s = moment(p, now()); let tense = false;
  if (S.p) {
    const live = s.phase === 'draw' || s.phase === 'win', done = s.round.wins.filter(w => now() >= w.to).length;
    const key = [s.phase, s.r, s.k, s.shown, done, s.win?.goal, live && s.tau < 500, S.me, S.view, wide.matches].join();
    if (key !== S.key) { S.key = key; render(s); S.tense = live && S.g.names.length > 0 && standing(s).left.includes(1); }
    tense = S.tense && s.phase === 'draw'; clocks(s);
  }
  moments(s);
  if (tense && (beat -= dt) < 0 && s.tau < REVEAL) { snd.heart(); beat = 1; }
  if (machine) {
    try {
      machine.frame(dt, s, s.ball ? s.ball.n : 1, s.k > 0 && s.round.balls[s.k - 1] ? s.round.balls[s.k - 1].n : 0, rects(t), tense);
      const D = machine.drum; if (S.p) { snd.knocks(D.hits, dt); if (machine.events.length) snd.zap(); } snd.spin(S.p && machine.spin > .2 ? (machine.spin - .2) * 1.25 : 0);
      D.hits.length = 0; machine.events.length = 0;
      // hidas laite: tarkkuutta vähennetään, jotta liike pysyy sulavana
      if (dt > .03 && dt < .1) machine.slow++; else machine.slow = Math.max(0, machine.slow - .5);
      if (machine.slow > 45 && machine.dpr > 1) { machine.dpr = Math.max(1, machine.dpr * .78); machine.slow = 0; machine.resize(); }
    } catch (e) { flat(e); }
  }
  fx.frame(dt, S.p && s.phase === 'win');
}

/* ---------- pelin avaaminen ja poistuminen ---------- */
const linkOf = code => location.href.split('#')[0] + '#' + code;
const myId = () => { const id = store.all().id || 'p' + rid(7); store.set({ id }); return id; };
function showGame(g, { me = -1, demo = false, keep = false } = {}) {       // keep: sama peli jatkuu, vain pelaajat muuttuivat
  S.g = g; S.p = plan(g); S.me = me; S.demo = demo; S.key = ''; S.sec = ''; idle = null; rectCache = null; prevS = null; $('#mycard').dataset.k = '';
  if (keep) return;
  S.view = 'draw'; S.fresh = null; $('#home').hidden = true; $('#app').hidden = false; $('#num').dataset.is = ''; put('#players'); $('#results')?.remove(); $('#party').className = ''; $('#party').dataset.k = ''; put('#show'); if (machine) machine.fresh = false; keepAwake();
}
function enter(code, state = null, host = false) {
  const old = store.all().room, mine = old?.code === code ? old : null; host = host || !!mine?.host; state = state || mine?.state || null;
  R?.close(); if (S.p) hide(); S.asked = false; S.look = false; clock.host = false;
  if (state && mine?.off != null && !(host && clock.synced)) { clock.off = mine.off; clock.host = !host; }
  if (location.hash !== '#' + code) location.hash = code;
  R = new Room(code, { host, id: myId(), state, on: { change: sync, link: linked, joined: (n, from) => { if (n !== store.all().name) toast(from ? `${n} liittyi ja pääsee mukaan ${from < R.state.rounds ? from + 1 + '. kierroksella' : 'seuraavaan peliin'}` : `${n} liittyi mukaan!`); snd.fx('oma', { g: .5 }); }, refused } });
  store.set({ room: { ...mine, code, host, state } }); if (store.all().voice === code) setVoice(true); if (host) only(R);
  if (state) sync(); else askName();
}
/* Palvelin saa olla auki vain yhdessä välilehdessä: jos luoja avaa oman linkkinsä uudestaan, viimeisin välilehti jatkaa. */
function only(room) {
  navigator.locks?.request('bingo-' + room.code, { steal: true }, () => new Promise(() => {})).catch(() => { if (R !== room) return; R.close(); R = null; setVoice(false); hide(); renderHome(); toast('Peli jatkuu toisessa välilehdessä.'); });
}
function sync() {                          // huoneen tilanne muuttui: päivitetään näkymä
  const st = R.state, me = R.mine(), key = [st.n, st.run, st.start, st.seed, st.ball, st.mode, st.gap, st.rounds].join(), was = S.room; S.room = R.code + key;
  store.set({ room: { code: R.code, host: R.host, state: st, off: clock.off } }); for (const id of ['#h-qr', '#h-name']) if ($(id).dataset.t) text(id, st.title);
  const same = was === S.room && S.g && !S.demo; if (!same && was && !$('#dlg-name').open) closeAll();
  showGame(gameOf(st, R.code), { me, keep: same });
  if (me >= 0) { S.look = false; if ($('#dlg-name').open && $('#dlg-name').dataset.is === 'liity') $('#dlg-name').close(); }
  else if (!R.host && !S.look && !R.want) askName();
  linked();
}
function linked() { S.key = ''; const p = $('#n-wait'); if (p && $('#dlg-name').open) text('#n-wait', linkText()); const l = $('#l-link'); if (l) { text('#l-link', linkText()); l.classList.toggle('bad', !R.net.online); } }
function linkText() {
  if (!R) return ''; const old = Date.now() - R.born > 9000;
  if (R.host) return R.net.online ? 'Kaverit voivat liittyä. Pidä tämä sivu auki.' : old ? 'Nettiyhteyttä ei saada. Tarkista verkko.' : 'Avataan yhteyttä…';
  return !R.net.online ? (old ? 'Nettiyhteyttä ei saada. Tarkista verkko.' : 'Avataan yhteyttä…') : R.heard ? (R.want ? 'Liitytään…' : '') : old ? 'Odotetaan pelin luojan puhelinta. Pelin pitää olla siinä auki.' : 'Haetaan peliä…';
}
function hide() { S.g = S.p = null; S.demo = false; S.room = null; prevS = null; rectCache = null; $('#app').hidden = true; $('#home').hidden = false; $('#results')?.remove(); $('#lobby')?.remove(); $('#party').className = ''; $('#party').dataset.k = ''; put('#show'); closeAll(); document.body.dataset.wait = ''; }
function leave() {
  if (S.demo) setVoice(false); if (R) { R.bye(); R.close(); if (!R.host) store.set({ room: null }); R = null; setVoice(false); } clock.host = false;
  hide(); if (location.hash) { try { history.replaceState(null, '', location.href.split('#')[0]); } catch { location.hash = ''; } } renderHome();
}
function renderHome() {
  const o = store.all().room, b = $('#resume'), st = o?.state, ok = !!st && (!st.run || plan(gameOf(st, o.code)).end > now() - (o.host ? 6 * 36e5 : 0)); b.hidden = !ok; if (ok) { b.textContent = `Jatka: ${st.title}`; b.onclick = () => { snd.unlock(); enter(o.code); }; } $('#new').className = ok ? 'neon' : 'big';
}
let toastAt = 0;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastAt); toastAt = setTimeout(() => e.classList.remove('on'), 3200); }

/* ---------- odotushuone: luoja näyttää koodin ja käynnistää arvonnan ---------- */
function renderLobby() {
  const show = waiting() && R.host, box = $('#lobby'), go = $('#begin'); go.hidden = !show; $('#toggle').hidden = show; if (!show) { box?.remove(); return; }
  const n = S.g.names.length; go.textContent = n === 1 && S.me === 0 ? 'Aloita yksin' : 'Aloita arvonta'; if (box?.dataset.k === R.code) return; box?.remove();
  $('#main').append(el('div', { id: 'lobby', 'data-k': R.code },
    el('button', { class: 'qr', 'aria-label': 'Näytä QR-koodi koko näytöllä', onclick: bigQR }, qrOf(linkOf(R.code))),
    el('p', { class: 'koodi' }, 'Koodi ', el('b', null, R.code.slice(0, 4) + ' ' + R.code.slice(4))),
    el('div', { class: 'two' }, el('button', { class: 'neon', onclick: sendInvite }, 'Lähetä kutsu'), el('button', { class: 'neon', onclick: () => nameBox('lisaa') }, 'Lisää pelaaja')),
    el('p', { class: 'hint', id: 'l-link' }, linkText())));
}
$('#begin').onclick = () => { snd.unlock(); if (waiting() && R.host) R.begin(); };

/* ---------- ikkunat ---------- */
const open = id => { const d = $(id); if (!d.open) d.showModal(); d.querySelector('.body')?.scrollTo(0, 0); };
const closeAll = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
document.querySelectorAll('dialog').forEach(d => { d.querySelector('.x').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); });
/* ---------- oma nimi ---------- */
function nameBox(is) {                      // liity: kaveri liittyy, vaihda: oma nimi uusiksi, lisaa: luoja lisää kaverin itse
  const d = $('#dlg-name'); d.dataset.is = is; const st = R.state; $('#h-name').dataset.t = is === 'liity' && st ? '1' : '';
  text('#h-name', is === 'lisaa' ? 'Lisää pelaaja' : is === 'vaihda' ? 'Vaihda nimi' : st ? st.title : 'Liity peliin');
  text('#n-text', is === 'lisaa' ? 'Kaverille, jonka puhelin ei saa yhteyttä. Näet hänen korttinsa napauttamalla hänen nimeään.' : is === 'vaihda' ? 'Nimi vaihtuu kaikkien puhelimissa.' : 'Kirjoita nimesi, niin saat oman kortin.');
  $('#n-name').value = is === 'lisaa' ? '' : (S.g && S.me >= 0 ? S.g.names[S.me] : store.all().name || ''); text('#n-ok', is === 'lisaa' ? 'Lisää' : is === 'vaihda' ? 'Vaihda' : 'Liity peliin'); $('#n-look').hidden = is !== 'liity'; nameErr(''); $('#n-ok').disabled = false;
  text('#n-wait', is === 'liity' ? linkText() : ''); open('#dlg-name'); if (!$('#n-name').value) $('#n-name').focus();
}
const nameErr = t => { const e = $('#n-err'); e.hidden = !t; e.textContent = t; };
const askName = () => { if (!$('#dlg-name').open) nameBox('liity'); else if (R.state) { $('#h-name').dataset.t = '1'; text('#h-name', R.state.title); } };
function giveName() {
  const is = $('#dlg-name').dataset.is, name = clip($('#n-name').value, MAX_NAME); if (!name) return nameErr('Kirjoita nimi.'); nameErr(''); snd.unlock();
  if (is === 'lisaa') { if (!R.add(name)) return nameErr(S.g.names.length >= MAX_PLAYERS ? `Mukaan mahtuu ${MAX_PLAYERS} pelaajaa.` : `${name} on jo mukana.`); $('#dlg-name').close(); return; }
  store.set({ name }); if (R.host) { R.admit(R.id, name); $('#dlg-name').close(); return; }
  $('#n-ok').disabled = true; R.join(name); text('#n-wait', R.net.online && R.heard ? 'Liitytään…' : linkText()); if (is === 'vaihda') $('#dlg-name').close();
}
function refused(why) { const t = why === 'nimi' ? 'Joku käyttää jo tätä nimeä. Kokeile toista.' : `Peli on täynnä, mukaan mahtuu ${MAX_PLAYERS} pelaajaa.`; if ($('#dlg-name').open) { nameErr(t); text('#n-wait', ''); $('#n-ok').disabled = false; } else toast(t); }
$('#n-ok').onclick = giveName; $('#n-name').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); giveName(); } };
$('#n-look').onclick = () => { S.look = true; $('#dlg-name').close(); };
$('#dlg-name').addEventListener('close', () => { if ($('#dlg-name').dataset.is === 'liity' && R && !R.want && R.mine() < 0) { S.look = true; if (!R.state) leave(); } });

function peek(i) {
  const s = moment(S.p, now()), st = standing(s), mask = st.masks[i]; text('#h-peek', i === S.me ? 'Oma korttisi' : S.g.names[i]);
  put('#p-body', cardOf(s.round.cards[i], mask, { lines: LINES.reduce((m, l) => (l & ~mask) === 0 ? m | l : m, 0), need: st.left[i] === 1 ? neededNumbers(s.round.cards[i], mask, st.goal) : [] }), el('p', { class: 'hint' }, `${ones(mask)}/25 merkitty.${s.round.inn[i] ? ` ${GOAL[st.goal][0][0].toUpperCase() + GOAL[st.goal][0].slice(1)}: ${st.left[i]} puuttuu.` : ' Mukana myöhemmin.'}`),
    waiting() && R.host && el('button', { class: 'neon', onclick: () => { const id = R.state.p[i]?.[0]; $('#peek').close(); if (id) R.remove(id); } }, i === S.me ? 'En pelaa itse' : 'Poista pelistä')); open('#peek');
}
function showBoard() { const s = moment(S.p, now()); text('#h-peek', `Arvotut numerot ${s.shown}/75`); put('#p-body', boardOf(s.round.balls.slice(0, s.shown))); closeAll(); open('#peek'); }
$('#rackbox').onclick = showBoard;

/* ---------- kutsu ---------- */
function invite() { text('#i-when', waiting() ? 'Peli ei ole vielä alkanut.' : 'Kesken pelin tullut voi katsoa heti ja pääsee mukaan seuraavalta kierrokselta.'); $('#i-link').value = linkOf(R.code); put('#i-qr', qrOf(linkOf(R.code))); text('#i-copy', 'Lähetä kutsu'); open('#dlg-invite'); }
function bigQR() { $('#h-qr').dataset.t = '1'; text('#h-qr', R.state.title); put('#q-big', qrOf(linkOf(R.code))); text('#q-code', R.code.slice(0, 4) + ' ' + R.code.slice(4)); open('#dlg-qr'); }
$('#i-qr').onclick = bigQR; $('#dlg-qr').onclick = () => $('#dlg-qr').close();
async function sendInvite() {
  const url = linkOf(R.code), msg = `${R.state.title} ${EMOJI[R.state.emoji]} Avaa linkki, kirjoita nimesi ja olet mukana!`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: R.state.title, text: msg, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(msg + '\n' + url); toast('Kutsu kopioitu! Liitä se kavereille.'); } catch { invite(); $('#i-link').focus(); $('#i-link').select(); toast('Kopioi linkki painamalla sitä pitkään.'); }
}
$('#i-copy').onclick = sendInvite; $('#i-link').onclick = e => e.target.select(); $('#i-go').onclick = () => $('#dlg-invite').close();

/* ---------- liittyminen koodilla ---------- */
$('#join').onclick = () => { $('#j-code').value = ''; $('#j-err').hidden = true; open('#dlg-join'); $('#j-code').focus(); };
const tryJoin = () => { const c = roomOf($('#j-code').value); $('#j-err').hidden = !!c; if (c) { snd.unlock(); closeAll(); enter(c); } };
$('#j-ok').onclick = tryJoin; $('#j-code').onkeydown = e => { if (e.key === 'Enter') tryJoin(); };

/* ---------- uusi peli ja asetukset ---------- */
const DAYS = ['Sunnuntai', 'Maanantai', 'Tiistai', 'Keskiviikko', 'Torstai', 'Perjantai', 'Lauantai'];
function usual() { const d = new Date(), m = d.getMonth() + 1, k = d.getDate(); return m === 12 && k > 22 && k < 27 ? ['Joulubingo', 2] : m === 12 && k === 31 ? ['Uudenvuodenbingo', 3] : [DAYS[d.getDay()] + '-Bingo', 1]; }
const F = { title: '', emoji: 1, mode: 2, gap: 11000, rounds: 1 };
function seg(id, list, key) { put(id, list.map(([v, a, b]) => el('button', { type: 'button', 'aria-pressed': String(F[key] === v), 'aria-label': key === 'emoji' ? 'Kuvake ' + a : null, onclick: () => { F[key] = v; form(); } }, a, b && el('small', null, b)))); }
function form() {
  seg('#f-emoji', EMOJI.map((e, i) => [i, e]), 'emoji');
  seg('#f-mode', [[0, '1 rivi', 'nopea'], [1, '1 rivi +', 'koko kortti'], [2, '1–3 riviä +', 'koko kortti']], 'mode');
  seg('#f-gap', [[8000, 'Nopea', '8 s'], [11000, 'Normaali', '11 s'], [16000, 'Rauhallinen', '16 s']], 'gap');
  seg('#f-rounds', ROUNDS.map(n => [n, String(n)]), 'rounds');
  clearTimeout(form.t); form.t = setTimeout(() => {
    const n = Math.max(4, S.g && !S.demo ? S.g.names.length : 6), one = range(8).map(i => plan({ seed: 7 + i, start: 0, gap: F.gap, mode: F.mode, rounds: 1, names: Array(n).fill('') }).end).reduce((a, b) => a + b) / 8;
    text('#f-info', `Kesto noin ${Math.round((one * F.rounds + BREAK * (F.rounds - 1)) / 60000)} min`);
  }, 60);
}
const fail = t => { const e = $('#f-err'); e.hidden = !t; e.textContent = t || ''; };
$('#form').onsubmit = e => { e.preventDefault(); $('#f-ok').click(); };
function openNew(edit) {                    // edit: odotushuoneen asetukset
  const [t, e] = usual(), d = edit ? R.state : store.all().draft || {}; F.edit = !!edit; for (const k of ['mode', 'gap', 'rounds']) if (d[k] != null) F[k] = d[k]; F.title = edit ? d.title : t; F.emoji = edit ? d.emoji : e;
  text('#h-new', edit ? 'Pelin asetukset' : 'Uusi peli'); text('#f-ok', edit ? 'Tallenna' : 'Luo peli'); $('#f-who').hidden = !!edit; $('#f-title').value = F.title; $('#f-name').value = store.all().name || ''; fail(''); form(); closeAll(); open('#dlg-new');
}
$('#new').onclick = () => openNew();
$('#f-ok').onclick = () => {
  const g = { title: clip($('#f-title').value, MAX_TITLE) || usual()[0], emoji: F.emoji, mode: F.mode, gap: F.gap, rounds: F.rounds }, name = clip($('#f-name').value, MAX_NAME); store.set({ draft: { mode: F.mode, gap: F.gap, rounds: F.rounds } }); snd.unlock();
  if (F.edit) { closeAll(); R.edit(g); return; }
  const id = myId(), code = newRoom(); if (name) store.set({ name }); if (snd.canSpeak()) store.set({ voice: code });
  closeAll(); enter(code, { n: 1, q: 1, run: false, ...g, seed: seed30(), ball: 0, start: 0, by: name, p: name ? [[id, name, 0, rid(6)]] : [] }, true);
};

/* ---------- esittely ---------- */
$('#demo').onclick = () => {
  const names = ['Sinä', 'Matti', 'Sanna', 'Laura', 'Pekka', 'Ville', 'Elina']; let g, tries = 0;   // etsitään arvonta, jossa bingo tulee nopeasti
  do g = { seed: Math.random() * 2 ** 30 | 0, start: 0, gap: 8000, mode: 0, rounds: 1, emoji: 1, title: 'Perjantai-Bingo', names }; while (++tries < 3000 && plan(g).plan[0].wins[0].k > 8);
  g.start = Math.ceil(now() / 1000) * 1000 + 3000; g.code = 'esittely-' + g.seed; setVoice(true); if (R) { R.close(); R = null; } S.room = null; showGame(g, { me: 0, demo: true });
};

/* ---------- valikko ---------- */
function setSound(on) { snd.on = on; if (on && snd.ctx) snd.load('aanet'); store.set({ snd: on }); $('#m-snd').setAttribute('aria-checked', on); $('#mute').setAttribute('aria-pressed', !on); $('#mute').setAttribute('aria-label', on ? 'Mykistä äänet' : 'Äänet päälle'); put('#mute', svg(on ? ['M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z', 'M15.500 9a4.200 4.200 0 010 6', 'M18.200 6.500a8 8 0 010 11'] : ['M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z', 'M16 9.500l5 5M21 9.500l-5 5'])); }
function setVoice(on) { snd.voice = on; $('#m-voice').setAttribute('aria-checked', on); if (!on) snd.quiet(); else if (snd.ctx) return snd.load('kuuluttaja'); }
$('#mute').onclick = () => { snd.unlock(); const on = !snd.on; setSound(on); if (!on) { snd.had = snd.voice; setVoice(false); } else if (snd.had) setVoice(true); };
$('#m-snd').onclick = () => setSound(!snd.on);
$('#m-voice').onclick = async () => { snd.unlock(); await setVoice(!snd.voice); if (R) store.set({ voice: snd.voice ? R.code : null }); snd.say('alku', 'Tervetuloa bingoon!'); };
$('#menu').onclick = () => { $('#m-voice').hidden = !snd.canSpeak(); $('#m-invite').hidden = $('#m-who').hidden = !R; $('#m-set').hidden = !(waiting() && R.host); $('#m-board').hidden = waiting(); text('#m-who', S.me >= 0 ? 'Vaihda nimi' : 'Liity mukaan pelaajaksi'); adj(); open('#dlg-menu'); };
$('#m-invite').onclick = () => { closeAll(); invite(); };
$('#m-set').onclick = () => { closeAll(); openNew(true); };
$('#m-board').onclick = showBoard;
$('#m-who').onclick = () => { closeAll(); nameBox(S.me >= 0 || R.host ? 'vaihda' : 'liity'); };
$('#m-leave').onclick = leave;
const adj = () => text('#m-adj', (clock.adj > 0 ? '+' : clock.adj < 0 ? '−' : '') + String(Math.abs(clock.adj) / 1000).replace('.', ',') + ' s');
document.querySelectorAll('.sync button').forEach(b => { b.onclick = () => { clock.adj += +b.dataset.ms; prevS = null; adj(); }; });
$('#toggle').onclick = () => { S.view = S.view === 'draw' ? 'card' : 'draw'; };

/* ---------- käynnistys ---------- */
const place = () => { (wide.matches ? $('#mine') : $('#draw')).append($('#feed')); S.key = ''; };
wide.addEventListener('change', place);
addEventListener('resize', () => { fx.size(); machine?.resize(); rectCache = null; S.moveUntil = performance.now() + 700; });
addEventListener('pointerdown', () => { snd.unlock(); if (S.p) keepAwake(); }, true);
addEventListener('hashchange', () => { const c = roomOf(location.hash); if (c && c !== R?.code) enter(c); });
addEventListener('online', () => R?.wake());
document.addEventListener('visibilitychange', () => { if (document.hidden) { snd.quiet(); snd.spin(0); } else { prevS = null; if (S.p) keepAwake(); R?.wake(); } });

(function start() {
  place(); fx.init(); setSound(store.all().snd !== false); setVoice(false); renderHome();
  const code = roomOf(location.hash); if (code) enter(code);
  requestAnimationFrame(loop); syncClock().then(() => { prevS = null; }); setInterval(() => { if (R && $('#dlg-name').open) linked(); }, 1000);
})();
$('#party').onclick = () => $('#party').classList.remove('on');

// 3D ladataan viimeisenä: peli toimii ilmankin.
function flat(e) { if (e) console.warn('3D ei käytössä:', e); machine = null; $('#gl').classList.remove('on'); document.body.classList.add('no3d'); S.key = ''; }
function build3D() {
  try { machine = new Machine($('#gl')); document.body.classList.remove('no3d'); $('#gl').classList.add('on'); S.key = ''; rectCache = null; } catch (e) { flat(e); }
}
$('#gl').addEventListener('webglcontextlost', e => { e.preventDefault(); const old = machine; flat(); old?.gl.dispose(); });
$('#gl').addEventListener('webglcontextrestored', build3D);
(function load(list) {
  if (!list.length) return flat();
  const s = el('script', { src: list[0] }); s.onerror = () => load(list.slice(1));
  s.onload = async () => {
    const font = document.fonts.load('900 40px Rubik', 'BINGO 14').catch(() => {});
    await Promise.race([font, new Promise(ok => setTimeout(ok, 2500))]); build3D(); font.then(() => machine?.paint());
  };
  document.head.append(s);
})(['kirjastot/three-0.160.0.min.js', 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js']);
