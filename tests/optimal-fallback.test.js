import assert from 'node:assert/strict';
import test from 'node:test';
import Cube from 'cubejs';
import { fallbackOptimalSolve } from '../src/optimal-fallback.js';
import { FACES, SOLVED, applyAlgorithm, invertAlgorithm } from '../src/facelets.js';

const moves = [...FACES].flatMap(face => [face, face + '2', face + "'"]);

function check(state, scramble, distance) {
  // Deliberately provide a loose bound so the answer must come from search.
  const bound = [...invertAlgorithm(scramble), 'U', "U'"];
  const result = fallbackOptimalSolve(state, undefined, bound);
  assert.equal(result.length, distance, scramble.join(' '));
  assert.equal(Cube.fromString(state).move(result.join(' ')).asString(), SOLVED);
}

test('fallback reverse table agrees with independent four-layer breadth-first search', () => {
  const visited = new Set([SOLVED]);
  let layer = [{ state: SOLVED, path: [] }];
  const counts = [1, 18, 243, 3240, 43239];
  for (let depth = 1; depth < counts.length; depth++) {
    const next = [];
    for (const { state, path } of layer) {
      const cube = Cube.fromString(state);
      for (const move of moves) {
        const child = cube.clone().move(move).asString();
        if (visited.has(child)) continue;
        visited.add(child);
        const word = [...path, move];
        check(child, word, depth);
        next.push({ state: child, path: word });
      }
    }
    assert.equal(next.length, counts[depth]);
    layer = next;
  }
});

test('fallback proves the length of published Superflip path prefixes under axis changes', () => {
  // https://www.cube20.org/ gives this 20-move geodesic to Superflip.
  // A shorter path for any prefix would shorten the entire solution.
  const path = "R L U2 F U' D F2 R2 B2 L U2 F' B' U R2 D F2 U R2 U".split(' ');
  for (const relabel of ['URFDLB', 'BRUFLD', 'LUFRDB']) {
    const moves = path.map(token => relabel[FACES.indexOf(token[0])] + token.slice(1));
    for (const length of [5, 8, 11, 12]) {
      const prefix = moves.slice(0, length);
      check(applyAlgorithm(SOLVED, prefix), prefix, length);
    }
  }
});

test('fallback can compute its own bound and rejects an invalid candidate', () => {
  const state = applyAlgorithm(SOLVED, "F R2 B'");
  assert.throws(() => fallbackOptimalSolve(state, undefined, ['F']), /候选解/);
  const result = fallbackOptimalSolve(state);
  assert.equal(result.length, 3);
  assert.equal(applyAlgorithm(state, result), SOLVED);
  assert.deepEqual(fallbackOptimalSolve(SOLVED), []);
});
