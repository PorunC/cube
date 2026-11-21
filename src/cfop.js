import Cube from 'cubejs/lib/cube.js';
import { algorithms } from './algorithms.js';
import { FACES, SOLVED, applyAlgorithm, applyMove, invertAlgorithm, parseAlgorithm } from './facelets.js';

const AUFS = [[], ['U'], ["U'"], ['U2']];
const outerTurns = [...FACES].flatMap(face => [face, face + "'", face + '2']);

// A white edge coordinate is its cubie position (0..11) and flip (0..1).
// The four coordinates identify a cross independently of every other piece.
const radix = 24;
const pack = (a, b, c, d) => ((a * radix + b) * radix + c) * radix + d;
let crossTable;

function buildCrossTable() {
  const transitions = outerTurns.map(token => {
    const move = Cube.fromString(applyMove(SOLVED, token));
    const destination = new Uint8Array(radix);
    move.ep.forEach((source, pos) => {
      destination[source * 2] = pos * 2 + move.eo[pos];
      destination[source * 2 + 1] = pos * 2 + (1 ^ move.eo[pos]);
    });
    return destination;
  });
  const finish = pack(8, 10, 12, 14);
  const parentMove = new Uint8Array(radix ** 4).fill(255);
  const queue = new Int32Array(12 * 11 * 10 * 9 * 16);
  queue[0] = finish;
  parentMove[finish] = 254;
  let count = 1;
  for (let i = 0; i < count; i++) {
    const code = queue[i];
    const d = code % radix;
    const c = Math.floor(code / radix) % radix;
    const b = Math.floor(code / radix ** 2) % radix;
    const a = Math.floor(code / radix ** 3);
    for (let m = 0; m < transitions.length; m++) {
      const dest = transitions[m];
      const child = pack(dest[a], dest[b], dest[c], dest[d]);
      if (parentMove[child] !== 255) continue;
      parentMove[child] = m % 3 === 2 ? m : m % 3 === 0 ? m + 1 : m - 1;
      queue[count++] = child;
    }
  }
  return { finish, parentMove, transitions };
}

function crossSolution(state) {
  const cube = Cube.fromString(state);
  const edges = [4, 5, 6, 7].map(piece => {
    const position = cube.ep.indexOf(piece);
    return position * 2 + cube.eo[position];
  });
  if (edges.every((coordinate, i) => coordinate === 8 + 2 * i)) return [];
  crossTable ??= buildCrossTable();
  const moves = [];
  for (let code = pack(...edges); code !== crossTable.finish; code = pack(...edges)) {
    const m = crossTable.parentMove[code];
    if (m === 255 || m === undefined) throw new Error('无法识别底层十字的四个棱块');
    moves.push(outerTurns[m]);
    for (let i = 0; i < edges.length; i++) edges[i] = crossTable.transitions[m][edges[i]];
  }
  return moves;
}

const slots = [
  { slot: 'FR', name: '右前槽', rotation: [], eject: ['R', 'U', "R'"] },
  { slot: 'FL', name: '左前槽', rotation: ["y'"], eject: ["L'", 'U', 'L'] },
  { slot: 'BL', name: '左后槽', rotation: ['y2'], eject: ['L', 'U', "L'"] },
  { slot: 'BR', name: '右后槽', rotation: ['y'], eject: ["R'", 'U', 'R'] },
];

function pairPosition(state) {
  const cube = Cube.fromString(state);
  const c = cube.cp.indexOf(4);
  const e = cube.ep.indexOf(8);
  return { c, e, key: ((c * 3 + cube.co[c]) * 12 + e) * 2 + cube.eo[e] };
}

function orientationKey(state) {
  // After F2L the positions of the nine U stickers completely describe OLL.
  let mask = '';
  for (let i = 0; i < 54; i++) if (state[i] === 'U') mask += String.fromCharCode(65 + i);
  return mask;
}

// Reinterpret the current centre colours after a y regrip. The returned cube
// always has the target slot at FR and can use the same 41-case lookup.
function relativeColors(state) {
  const colors = {};
  for (let i = 0; i < 6; i++) colors[state[9 * i + 4]] = FACES[i];
  return [...state].map(c => colors[c]).join('');
}

