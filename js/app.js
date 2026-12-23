{
const { INK, CHAPTERS, LEVELS, blend, same, level, daily } = globalThis.Overprint;
const $ = id => document.getElementById(id);

const FILL = { 1: '#ffe100', 2: '#ff4fa8', 4: '#0a7cc4', 3: '#f5532d', 5: '#1f9a55', 6: '#5b3a9e', 7: '#2b2433' };
const NAME = { 0: 'paper', 1: 'yellow', 2: 'pink', 4: 'blue', 3: 'orange', 5: 'green', 6: 'purple', 7: 'black' };
const PLATE = { Y: 'Yellow', P: 'Pink', B: 'Blue', X: 'Frisket' };

/* ---- Saved progress. The page still works when storage is unavailable. ---- */
const KEY = 'overprint-1';
let save = { done: {}, work: {}, at: 0, marks: false, sound: true };
try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(v => String(v).padStart(2, '0')).join('-');
};

/* ---- Game state ---- */
let id;            // a level index, or 'YYYY-MM-DD' for a daily
let puzzle;        // { n, plates, solution, target }
let pos;           // where each plate is, or null
let order;         // plates from bottom to top, for picking up
let past;          // undo stack
let held = null;   // plate being moved: { i, from, at }
let won = false;

/* ---- Drawing. One cell is 10 units. ---- */
const MARK = {
  1: 'M2 2 8 8', 4: 'M8 2 2 8', 2: 'M5 2.6a2.4 2.4 0 1 0 .01 0',
};
const cellSvg = (mask, x, y) => {
  if (!mask) return '';
  let s = `<rect x="${x}" y="${y}" width="10.06" height="10.06" fill="${FILL[mask]}"/>`;
  // Halftone flecks, where the paper shows through the ink
  for (const [a, b, r] of [[2, 3, .35], [6.5, 1.5, .25], [8.3, 6, .35], [4, 7.6, .28]]) s += `<circle cx="${x + a}" cy="${y + b}" r="${r}" fill="#fff" opacity=".45"/>`;
  if (save.marks) for (const k of [1, 2, 4]) if (mask & k) s += `<path transform="translate(${x} ${y})" d="${MARK[k]}" fill="none" stroke="${mask === 1 ? '#221a33' : '#fff'}" stroke-width=".9" stroke-linecap="round"/>`;
  return s;
};
const outline = (cells, r0, c0) => {
  const has = new Set(cells.map(String));
  return cells.map(([r, c]) => {
    const x = (c0 + c) * 10, y = (r0 + r) * 10;
    return (has.has(`${r - 1},${c}`) ? '' : `M${x} ${y}h10`) + (has.has(`${r + 1},${c}`) ? '' : `M${x} ${y + 10}h10`)
      + (has.has(`${r},${c - 1}`) ? '' : `M${x} ${y}v10`) + (has.has(`${r},${c + 1}`) ? '' : `M${x + 10} ${y}v10`);
  }).join('');
};
const gridSvg = (n, cells) => {
  let lines = '';
  for (let i = 0; i <= n; i++) lines += `M${i * 10} 0V${n * 10}M0 ${i * 10}H${n * 10}`;
  return cells.map((m, i) => cellSvg(m, i % n * 10, Math.floor(i / n) * 10)).join('') + `<path d="${lines}" stroke="#221a33" stroke-opacity=".2" stroke-width=".3"/>`;
};
const setGrid = (svg, n, html) => { svg.setAttribute('viewBox', `-.5 -.5 ${n * 10 + 1} ${n * 10 + 1}`); svg.innerHTML = html; };
const friskSvg = (p, r = 0, c = 0) => p.cells.map(([a, b]) => {
  const x = (c + b) * 10, y = (r + a) * 10;
  return `<rect x="${x}" y="${y}" width="10" height="10" fill="#fffdf6"/><path d="M${x} ${y + 5}l5-5M${x} ${y + 10}l10-10M${x + 5} ${y + 10}l5-5" stroke="#8c86a0" stroke-width=".9"/>`;
}).join('') + `<path d="${outline(p.cells, r, c)}" stroke="#221a33" stroke-width=".8" stroke-linecap="round" fill="none"/>`;
const plateSvg = (p, size) => `<svg width="${p.w * size}" height="${p.h * size}" viewBox="-.5 -.5 ${p.w * 10 + 1} ${p.h * 10 + 1}" aria-hidden="true">${
  p.ink === 'X' ? friskSvg(p) : p.cells.map(([r, c]) => cellSvg(INK[p.ink], c * 10, r * 10)).join('')}</svg>`;
