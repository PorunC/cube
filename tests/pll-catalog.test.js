import assert from 'node:assert/strict';
import test from 'node:test';
import Cube from 'cubejs/lib/cube.js';
import { algorithms } from '../src/algorithms.js';
import { SOLVED, applyAlgorithm, invertAlgorithm } from '../src/facelets.js';

// Top edge and corner permutations from csTimer's pll_map, lowest nibble = slot 0.
// https://github.com/cs0x7f/cstimer/blob/c708af0a4175bf6384bfb6a6eb214869a91d62/src/js/scramble/scramble_333_edit.js#L705-L727
const reference = {
  H:  ['1032', '3210'],
  Ua: ['3102', '3210'],
  Ub: ['3021', '3210'],
  Z:  ['2301', '3210'],
  Aa: ['3210', '3021'],
  Ab: ['3210', '3102'],
  E:  ['3210', '2301'],
  F:  ['3012', '3201'],
  Ga: ['2130', '3021'],
  Gb: ['1320', '3102'],
  Gc: ['3021', '3102'],
  Gd: ['3102', '3021'],
  Ja: ['3201', '3201'],
  Jb: ['3120', '3201'],
  Na: ['1230', '3012'],
  Nb: ['3012', '3012'],
  Ra: ['0213', '3201'],
  Rb: ['2310', '3201'],
  T:  ['1230', '3201'],
  V:  ['3120', '3012'],
  Y:  ['3201', '3012'],
};

test('each named PLL solves its independently aligned reference case', () => {
  const cases = algorithms.filter(item => item.stage === 'PLL');
  assert.deepEqual(cases.map(item => item.nickname).sort(),
    Object.keys(reference).map(name => name + ' Perm').sort());

  for (const item of cases) {
    const [edges, corners] = reference[item.nickname.split(' ')[0]];
    const start = new Cube();
    start.ep.splice(0, 4, ...[...edges].reverse().map(Number));
    start.cp.splice(0, 4, ...[...corners].reverse().map(Number));

    const matches = ['', 'y', 'y2', "y'"].some(grip => {
      const moves = [grip, item.alg, ...invertAlgorithm(grip)].join(' ');
      return applyAlgorithm(start.asString(), moves) === SOLVED;
    });
    assert.ok(matches, item.nickname + ' must solve all 54 stickers in one of the four grips');
  }
});
