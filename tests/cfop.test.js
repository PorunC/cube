import assert from 'node:assert/strict';
import test from 'node:test';
import Cube from 'cubejs/lib/cube.js';
import { algorithms } from '../src/algorithms.js';
import { solveCFOP } from '../src/cfop.js';
import { SOLVED, applyAlgorithm, invertAlgorithm } from '../src/facelets.js';

const catalog = new Map(algorithms.map(a => [a.id, a]));
const expectedStages = ['Cross', 'F2L', 'F2L', 'F2L', 'F2L', 'OLL', 'PLL', 'AUF'];

function verify(state) {
  const { tokens, stages } = solveCFOP(state);
  const cube = Cube.fromString(state);
  assert.deepEqual(stages.map(s => s.key), expectedStages);
  let cursor = 0;
  for (const [stageIndex, stage] of stages.entries()) {
    assert.equal(stage.start, cursor);
    assert.ok(stage.end >= stage.start);
    cursor = stage.end;
    const steps = tokens.slice(stage.start, stage.end);
    if (steps.length) cube.move(steps.join(' '));
    assert.deepEqual(cube.center, [0, 1, 2, 3, 4, 5]);
    for (let i = 4; i < 8; i++) {
      assert.equal(cube.ep[i], i);
      assert.equal(cube.eo[i], 0);
    }
    for (let i = 0; i < Math.min(stageIndex, 4); i++) {
      assert.equal(cube.cp[i + 4], i + 4);
      assert.equal(cube.co[i + 4], 0);
      assert.equal(cube.ep[i + 8], i + 8);
      assert.equal(cube.eo[i + 8], 0);
    }
    if (stageIndex >= 5) assert.ok(cube.asString().startsWith('U'.repeat(9)));
    if (stage.caseId) {
      assert.equal(tokens.slice(stage.algorithmStart, stage.algorithmEnd).join(' '), catalog.get(stage.caseId).alg);
      assert.deepEqual(tokens.slice(stage.start, stage.algorithmStart), stage.setup);
    }
  }
  assert.equal(cube.asString(), SOLVED);
  assert.equal(cursor, tokens.length);
  return stages;
}

test('all solved stages and each possible AUF', () => {
  assert.ok(verify(SOLVED).every(s => s.start === s.end));
  for (const token of ['U', "U'", 'U2']) {
    const stages = verify(applyAlgorithm(SOLVED, token));
    assert.ok(stages.slice(0, -1).every(s => s.start === s.end));
    assert.equal(stages.at(-1).end, 1);
  }
});

test('the recognised case matches every catalogue case and top-layer adjustment', () => {
  for (const a of algorithms.filter(a => a.stage !== 'Cross')) {
    for (const setup of ['', 'U', "U'", 'U2']) {
      const state = applyAlgorithm(SOLVED, invertAlgorithm(setup + ' ' + a.alg));
      assert.ok(verify(state).some(s => s.caseId === a.id), a.id);
    }
  }
});

test('every legal location and orientation for the first F2L pair', () => {
  for (let c = 0; c < 8; c++) {
    for (const e of [0, 1, 2, 3, 8, 9, 10, 11]) {
      for (let twist = 0; twist < 3; twist++) {
        for (let flip = 0; flip < 2; flip++) {
          const cube = new Cube();
          [cube.cp[c], cube.cp[4]] = [cube.cp[4], cube.cp[c]];
          [cube.ep[e], cube.ep[8]] = [cube.ep[8], cube.ep[e]];
          // Balance parity and orientation on spare upper-layer pieces.
          const otherCorners = [0, 1, 2, 3].filter(i => i !== c);
          const [a, b] = otherCorners;
          if ((c !== 4) !== (e !== 8)) [cube.cp[a], cube.cp[b]] = [cube.cp[b], cube.cp[a]];
          cube.co[c] = twist;
          cube.co[a] = (3 - twist) % 3;
          cube.eo[e] = flip;
          cube.eo[e === 0 ? 1 : 0] = flip;
          verify(cube.asString());
        }
      }
    }
  }
});

test('random full-cube scrambles preserve every completed stage', () => {
  const faces = 'URFDLB';
  const suffixes = ['', "'", '2'];
  let seed = 236521;
  function sample(size) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * size);
  }
  for (let i = 0; i < 256; i++) {
    const moves = Array.from({ length: 36 }, () => faces[sample(6)] + suffixes[sample(3)]);
    verify(new Cube().move(moves.join(' ')).asString());
  }
});