const describe = (n, cells) => Array.from({ length: n }, (_, r) => `Row ${r + 1}: ${cells.slice(r * n, r * n + n).map(m => NAME[m]).join(', ')}`).join('. ');

/* Positions as they look now, including the plate in the player's hand. */
const live = () => held ? pos.map((p, i) => i === held.i ? held.at : p) : pos;

function drawPaper() {
  const { n, plates } = puzzle, at = live(), cells = blend(n, plates, at);
  let html = gridSvg(n, cells);
  // Friskets come off once the print is finished.
  if (!won) plates.forEach((p, i) => { if (p.ink === 'X' && at[i]) html += friskSvg(p, ...at[i]); });
  if (held?.at) {
    const d = outline(plates[held.i].cells, ...held.at);
    html += `<path d="${d}" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="${d}" stroke="#221a33" stroke-width=".8" stroke-linecap="round"/>`;
  }
  setGrid($('paper'), n, html);
  $('paper').setAttribute('aria-label', 'Your print. ' + describe(n, cells));
}
function drawTray() {
  const size = innerWidth <= 600 ? 17 : 22, at = live();
  [...$('tray').children].forEach((b, i) => {
    const p = puzzle.plates[i];
    b.innerHTML = plateSvg(p, size);
    b.className = (at[i] || held?.i === i ? 'used' : '') + (held?.i === i ? ' held' : '');
    b.setAttribute('aria-label', `${PLATE[p.ink]} plate, ${p.cells.length} squares, ${at[i] ? `on the paper at row ${at[i][0] + 1}, column ${at[i][1] + 1}` : 'not placed'}`);
  });
}
const say = text => { $('status').textContent = text; };

function refresh() {
  const { n, plates, target } = puzzle;
  const print = blend(n, plates, pos), left = pos.filter(p => !p).length;
  const match = same(print, target);
  const before = won;
  won = match && !left;
  document.body.classList.toggle('won', won);
  drawPaper();
  drawTray();
  $('undo').disabled = !past.length;
  $('clear').disabled = left === plates.length;
  $('hint').disabled = won;
  $('next').hidden = !won;
  const isDaily = typeof id === 'string', last = id === LEVELS.length - 1;
  $('next').textContent = isDaily ? 'Back to levels' : last ? 'All prints' : 'Next print';
  if (won) {
    say(isDaily ? 'Daily printed. A new one comes tomorrow.' : last ? 'Printed. That was the last level.' : 'Printed. It matches the proof.');
    save.done[id] = 1;
    if (!before) chime();
  } else if (match) say(`It matches, but ${left === 1 ? 'one plate is' : `${left} plates are`} still unused.`);
  else if (!left) { const off = print.filter((m, i) => m !== target[i]).length; say(`${off} ${off === 1 ? 'square differs' : 'squares differ'} from the proof.`); }
  else say(`${left} ${left === 1 ? 'plate' : 'plates'} to place.`);
  if (isDaily) for (const k of Object.keys(save.work)) if (k.includes('-') && k !== id) delete save.work[k];
  save.work[id] = pos;
  store();
}

function open(next) {
  id = next;
  const isDaily = typeof id === 'string';
  puzzle = isDaily ? daily(id) : level(id);
  const { n, plates, target } = puzzle;
  if (!isDaily) save.at = id;
  // A finished level starts again with clean paper.
  const saved = save.done[id] ? null : save.work[id];
  pos = saved?.length === plates.length ? saved : plates.map(() => null);
  order = plates.map((_, i) => i);
  past = []; held = null; won = false;
  $('name').textContent = isDaily ? 'Daily print' : `Print ${id + 1}`;
  $('note').textContent = isDaily ? new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : LEVELS[id].note || CHAPTERS[LEVELS[id].chapter].name;
  drawProof();
  $('tray').innerHTML = plates.map((_, i) => `<button type="button" data-i="${i}"></button>`).join('');
  refresh();
}
function drawProof() {
  setGrid($('target'), puzzle.n, gridSvg(puzzle.n, puzzle.target));
  $('target').setAttribute('aria-label', 'Proof to match. ' + describe(puzzle.n, puzzle.target));
}

/* ---- Moves ---- */
const remember = () => past.push(JSON.stringify(pos));
const pickUp = (i, at) => { held = { i, from: pos[i], at }; };
function drop() {
  const { i, from, at } = held;
  held = null;
  if (String(from) !== String(at)) {
    remember();
    pos[i] = at;
    order = order.filter(k => k !== i).concat(i);
    thud(at ? 150 : 90);
  }
  refresh();
}
function cancel() { held = null; refresh(); }
const clamp = (v, max) => Math.max(0, Math.min(max, v));
const fit = (p, r, c) => [clamp(r, puzzle.n - p.h), clamp(c, puzzle.n - p.w)];

