export const FACES = 'URFDLB';
export const SOLVED = [...FACES].map(face => face.repeat(9)).join('');

// Each face reads left-to-right, top-to-bottom when looking directly at it.
const faceAxes = {
  U: { normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  R: { normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  F: { normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  D: { normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  L: { normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  B: { normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
};

export const FACELETS = [...FACES].flatMap(face => {
  const { normal, right, down } = faceAxes[face];
  return Array.from({ length: 9 }, (_, cell) => {
    const column = cell % 3 - 1;
    const row = Math.floor(cell / 3) - 1;
    const position = normal.map((value, i) => value + right[i] * column + down[i] * row);
    return { face, position, normal };
  });
});

// Signs follow the right-hand rule around the positive Cartesian axis.
const turns = {
  R: ['x', [1], -1], L: ['x', [-1], 1],
  U: ['y', [1], -1], D: ['y', [-1], 1],
  F: ['z', [1], -1], B: ['z', [-1], 1],
  M: ['x', [0], 1], E: ['y', [0], 1], S: ['z', [0], -1],
  r: ['x', [0, 1], -1], l: ['x', [-1, 0], 1],
  u: ['y', [0, 1], -1], d: ['y', [-1, 0], 1],
  f: ['z', [0, 1], -1], b: ['z', [-1, 0], 1],
  x: ['x', [-1, 0, 1], -1], y: ['y', [-1, 0, 1], -1], z: ['z', [-1, 0, 1], -1],
};

function normalizeNotation(value) {
  return value.replace(/[’‘′ʼ]/g, "'").replace(/²/g, '2');
}

function normalizeMove(token) {
  const input = normalizeNotation(String(token)).trim();
  const match = /^([URFDLB]w|[URFDLBMESurfdlbxyz])(2'?|'2|')?$/.exec(input);
  if (!match) throw new Error('无法识别转动符号「' + token + '」');
  const base = match[1].endsWith('w') ? match[1][0].toLowerCase() : match[1];
  const suffix = match[2] || '';
  return base + (suffix.includes('2') ? '2' : suffix);
}

export function parseAlgorithm(algorithm) {
  if (Array.isArray(algorithm)) return algorithm.map(normalizeMove);
  if (typeof algorithm !== 'string') throw new Error('请输入转动公式');
  const input = normalizeNotation(algorithm);
  const lexer = /\s+|,|\(|\)\d*|(?:[URFDLB]w|[URFDLBMESurfdlbxyz])(?:2'?|'2|')?/gy;
  const groups = [[]];
  let offset = 0;
  while (offset < input.length) {
    const match = lexer.exec(input);
    if (!match) throw new Error('无法识别转动符号「' + input.slice(offset, offset + 5).trim() + '」');
    offset = lexer.lastIndex;
    const part = match[0];
    if (/^[\s,]/.test(part)) continue;
    if (part === '(') {
      groups.push([]);
    } else if (part.startsWith(')')) {
      if (groups.length === 1) throw new Error('公式括号未配对');
      const group = groups.pop();
      const count = Number(part.slice(1) || 1);
      if (!count || count > 99) throw new Error('公式分组重复次数必须介于 1 与 99 之间');
      if (group.length * count + groups.at(-1).length > 1000) throw new Error('每条公式最多支持 1000 步');
      for (let i = 0; i < count; i++) groups.at(-1).push(...group);
    } else {
      groups.at(-1).push(normalizeMove(part));
      if (groups.at(-1).length > 1000) throw new Error('每条公式最多支持 1000 步');
    }
  }
  if (groups.length !== 1) throw new Error('公式括号未配对');
  return groups[0];
}

export function getMoveSpec(token) {
  const move = normalizeMove(token);
  const [axis, layers, direction] = turns[move[0]];
  const amount = move[1] === '2' ? 2 : move[1] === "'" ? -1 : 1;
  return { axis, layers, angle: direction * amount * Math.PI / 2 };
}

export function invertMove(token) {
  const move = normalizeMove(token);
  return move.endsWith('2') ? move : move.endsWith("'") ? move[0] : move + "'";
}

export function invertAlgorithm(algorithm) {
  return parseAlgorithm(algorithm).reverse().map(invertMove);
}

function rotate([x, y, z], axis, quarters) {
  for (let step = 0; step < (quarters + 4) % 4; step++) {
    if (axis === 'x') [y, z] = [-z, y];
    else if (axis === 'y') [x, z] = [z, -x];
    else [x, y] = [-y, x];
  }
  return [x, y, z];
}

const stickerKey = (position, normal) => position.join(',') + ':' + normal.join(',');
const locations = new Map(FACELETS.map(({ position, normal }, i) => [stickerKey(position, normal), i]));
const moves = new Map();

function permutation(token) {
  if (!moves.has(token)) {
    const { axis, layers, angle } = getMoveSpec(token);
    const component = 'xyz'.indexOf(axis);
    const quarters = Math.round(angle / (Math.PI / 2));
    const sourceForTarget = Array(54);
    FACELETS.forEach(({ position, normal }, source) => {
      let target = source;
      if (layers.includes(position[component])) {
        target = locations.get(stickerKey(rotate(position, axis, quarters), rotate(normal, axis, quarters)));
      }
      sourceForTarget[target] = source;
    });
    moves.set(token, sourceForTarget);
  }
  return moves.get(token);
}

export function applyMove(facelets, token) {
  return permutation(normalizeMove(token)).map(source => facelets[source]).join('');
}

export function applyAlgorithm(facelets, algorithm) {
  return parseAlgorithm(algorithm).reduce(applyMove, facelets);
}

export function scramble(length = 20) {
  const sequence = [];
  const axisForFace = { U: 'y', D: 'y', R: 'x', L: 'x', F: 'z', B: 'z' };
  const pick = options => options[Math.floor(Math.random() * options.length)];
  let previousAxis;
  for (let step = 0; step < length; step++) {
    const face = pick([...FACES].filter(face => axisForFace[face] !== previousAxis));
    previousAxis = axisForFace[face];
    sequence.push(face + pick(['', "'", '2']));
  }
  return sequence;
}
