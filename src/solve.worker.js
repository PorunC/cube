import { runSolver } from './solver-modes.js';

self.onmessage = async ({ data: { facelets, mode } }) => {
  try {
    const result = await runSolver(facelets, mode, progress => self.postMessage({ progress }));
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message || '求解失败，请重新检查魔方状态' });
  }
};