/* ---- Pointer ---- */
let drag = null;
const cellSize = () => { const b = $('paper').getBoundingClientRect(); return { b, s: b.width / (puzzle.n * 10 + 1) * 10 }; };
const cellAt = e => { const { b, s } = cellSize(); return [Math.floor((e.clientY - b.top) / s), Math.floor((e.clientX - b.left) / s)]; };

function dragMove(e) {
  if (!drag || e.pointerId !== drag.pointer) return;
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.on = true;
    if (held && held.i !== drag.i) held = null;
    pickUp(drag.i, pos[drag.i]);
    const g = document.createElement('div');
    g.id = 'ghost';
    g.innerHTML = plateSvg(puzzle.plates[drag.i], cellSize().s);
    document.body.append(g);
    drawTray();
  }
  const p = puzzle.plates[drag.i], { b, s } = cellSize();
  // A finger hides the plate, so lift it clear when it comes from the tray.
  const x = e.clientX - drag.gx * s, y = e.clientY - drag.gy * s - drag.lift;
  const c = (x - b.left) / s, r = (y - b.top) / s;
  const near = r > -.8 && c > -.8 && r < puzzle.n - p.h + .8 && c < puzzle.n - p.w + .8;
  const at = near ? fit(p, Math.round(r), Math.round(c)) : null;
  $('ghost').style.transform = `translate(${x}px,${y}px)`;
  $('ghost').style.visibility = near ? 'hidden' : 'visible';
  if (String(at) !== String(held.at)) { held.at = at; drawPaper(); }
}
function dragEnd(e) {
  if (!drag || e.pointerId !== drag.pointer) return;
  const d = drag;
  drag = null;
  $('ghost')?.remove();
  if (d.on) {
    quiet = performance.now();
    if (e.type === 'pointercancel') cancel(); else drop();
  }
}
let quiet = -1e9; // time of the last drag, so its trailing click is ignored
addEventListener('pointermove', dragMove);
addEventListener('pointerup', dragEnd);
addEventListener('pointercancel', dragEnd);

$('tray').addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (!b || won || drag || e.button) return;
  const i = +b.dataset.i, p = puzzle.plates[i], box = b.firstChild.getBoundingClientRect();
  drag = { i, pointer: e.pointerId, x: e.clientX, y: e.clientY, lift: e.pointerType === 'touch' ? 56 : 0,
    gx: clamp((e.clientX - box.left) / box.width, 1) * p.w, gy: clamp((e.clientY - box.top) / box.height, 1) * p.h };
});
$('paper').addEventListener('pointerdown', e => {
  if (won || drag || e.button) return;
  const [r, c] = cellAt(e);
  if (held) { // a plate chosen by tapping goes where the paper is tapped
    const p = puzzle.plates[held.i];
    held.at = fit(p, r - Math.floor((p.h - 1) / 2), c - Math.floor((p.w - 1) / 2));
    return drop();
  }
  const covers = i => pos[i] && puzzle.plates[i].cells.some(([a, b]) => pos[i][0] + a === r && pos[i][1] + b === c);
  // Friskets lie on top, then the plate placed last.
  const stack = order.filter(covers).reverse().sort((a, b) => (puzzle.plates[b].ink === 'X') - (puzzle.plates[a].ink === 'X'));
  if (!stack.length) return;
  const i = stack[0], { b, s } = cellSize();
  drag = { i, pointer: e.pointerId, x: e.clientX, y: e.clientY, lift: 0,
    gx: (e.clientX - b.left) / s - pos[i][1], gy: (e.clientY - b.top) / s - pos[i][0] };
});

/* ---- Tap and keyboard: choose a plate, move it, confirm ---- */
$('tray').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || won || performance.now() - quiet < 60) return;
  const i = +b.dataset.i, p = puzzle.plates[i];
  if (held?.i === i) { // Enter confirms; tapping the same plate again takes it back
    if (e.detail) held.at = null;
    return drop();
  }
  held = null;
  pickUp(i, pos[i] ?? fit(p, Math.floor((puzzle.n - p.h) / 2), Math.floor((puzzle.n - p.w) / 2)));
  drawPaper(); drawTray();
  say(e.detail ? 'Tap the paper to place it, or tap the plate again to take it back.' : 'Arrows move, Enter places, Delete takes it back.');
});
addEventListener('keydown', e => {
  if ($('prints').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); return undo(); }
  if (!held || drag) return;
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (step) {
    held.at = fit(puzzle.plates[held.i], held.at[0] + step[0], held.at[1] + step[1]);
    drawPaper();
    say(`Row ${held.at[0] + 1}, column ${held.at[1] + 1}.`);
  } else if (e.key === 'Escape') cancel();
  else if (e.key === 'Delete' || e.key === 'Backspace') { held.at = null; drop(); }
  else return;
  e.preventDefault();
});

