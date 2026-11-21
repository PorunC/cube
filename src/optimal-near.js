import { FACES, SOLVED, applyMove, invertAlgorithm } from './facelets.js';

const moves = [...FACES].flatMap(face => [face, face + "'", face + '2']);
let reverse;

function expand(frontier, seen, check) {
  const next = [];
  for (const [state, path] of frontier) {
    for (const token of moves) {
      const moved = applyMove(state, token);
      if (seen.has(moved)) continue;
      const prefix = [...path, token];
      seen.add(moved);
      const hit = check(moved, prefix);
      if (hit) return { hit };
      next.push([moved, prefix]);
    }
  }
  return { next };
}

// Two BFS balls of radius three meet for every state at most six HTM turns
// from solved. The first intersecting layer certifies the shortest length.
export function nearOptimal(state) {
  if (!reverse) {
    reverse = new Map([[SOLVED, []]]);
    const seen = new Set([SOLVED]);
    let frontier = [[SOLVED, []]];
    for (let depth = 1; depth <= 3; depth++) {
      frontier = expand(frontier, seen, (moved, prefix) => {
        reverse.set(moved, invertAlgorithm(prefix));
      }).next;
    }
  }
  if (reverse.has(state)) return reverse.get(state);
  const seen = new Set([state]);
  let frontier = [[state, []]];
  for (let depth = 1; depth <= 3; depth++) {
    const layer = expand(frontier, seen, (moved, prefix) => {
      const suffix = reverse.get(moved);
      if (suffix) return [...prefix, ...suffix];
    });
    if (layer.hit) return layer.hit;
    frontier = layer.next;
  }
}
