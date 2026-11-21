import { FACES, SOLVED, applyAlgorithm } from './facelets.js';
import { checkedState, solveFacelets } from './solver-core.js';

export async function runSolver(facelets, mode, onProgress) {
  if (mode === 'quick') return { tokens: solveFacelets(facelets), stages: [] };
  if (mode !== 'cfop' && mode !== 'optimal') throw new Error('请选择求解模式');
  checkedState(facelets);
  const centers = [...FACES].map((_, i) => facelets[9 * i + 4]);
  const names = Object.fromEntries(centers.map((color, i) => [color, FACES[i]]));
  const normalized = [...facelets].map(color => names[color]).join('');
  let result;
  if (mode === 'cfop') {
    const { solveCFOP } = await import('./cfop.js');
    result = solveCFOP(normalized);
  } else if (normalized === SOLVED) {
    result = { tokens: [], stages: [] };
  } else {
    const { optimalSolve } = await import('./optimal.js');
    result = { tokens: await optimalSolve(normalized, onProgress), stages: [] };
  }
  if (applyAlgorithm(normalized, result.tokens) !== SOLVED) throw new Error('解法未通过还原校验，请重新求解');
  return result;
}
