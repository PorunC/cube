export * from './facelets.js';

// Keep initialized tables after success. Each active request owns its worker so
// cancellation can stop a synchronous search without interrupting another job.
const idleWorkers = new Map();

export async function solveWithMode(facelets, mode, { signal, onProgress } = {}) {
  signal?.throwIfAborted();
  if (typeof Worker === 'undefined') {
    const { runSolver } = await import('./solver-modes.js');
    return runSolver(facelets, mode, onProgress);
  }
  const worker = idleWorkers.get(mode) ?? new Worker(new URL('./solve.worker.js', import.meta.url), { type: 'module' });
  idleWorkers.delete(mode);
  return new Promise((resolve, reject) => {
    function release(reuse) {
      signal?.removeEventListener('abort', abort);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (reuse && !idleWorkers.has(mode)) idleWorkers.set(mode, worker);
      else worker.terminate();
    }
    function abort() {
      release(false);
      reject(new DOMException('已取消求解', 'AbortError'));
    }
    function failed() {
      release(false);
      reject(new Error('求解器加载失败，请重新尝试'));
    }
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.progress) {
        onProgress?.(data.progress);
        return;
      }
      release(!data.error);
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = worker.onmessageerror = failed;
    worker.postMessage({ facelets, mode });
  });
}

// Preserve the original token-only entry point for existing callers.
export async function solve(facelets) {
  return (await solveWithMode(facelets, 'quick')).tokens;
}
