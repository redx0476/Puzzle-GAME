// Overprint rules: ink maths, solver and level generator. No DOM in here.
// Loaded as a plain script so index.html also works when opened from disk.
(() => {
  // A cell is a bitmask of the inks on it. A frisket (X) keeps all ink off.
  const INK = { Y: 1, P: 2, B: 4, X: 8 };

  const SHAPES = {
    2: [['##'], ['#', '#']],
    3: [['###'], ['#', '#', '#'], ['##', '#.'], ['##', '.#'], ['#.', '##'], ['.#', '##']],
    4: [['##', '##'], ['###', '.#.'], ['.#.', '###'], ['#.', '##', '#.'], ['.#', '##', '.#'],
      ['##.', '.##'], ['.##', '##.'], ['#.', '##', '.#'], ['.#', '##', '#.'],
      ['#.', '#.', '##'], ['##', '.#', '.#'], ['###', '#..'], ['..#', '###']],
    5: [['.#.', '###', '.#.'], ['##', '##', '#.'], ['.##', '###'], ['#.#', '###'], ['###', '#.#'],
      ['##', '#.', '##'], ['###', '#..', '#..'], ['..#', '..#', '###'], ['###', '.#.', '.#.'],
      ['.#.', '.#.', '###'], ['#..', '##.', '.##'], ['##.', '.##', '..#']],
  };

  // n: grid size. plates: ink + cell count for each plate.
  const CHAPTERS = [
    { name: 'Two inks', note: 'Drag the plates onto the paper until your print matches the proof. Where two inks overlap, they mix.',
      levels: [[4, 'B3 Y3'], [4, 'P4 Y3'], [4, 'B4 P4'], [4, 'B4 Y5'], [4, 'P5 B4'], [4, 'B4 Y4 P3']] },
    { name: 'Double plates', note: 'Two plates can share an ink. Overlapping the same ink adds nothing, so look for hidden squares.',
      levels: [[4, 'B4 B3 Y4'], [5, 'P4 P4 Y5'], [5, 'B4 B4 P5'], [5, 'Y4 Y5 B4'], [5, 'B4 B4 Y4 Y4'], [5, 'P5 P4 B4 B4'], [5, 'P4 P4 P3 Y5'], [5, 'B5 B4 B4 Y5']] },
    { name: 'Full colour', note: 'All three inks at once. Work out one ink at a time: orange, purple and black all contain pink.',
      levels: [[5, 'B4 P4 Y4 Y4'], [5, 'B4 B4 P4 Y5'], [5, 'B4 B3 P4 P4 Y5'], [5, 'B5 P4 P4 Y4 Y4'], [5, 'B4 B4 P5 P4 Y4 Y4'], [6, 'B5 B4 P5 P4 Y5 Y4'], [6, 'B5 B4 B4 P5 P5 Y5 Y4'], [6, 'B5 B5 P5 P4 P4 Y5 Y5']] },
    { name: 'Friskets', note: 'The striped sheet is a frisket. It blocks every ink, so squares under it stay bare paper.',
      levels: [[4, 'X3 B4 Y4'], [5, 'X3 B5 P5'], [5, 'X4 B5 Y4 Y4'], [5, 'X4 B4 P5 Y5'], [5, 'X4 B5 B4 P5 Y4'], [6, 'X4 X3 B5 P5 Y5'], [6, 'X5 B5 B4 P5 P4 Y5'], [6, 'X4 X4 B5 B5 P5 Y5 Y4']] },
  ];
  const LEVELS = CHAPTERS.flatMap((ch, c) => ch.levels.map(([n, plates], i) => ({ n, plates, chapter: c, note: i ? '' : ch.note })));
  const DAILY = [[5, 'B4 B4 P5 Y4 Y4'], [5, 'X4 B5 P5 Y4 Y4'], [6, 'B5 B4 P5 P4 Y5 Y4'], [6, 'X4 B5 B4 P5 Y5']];

  const random = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  const plateFrom = (ink, rows) => ({
    ink, h: rows.length, w: rows[0].length,
    cells: rows.flatMap((row, r) => [...row].flatMap((ch, c) => ch === '#' ? [[r, c]] : [])),
  });

  // pos[i] is [row, col] of plate i's top-left corner, or null when it is off the paper.
  function blend(n, plates, pos) {
    const out = Array(n * n).fill(0);
    plates.forEach((p, i) => pos[i] && p.cells.forEach(([r, c]) => { out[(pos[i][0] + r) * n + pos[i][1] + c] |= INK[p.ink]; }));
    return out.map(m => m & INK.X ? 0 : m);
  }

  const same = (a, b) => a.every((v, i) => v === b[i]);

  // Every arrangement using all plates that gives `target`, stopping at `limit`.
  function solve(n, plates, target, limit = 2) {
    const found = [], pos = Array(plates.length).fill(null);
    // Friskets first: they decide where the inks may be hidden.
    const order = plates.map((_, i) => i).sort((a, b) => (plates[b].ink === 'X') - (plates[a].ink === 'X'));
    const blocked = Array(n * n).fill(0);
    const step = k => {
      if (k === order.length) {
        if (same(blend(n, plates, pos), target)) found.push(pos.map(p => [...p]));
        return;
      }
      const i = order[k], p = plates[i], x = p.ink === 'X';
      for (let r = 0; r <= n - p.h; r++) for (let c = 0; c <= n - p.w; c++) {
        const at = p.cells.map(([a, b]) => (r + a) * n + c + b);
        if (!at.every(j => x ? !target[j] : blocked[j] || target[j] & INK[p.ink])) continue;
        pos[i] = [r, c];
        if (x) at.forEach(j => blocked[j]++);
        step(k + 1);
        if (x) at.forEach(j => blocked[j]--);
        pos[i] = null;
        if (found.length >= limit) return;
      }
    };
    step(0);
    return found;
  }

  // Random arrangements, kept only if they have exactly one solution, every
  // plate shows, and inks really overlap. The most tangled of a few wins.
  function generate([n, spec], seed) {
    const rnd = random(seed), pick = a => a[Math.floor(rnd() * a.length)];
    const kinds = spec.split(' ');
    let best = null, kept = 0;
    for (let tries = 0; tries < 20000 && kept < 5; tries++) {
      const plates = kinds.map(k => plateFrom(k[0], pick(SHAPES[k[1]])));
      if (new Set(plates.map(p => p.ink + JSON.stringify(p.cells))).size < plates.length) continue;
      const solution = plates.map(p => [Math.floor(rnd() * (n - p.h + 1)), Math.floor(rnd() * (n - p.w + 1))]);
      const target = blend(n, plates, solution);
      const without = i => blend(n, plates, solution.map((p, j) => i === j ? null : p));
      if (plates.some((_, i) => same(without(i), target))) continue;
      const covered = target.filter(Boolean).length;
      const mixed = target.filter(m => m & m - 1).length;
      if (!mixed || mixed === covered) continue;
      const tangle = plates.reduce((s, p) => s + p.cells.length, 0) - covered;
      if (solve(n, plates, target).length !== 1) continue;
      kept++;
      if (!best || tangle > best.tangle) best = { n, plates, solution, target, tangle };
    }
    if (!best) throw new Error(`No level for ${n} ${spec} seed ${seed}`);
    return best;
  }

  const cache = {};
  const level = i => cache[i] ??= generate([LEVELS[i].n, LEVELS[i].plates], 1000 + i * 77);
  // date: 'YYYY-MM-DD' in the player's own time zone.
  const daily = date => {
    const seed = Number(date.replaceAll('-', ''));
    return cache[date] ??= generate(DAILY[seed % DAILY.length], seed);
  };

  globalThis.Overprint = { INK, CHAPTERS, LEVELS, blend, same, solve, generate, level, daily };
})();