let caseTables;
function buildCaseTables() {
  const tables = { F2L: new Map(), OLL: new Map(), PLL: new Map() };
  for (const { id, stage, alg } of algorithms) {
    if (stage === 'Cross') continue;
    const moves = parseAlgorithm(alg);
    for (const finish of stage === 'PLL' ? AUFS : [[]]) {
      for (const setup of AUFS) {
        const start = applyAlgorithm(SOLVED, invertAlgorithm([...setup, ...moves, ...finish]));
        const key = stage === 'F2L' ? pairPosition(start).key : stage === 'OLL' ? orientationKey(start) : start;
        const prior = tables[stage].get(key);
        if (!prior || setup.length + finish.length < prior.setup.length + prior.finish.length) {
          tables[stage].set(key, { caseId: id, setup, moves, finish });
        }
      }
    }
  }
  return tables;
}

const finishedPair = pairPosition(SOLVED).key;
function foreignSlots(pair) {
  const positions = [];
  if (pair.c > 4) positions.push(pair.c - 4);
  if (pair.e > 8) positions.push(pair.e - 8);
  return positions;
}

function preparePair(state, target, lookup) {
  let local = relativeColors(applyAlgorithm(state, target.rotation));
  let pair = pairPosition(local);
  if (pair.key === finishedPair) return null;
  const setup = [...target.rotation];
  // A trigger ejects the pieces from one foreign slot. An optional U turn
  // keeps a target piece already upstairs from falling back into that slot.
  for (let occupied = foreignSlots(pair); occupied.length; occupied = foreignSlots(pair)) {
    let best;
    for (const slot of new Set(occupied)) {
      for (const auf of AUFS) {
        const moves = [...auf, ...slots[slot].eject];
        const result = applyAlgorithm(local, moves);
        const next = pairPosition(result);
        const remaining = foreignSlots(next).length;
        if (remaining >= occupied.length) continue;
        const match = lookup.get(next.key);
        const cost = moves.length + (match ? match.setup.length + match.moves.length : 0);
        if (!best || remaining < best.remaining || (remaining === best.remaining && cost < best.cost)) {
          best = { result, next, moves, remaining, cost };
        }
      }
    }
    if (!best) throw new Error('未能将目标角棱移出其他槽位');
    local = best.result;
    pair = best.next;
    setup.push(...best.moves);
  }
  if (pair.key === finishedPair) return { setup, moves: [], finish: invertAlgorithm(target.rotation) };
  const match = lookup.get(pair.key);
  if (!match) throw new Error('未能识别 F2L 角棱配对');
  return { ...match, setup: [...setup, ...match.setup], finish: invertAlgorithm(target.rotation) };
}

/** Solve a legal cube in its canonical centre orientation, returning half-open step ranges. */
export function solveCFOP(orientedFacelets) {
  caseTables ??= buildCaseTables();
  let state = orientedFacelets;
  const tokens = [];
  const stages = [];
  function addStage(key, title, solution = {}, extra = {}) {
    const { setup = [], moves = [], finish = [], caseId } = solution;
    const start = tokens.length;
    const sequence = [...setup, ...moves, ...finish];
    state = applyAlgorithm(state, sequence);
    tokens.push(...sequence);
    const stage = { key, title, start, end: tokens.length, setup, ...extra };
    if (caseId) {
      stage.caseId = caseId;
      stage.algorithmStart = start + setup.length;
      stage.algorithmEnd = stage.algorithmStart + moves.length;
    }
    stages.push(stage);
  }

  addStage('Cross', '底层十字', { moves: crossSolution(state) });
  for (const target of slots) {
    const solution = preparePair(state, target, caseTables.F2L);
    addStage('F2L', 'F2L · ' + target.name, solution || {}, { slot: target.slot });
  }
  let oll;
  if (!state.startsWith('U'.repeat(9))) {
    oll = caseTables.OLL.get(orientationKey(state));
    if (!oll) throw new Error('未能识别顶层定向公式');
  }
  addStage('OLL', '顶层定向', oll);
  let auf = AUFS.find(adjust => applyAlgorithm(state, adjust) === SOLVED);
  let pll;
  if (!auf) {
    pll = caseTables.PLL.get(state);
    if (!pll) throw new Error('未能识别顶层排列公式');
    auf = pll.finish;
  }
  addStage('PLL', '顶层排列', pll && { ...pll, finish: [] });
  addStage('AUF', '顶层对齐', { moves: auf });
  if (state !== SOLVED) throw new Error('最终配色未能还原');
  return { tokens, stages };
}
