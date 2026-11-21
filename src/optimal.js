import { SOLVED, applyAlgorithm, invertAlgorithm, parseAlgorithm } from './facelets.js';
import { solveFacelets } from './solver-core.js';
import { openTableCache, readTable, writeTable } from './optimal-cache.js';
import { fallbackOptimalSolve } from './optimal-fallback.js';
import { nearOptimal } from './optimal-near.js';

const threads = Math.min(globalThis.navigator?.hardwareConcurrency || 1, 8);
const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);
let ready;
let receive;

function wasmUrl() {
  const asset = 'vendor/cubeopt/cube48opt2.mjs';
  if (isNode) return new URL('../public/' + asset, import.meta.url).href;
  const base = import.meta.env.BASE_URL;
  return new URL(base + asset, globalThis.location.origin).href;
}

async function loadEngine(progress) {
  const { default: create } = await import(/* @vite-ignore */ wasmUrl());
  const mod = await create({ print: line => receive?.(String(line).trim()) });
  const db = await openTableCache();
  try {
    if (await readTable(db, mod, threads)) return mod;
    mod.init(threads, threads);
    if (db) {
      progress('正在缓存最短解搜索表');
      await writeTable(db, mod);
    }
  } finally { db?.close(); }
  return mod;
}

// Runs inside the solver worker. The two-phase path is only a way to encode
// the starting position for cubeopt's scramble-input API.
async function search(facelets, onProgress, knownSolution) {
  if (facelets === SOLVED) return [];
  const near = nearOptimal(facelets);
  if (near) return near;
  const encoding = knownSolution || solveFacelets(facelets);
  if (applyAlgorithm(facelets, encoding) !== SOLVED) throw new Error('求解器的初始状态不一致');
  if (encoding.length === 1) return [...encoding];
  const progress = (message, depth) => onProgress?.({ message, depth });
  if (!isNode && (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined')) {
    progress('正在初始化单线程最短搜索');
    return fallbackOptimalSolve(facelets, onProgress, encoding);
  }
  let answer;
  let initializing = !ready;
  receive = line => {
    if (initializing) {
      const pct = /handled (\d+)%/.exec(line);
      if (pct) progress('正在建立最短解搜索表 · ' + pct[1] + '%');
      return;
    }
    const match = /Solution found!:\s*(.*)/i.exec(line);
    if (match) answer = parseAlgorithm(match[1]);
    const depth = /searching depth (\d+)/i.exec(line);
    if (depth) progress('正在检查 ' + depth[1] + ' 步路径', Number(depth[1]));
  };
  try {
    progress(ready ? '正在准备最短搜索' : '正在初始化最短解搜索表');
    if (!ready) ready = loadEngine(progress).catch(error => { ready = undefined; throw error; });
    let engine;
    try {
      engine = await ready;
    } catch (error) {
      if (isNode) throw error;
      progress('并行引擎未能启动，正在使用单线程最短搜索');
      return fallbackOptimalSolve(facelets, onProgress, encoding);
    }
    initializing = false;
    progress('正在检查最短路径');
    engine.solve_scramble(invertAlgorithm(encoding).join(' '), threads, 1, 2);
    if (!answer || applyAlgorithm(facelets, answer) !== SOLVED) throw new Error('最短搜索未返回有效解法');
    return answer;
  } finally {
    receive = undefined;
  }
}

// Browser calls normally have a worker per active request. Direct Node/API
// callers can share a module, whose native solver has one output stream.
let lastRequest = Promise.resolve();
export function optimalSolve(facelets, onProgress, knownSolution) {
  const result = lastRequest.then(() => search(facelets, onProgress, knownSolution));
  lastRequest = result.catch(() => {});
  return result;
}
