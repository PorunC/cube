import Cube from 'cubejs';
import { FACES, SOLVED, applyAlgorithm, applyMove, invertMove } from './facelets.js';
import { solveFacelets } from './solver-core.js';

const tokens = [...FACES].flatMap(face => [face, face + '2', face + "'"]);
const rotations = ['', 'x', 'z'];
const frames = rotations.map(rotation => {
  const solved = rotation ? applyMove(SOLVED, rotation) : SOLVED;
  const names = Object.fromEntries([...FACES].map((face, i) => [solved[9 * i + 4], face]));
  const moves = tokens.map((token, i) => 3 * FACES.indexOf(names[token[0]]) + i % 3);
  return { names, moves, rotation };
});
const allMoves = tokens.map((_, i) => i);
const nextMoves = [...FACES].map((_, prev) => allMoves.filter(move => {
  const face = Math.floor(move / 3);
  // Opposite faces commute, so one fixed order covers both possibilities.
  return face !== prev && face !== prev - 3;
}));

// In each frame store edge orientation, corner orientation and the ordered
// positions of its four equatorial edges. These three disjoint sets cover all
// twelve edges. The remaining entries distinguish all corner permutations.
function coordinates(state) {
  const node = new Uint16Array(11);
  for (let i = 0; i < 3; i++) {
    const frame = frames[i];
    const rotated = frame.rotation ? applyMove(state, frame.rotation) : state;
    const cube = Cube.fromString([...rotated].map(color => frame.names[color]).join(''));
    node[i * 3] = cube.flip();
    node[i * 3 + 1] = cube.twist();
    node[i * 3 + 2] = cube.FRtoBR();
    if (!i) {
      node[9] = cube.URFtoDLF();
      node[10] = cube.cornerParity();
    }
  }
  return node;
}

let tables;

// A breadth-first distance in a projection of the full move graph is a lower
// bound in HTM, including for states with zero orientation in all three frames.
function permutationDistances(transitions, withParity) {
  const count = transitions.length / 18 * (withParity ? 2 : 1);
  const distances = new Uint8Array(count).fill(255);
  const queue = new Uint16Array(count);
  distances[0] = 0;
  let end = 1;
  for (let front = 0; front < end; front++) {
    const state = queue[front];
    const row = (withParity ? state >> 1 : state) * 18;
    for (const move of allMoves) {
      const perm = transitions[row + move];
      const next = withParity ? 2 * perm + ((state & 1) ^ Number(move % 3 !== 1)) : perm;
      if (distances[next] !== 255) continue;
      distances[next] = distances[state] + 1;
      queue[end++] = next;
    }
  }
  return distances;
}

function initialize() {
  if (tables) return tables;
  Cube.computeMoveTables('flip', 'twist', 'FRtoBR', 'URFtoDLF');
  Cube.computePruningTables('sliceTwist', 'sliceFlip');
  const flatten = rows => Uint16Array.from(rows.flat());
  tables = {
    flip: flatten(Cube.moveTables.flip),
    twist: flatten(Cube.moveTables.twist),
    edges: flatten(Cube.moveTables.FRtoBR),
    corners: flatten(Cube.moveTables.URFtoDLF),
    flipDist: Int32Array.from(Cube.pruningTables.sliceFlip),
    twistDist: Int32Array.from(Cube.pruningTables.sliceTwist),
  };
  tables.edgePermDist = permutationDistances(tables.edges, false);
  tables.cornerPermDist = permutationDistances(tables.corners, true);
  return tables;
}

function distance(table, index) {
  return (table[index >> 3] >>> ((index & 7) * 4)) & 15;
}

function advance(src, target, move, limit) {
  const corners = tables.corners[src[9] * 18 + move];
  const parity = src[10] ^ Number(move % 3 !== 1);
  if (tables.cornerPermDist[2 * corners + parity] > limit) return false;
  for (let i = 0; i < 3; i++) {
    const m = frames[i].moves[move], k = i * 3;
    const e = tables.edges[src[k + 2] * 18 + m];
    if (tables.edgePermDist[e] > limit) return false;
    const f = tables.flip[src[k] * 18 + m];
    const t = tables.twist[src[k + 1] * 18 + m];
    const slice = (e / 24) | 0;
    if (distance(tables.flipDist, f * 495 + slice) > limit || distance(tables.twistDist, t * 495 + slice) > limit) return false;
    target[k] = f;
    target[k + 1] = t;
    target[k + 2] = e;
  }
  target[9] = corners;
  target[10] = parity;
  return true;
}

// Both integer keys fit exactly in a JavaScript Number. No hashes are used,
// so a collision cannot suppress a shortest path.
const edgeKey = s => (s[2] * 11880 + s[5]) * 11880 + s[8];
const cubieKey = s => ((s[0] * 2187 + s[1]) * 20160 + s[9]) * 2 + s[10];
const tailDepth = 4;
let tails;

function buildTails() {
  if (tails) return;
  tails = new Map();
  const nodes = Array.from({ length: tailDepth + 1 }, () => new Uint16Array(11));
  nodes[0] = coordinates(SOLVED);
  function visit(depth, previous, code) {
    const state = nodes[depth], edges = edgeKey(state), cubies = cubieKey(state);
    let bucket = tails.get(edges);
    if (!bucket) tails.set(edges, bucket = new Map());
    const seen = bucket.get(cubies);
    // Keep the shortest suffix, even when depth-first generation first reaches
    // the same cube by a longer word.
    if (seen === undefined || code < seen) bucket.set(cubies, code);
    if (depth === tailDepth) return;
    for (const m of previous < 0 ? allMoves : nextMoves[previous]) {
      advance(state, nodes[depth + 1], m, 20);
      visit(depth + 1, Math.floor(m / 3), code * 19 + m + 1);
    }
  }
  visit(0, -1, 0);
}

export function fallbackOptimalSolve(facelets, onProgress, knownSolution) {
  if (facelets === SOLVED) return [];
  const upperBound = knownSolution ?? solveFacelets(facelets);
  if (!upperBound.every(move => tokens.includes(move)) || applyAlgorithm(facelets, upperBound) !== SOLVED) {
    throw new Error('最短搜索的候选解未能还原输入状态');
  }
  initialize();
  buildTails();
  const nodes = Array.from({ length: upperBound.length + 1 }, () => new Uint16Array(11));
  nodes[0] = coordinates(facelets);
  const path = [];
  function search(depth, remaining, previous) {
    const state = nodes[depth];
    if (remaining <= tailDepth) {
      let suffix = tails.get(edgeKey(state))?.get(cubieKey(state));
      if (suffix === undefined) return;
      const solution = path.map(m => tokens[m]);
      while (suffix) {
        solution.push(invertMove(tokens[suffix % 19 - 1]));
        suffix = Math.floor(suffix / 19);
      }
      if (solution.length <= depth + remaining && applyAlgorithm(facelets, solution) === SOLVED) return solution;
      return;
    }
    for (const move of previous < 0 ? allMoves : nextMoves[previous]) {
      if (!advance(state, nodes[depth + 1], move, remaining - 1)) continue;
      path.push(move);
      const found = search(depth + 1, remaining - 1, Math.floor(move / 3));
      path.pop();
      if (found) return found;
    }
  }
  for (let limit = 0; limit < upperBound.length; limit++) {
    onProgress?.({ message: '单线程搜索 · 检查 ' + limit + ' 步路径', depth: limit });
    const result = search(0, limit, -1);
    if (result) return result;
  }
  // Every shorter depth has now been exhausted, proving this bound tight.
  return upperBound;
}
