import assert from 'node:assert/strict';
import test from 'node:test';
import { solveWithMode } from '../src/cube.js';
import { SOLVED, applyAlgorithm } from '../src/facelets.js';

for (const mode of ['optimal', 'cfop']) {
  test(mode + ' solves relative to the held orientation', async () => {
    const held = applyAlgorithm(SOLVED, 'x y');
    const input = applyAlgorithm(held, "R U");
    const { tokens } = await solveWithMode(input, mode);
    assert.equal(applyAlgorithm(input, tokens), held);
    if (mode === 'optimal') assert.equal(tokens.length, 2);
  });
  test(mode + ' accepts a solved cube and rejects incomplete input', async () => {
    assert.deepEqual((await solveWithMode(SOLVED, mode)).tokens, []);
    await assert.rejects(solveWithMode('?' + SOLVED.slice(1), mode), /54/);
  });
}
