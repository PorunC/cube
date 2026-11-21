import Cube from 'cubejs';
import { FACES, SOLVED, applyAlgorithm, applyMove, invertAlgorithm, parseAlgorithm } from './facelets.js';

const centersOf = state => [...FACES].map((_, i) => state[9 * i + 4]).join('');
const colorNames = { U: '黄色', R: '蓝色', F: '红色', D: '白色', L: '绿色', B: '橙色' };
let orientations;
let initialized = false;

function orientationCorrections() {
  if (orientations) return orientations;
  orientations = new Map([[FACES, []]]);
  const queue = [{ state: SOLVED, moves: [] }];
  for (const { state, moves } of queue) {
    for (const rotation of ['x', "x'", 'x2', 'y', "y'", 'y2', 'z', "z'", 'z2']) {
      const turned = applyMove(state, rotation);
      const key = centersOf(turned);
      if (orientations.has(key)) continue;
      const path = [...moves, rotation];
      orientations.set(key, invertAlgorithm(path));
      queue.push({ state: turned, moves: path });
    }
  }
  return orientations;
}

function parity(order) {
  let inversions = 0;
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      if (order[i] > order[j]) inversions++;
    }
  }
  return inversions % 2;
}

export function checkedState(facelets) {
  if (typeof facelets !== 'string' || !/^[URFDLB]{54}$/.test(facelets)) {
    throw new Error('请先填好六个面的全部 54 个色块');
  }
  for (const face of FACES) {
    const count = [...facelets].filter(color => color === face).length;
    if (count !== 9) throw new Error(colorNames[face] + '有 ' + count + ' 个色块，应为 9 个');
  }
  const alignment = orientationCorrections().get(centersOf(facelets));
  if (!alignment) throw new Error('请检查六个中心块的颜色和相对位置');
  const oriented = applyAlgorithm(facelets, alignment);
  const cube = Cube.fromString(oriented);
  if (new Set(cube.cp).size !== 8 || new Set(cube.ep).size !== 12 || cube.asString() !== oriented) {
    throw new Error('棱块或角块的配色不正确，或存在重复的块，请核对各面朝向和颜色');
  }
  const sum = values => values.reduce((total, value) => total + value, 0);
  if (sum(cube.eo) % 2) throw new Error('检测到单棱翻转，请核对棱块两面的颜色');
  if (sum(cube.co) % 3) throw new Error('检测到角块扭转，请核对角块三面的颜色');
  if (parity(cube.ep) !== parity(cube.cp)) throw new Error('棱块和角块的排列奇偶性不一致，请检查是否互换了两个块');
  return { cube, alignment, oriented };
}

let nearSolutions;
function findNearSolution(state) {
  // Two-phase search can return lengthy turns on elementary training positions.
  if (!nearSolutions) {
    nearSolutions = new Map([[SOLVED, []]]);
    let layer = [{ state: SOLVED, path: [] }];
    for (let depth = 1; depth <= 2; depth++) {
      const next = [];
      for (const node of layer) {
        for (const face of FACES) {
          if (node.path.at(-1)?.[0] === face) continue;
          for (const suffix of ['', "'", '2']) {
            const token = face + suffix;
            const result = applyMove(node.state, token);
            if (nearSolutions.has(result)) continue;
            const path = [...node.path, token];
            nearSolutions.set(result, invertAlgorithm(path));
            next.push({ state: result, path });
          }
        }
      }
      layer = next;
    }
  }
  return nearSolutions.get(state);
}

export function solveFacelets(facelets) {
  const { cube, alignment, oriented } = checkedState(facelets);
  const near = findNearSolution(oriented);
  if (near) return [...alignment, ...near];
  if (!initialized) {
    Cube.initSolver();
    initialized = true;
  }
  const solution = [...alignment, ...parseAlgorithm(cube.solve())];
  if (applyAlgorithm(facelets, solution) !== SOLVED) throw new Error('未能复原此状态，请核对颜色后重试');
  return solution;
}