/* ---- Buttons ---- */
function undo() {
  if (drag) return;
  held = null;
  if (past.length) pos = JSON.parse(past.pop());
  refresh();
}
$('undo').onclick = undo;
$('clear').onclick = () => { held = null; remember(); pos = pos.map(() => null); refresh(); };
$('hint').onclick = () => {
  held = null;
  const i = pos.findIndex((p, k) => String(p) !== String(puzzle.solution[k]));
  if (i < 0) return;
  pickUp(i, [...puzzle.solution[i]]);
  drop();
  if (!won) say(`The ${PLATE[puzzle.plates[i].ink].toLowerCase()}${puzzle.plates[i].ink === 'X' ? '' : ' plate'} is now in the right place.`);
};
$('next').onclick = () => {
  if (typeof id === 'string') open(save.at);
  else if (id < LEVELS.length - 1) open(id + 1);
  else showPrints();
};
$('daily').onclick = () => open(today());
const toggles = () => { $('marks').setAttribute('aria-pressed', save.marks); $('sound').setAttribute('aria-pressed', save.sound); };
$('marks').onclick = () => { save.marks = !save.marks; toggles(); drawProof(); drawMixes(); drawPaper(); drawTray(); store(); };
$('sound').onclick = () => { save.sound = !save.sound; toggles(); store(); thud(150); };

function showPrints() {
  let k = 0;
  $('list').innerHTML = CHAPTERS.map(ch => `<h3>${ch.name}</h3><div>${ch.levels.map(() => {
    const i = k++, done = save.done[i], p = done && level(i);
    return `<button type="button" data-go="${i}" ${i === id ? 'aria-current="true"' : ''} class="${done ? 'done' : ''}" aria-label="Print ${i + 1}${done ? ', finished' : ''}">${
      done ? `<svg viewBox="0 0 ${p.n * 10} ${p.n * 10}">${p.target.map((m, j) => cellSvg(m, j % p.n * 10, Math.floor(j / p.n) * 10)).join('')}</svg>` : i + 1}</button>`;
  }).join('')}</div>`).join('');
  $('prints').showModal();
}
$('rack').onclick = showPrints;
$('close').onclick = () => $('prints').close();
$('prints').onclick = e => {
  const b = e.target.closest('[data-go]');
  if (b) { $('prints').close(); open(+b.dataset.go); } else if (e.target === $('prints')) $('prints').close();
};

/* ---- Ink mixing chart: three overlapping discs ---- */
function drawMixes() {
  const disc = { 4: [52, 46], 2: [98, 46], 1: [75, 86] };
  const circle = (k, fill, clip = '') => `<circle cx="${disc[k][0]}" cy="${disc[k][1]}" r="42" fill="${fill}" ${clip}/>`;
  const clips = [4, 2].map(k => `<clipPath id="in${k}">${circle(k, '#000')}</clipPath>`).join('');
  const mark = (mask, x, y) => save.marks ? [1, 2, 4].filter(k => mask & k).map(k => `<path transform="translate(${x - 8} ${y - 8}) scale(1.6)" d="${MARK[k]}" fill="none" stroke="${mask === 1 ? '#221a33' : '#fff'}" stroke-linecap="round"/>`).join('') : '';
  $('mixes').innerHTML = clips + circle(4, FILL[4]) + circle(2, FILL[2]) + circle(1, FILL[1])
    + circle(2, FILL[6], 'clip-path="url(#in4)"') + circle(1, FILL[5], 'clip-path="url(#in4)"') + circle(1, FILL[3], 'clip-path="url(#in2)"')
    + `<g clip-path="url(#in4)">${circle(1, FILL[7], 'clip-path="url(#in2)"')}</g>`
    + mark(4, 32, 34) + mark(2, 118, 34) + mark(1, 75, 110) + mark(6, 75, 28) + mark(5, 47, 73) + mark(3, 103, 73) + mark(7, 75, 58);
}

/* ---- Sound ---- */
let audio;
function tone(freq, when, length, type, level) {
  if (!save.sound) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (type === 'triangle') o.frequency.exponentialRampToValueAtTime(freq / 2, t + length);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + length);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + length);
  } catch {}
}
const thud = f => tone(f, 0, .12, 'triangle', .3);
const chime = () => [392, 494, 587, 784].forEach((f, i) => tone(f, .1 + i * .09, .4, 'sine', .14));

addEventListener('resize', drawTray);
toggles();
drawMixes();
open(LEVELS[save.at] ? save.at : 0);
}
