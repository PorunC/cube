import React, { useId } from 'react';
import { FACE_COLORS } from './face-colors.js';
import { FACES } from './facelets.js';

export { FACES };
export const COLORS = Object.fromEntries([...FACES].map(face => [face, FACE_COLORS[face].swatch]));
export const FACE_NAMES = { U: '上面', R: '右面', F: '前面', D: '底面', L: '左面', B: '后面' };
export const STAGES = [
  { key: 'Cross', label: '底层十字', color: '#74a9f5' },
  { key: 'F2L', label: '前两层', color: '#65c3a8' },
  { key: 'OLL', label: '顶层定向', color: '#b295ff' },
  { key: 'PLL', label: '顶层排列', color: '#ecaa68' },
];

function tile(face, row, col, pad = 0.07) {
  const origins = [[2, 10], [18, 18], [2, 10]];
  const horizontal = [[16 / 3, -8 / 3], [16 / 3, -8 / 3], [16 / 3, 8 / 3]][face];
  const vertical = [[16 / 3, 8 / 3], [0, 6], [0, 6]][face];
  const [x, y] = origins[face];
  return [[pad,pad], [1-pad,pad], [1-pad,1-pad], [pad,1-pad]].map(([dx,dy]) =>
    [x + (col+dx)*horizontal[0] + (row+dy)*vertical[0], y + (col+dx)*horizontal[1] + (row+dy)*vertical[1]].join(',')
  ).join(' ');
}

export function IsoCube({ stage, facelets, size = 32, label }) {
  const color = STAGES.find(s => s.key === stage)?.color || '#aa8bf5';
  function fill(f, r, c) {
    if (facelets) {
      const id = f === 0 ? (2-c)*3+r : f*9+r*3+c;
      return COLORS[facelets[id]];
    }
    const lit = stage === 'Cross' ? f === 0 && (r === 1 || c === 1) :
      stage === 'F2L' ? f > 0 && r > 0 : stage === 'OLL' ? f === 0 : f === 0 || r === 0;
    return lit ? color : f === 1 ? '#41434d' : f === 2 ? '#535660' : '#656772';
  }
  return <svg width={size} height={size} viewBox="0 0 36 38"
    role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
    {label && <title>{label}</title>}
    {[0,1,2].flatMap(f => Array.from({length:9}, (_, i) =>
      <polygon key={f*9+i} points={tile(f, Math.floor(i/3), i%3)} fill={fill(f,Math.floor(i/3),i%3)} />
    ))}
  </svg>;
}

const PLL_EDGE_SLOTS = [
  { slot: 'UB', side: 'B', stickers: [1, 46], point: [25.9, 14.2] },
  { slot: 'UR', side: 'R', stickers: [5, 10], point: [37.6, 25.9] },
  { slot: 'UF', side: 'F', stickers: [7, 19], point: [25.9, 37.6] },
  { slot: 'UL', side: 'L', stickers: [3, 37], point: [14.2, 25.9] },
];

const PLL_CORNER_SLOTS = [
  { slot: 'UBL', sides: ['B', 'L'], stickers: [0, 36, 47], point: [14.2, 14.2] },
  { slot: 'UBR', sides: ['B', 'R'], stickers: [2, 11, 45], point: [37.6, 14.2] },
  { slot: 'UFR', sides: ['F', 'R'], stickers: [8, 9, 20], point: [37.6, 37.6] },
  { slot: 'UFL', sides: ['F', 'L'], stickers: [6, 18, 38], point: [14.2, 37.6] },
];

function pllArrows(facelets) {
  const edges = PLL_EDGE_SLOTS.flatMap(source => {
    const side = source.stickers.map(index => facelets[index]).find(face => face !== 'U');
    const target = PLL_EDGE_SLOTS.find(candidate => candidate.side === side);
    return target && target.slot !== source.slot
      ? [{ type: 'edge', from: source.slot, to: target.slot, start: source.point, end: target.point }]
      : [];
  });
  const corners = PLL_CORNER_SLOTS.flatMap(source => {
    const sides = source.stickers.map(index => facelets[index]).filter(face => face !== 'U').sort();
    const target = PLL_CORNER_SLOTS.find(candidate =>
      [...candidate.sides].sort().join('') === sides.join(''));
    return target && target.slot !== source.slot
      ? [{ type: 'corner', from: source.slot, to: target.slot, start: source.point, end: target.point }]
      : [];
  });
  const moves = [...edges, ...corners];
  return moves.flatMap((move, index) => {
    const reverse = moves.findIndex(other => other.from === move.to && other.to === move.from);
    if (reverse >= 0 && reverse < index) return [];
    return [{ ...move, bidirectional: reverse >= 0 }];
  });
}

function arrowPath(move) {
  const [startX, startY] = move.start;
  const [endX, endY] = move.end;
  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const endInset = move.bidirectional ? 2 : 3;
  return `M ${startX + ux * 2} ${startY + uy * 2} L ${endX - ux * endInset} ${endY - uy * endInset}`;
}

function PllBoard({ facelets, arrows, label, legend = false }) {
  const markerPrefix = useId().replaceAll(':', '');
  const edgeMarker = markerPrefix + '-edge';
  const cornerMarker = markerPrefix + '-corner';
  const color = index => COLORS[facelets[index]];
  return <svg viewBox={legend ? '0 0 76 52' : '0 0 52 52'} role="img" aria-label={label}>
      <title>{label}</title>
      <defs>
        <marker id={edgeMarker} markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto-start-reverse">
          <path d="M 0 0 L 4 2 L 0 4 Z" fill="#7457c1"/>
        </marker>
        <marker id={cornerMarker} markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto-start-reverse">
          <path d="M 0 0 L 4 2 L 0 4 Z" fill="#168b7b"/>
        </marker>
      </defs>
      {Array.from({length:9}, (_,i) =>
        <rect key={i} x={9+i%3*11.7} y={9+Math.floor(i/3)*11.7}
          width="10.4" height="10.4" rx="1.1" fill={color(i)}/>)}
      {[0,1,2].map(i=><React.Fragment key={i}>
        <rect x={9+i*11.7} y="3.7" width="10.4" height="3" rx=".8" fill={color(47-i)}/>
        <rect x={9+i*11.7} y="45.2" width="10.4" height="3" rx=".8" fill={color(18+i)}/>
        <rect x="3.7" y={9+i*11.7} width="3" height="10.4" rx=".8" fill={color(36+i)}/>
        <rect x="45.2" y={9+i*11.7} width="3" height="10.4" rx=".8" fill={color(11-i)}/>
      </React.Fragment>)}
      {arrows.map(move => {
        const marker = `url(#${move.type === 'edge' ? edgeMarker : cornerMarker})`;
        return <path key={move.type + move.from}
          data-piece-type={move.type} data-from-slot={move.from} data-to-slot={move.to}
          d={arrowPath(move)} fill="none"
          stroke={move.type === 'edge' ? '#6748b2' : '#087b70'} strokeWidth="1.35"
          strokeLinecap="round" markerStart={move.bidirectional ? marker : undefined} markerEnd={marker}>
          <title>{`${move.type === 'edge' ? '棱' : '角'} ${move.from} ${move.bidirectional ? '↔' : '→'} ${move.to}`}</title>
        </path>;
      })}
      {legend && arrows.some(a => a.type === 'edge') && <g>
        <path d="M 55 17 H 63" stroke="#6748b2" strokeWidth="1.3" markerEnd={`url(#${edgeMarker})`}/>
        <text x="66" y="19.5" fill="#c9b6f3" fontSize="7.5">棱</text>
      </g>}
      {legend && arrows.some(a => a.type === 'corner') && <g>
        <path d="M 55 34 H 63" stroke="#087b70" strokeWidth="1.3" markerEnd={`url(#${cornerMarker})`}/>
        <text x="66" y="36.5" fill="#85d7c8" fontSize="7.5">角</text>
      </g>}
    </svg>;
}

function PllPermutationDiagram({ facelets, caseId, compact }) {
  const arrows = pllArrows(facelets);
  const classes = 'pll-permutation-diagram ' + (compact ? 'compact' : 'full');
  const edges = arrows.filter(a => a.type === 'edge');
  const corners = arrows.filter(a => a.type === 'corner');
  if (edges.length === 3 && corners.length === 3) {
    return <div className={classes + ' pll-cycles'}>{[edges, corners].map(cycle => {
      const first = cycle[0];
      const next = cycle.find(a => a.from === first.to);
      const kind = first.type === 'edge' ? '棱' : '角';
      const route = [first.from, first.to, next.to, first.from].join(' → ');
      return <figure key={first.type}>
        <PllBoard facelets={facelets} arrows={cycle} label={caseId + ' ' + kind + '块循环 ' + route}/>
        <figcaption className={first.type}>
          <span>{compact ? kind : kind + '块循环'}</span>
          {!compact && <code>{route}</code>}
        </figcaption>
      </figure>;
    })}</div>;
  }
  const list = arrows.map(move => <li key={move.type + move.from}>
    <span className={'pll-move-type ' + move.type}>{move.type === 'edge' ? '棱' : '角'}</span>
    <code>{move.from}<span>{move.bidirectional ? '↔' : '→'}</span>{move.to}</code>
  </li>);

  return <div className={classes}>
    <PllBoard facelets={facelets} arrows={arrows} legend
      label={caseId + ' 顶层换位图，双向箭头表示两块互换，单向箭头指向目标位置'}/>
    {!compact && <div className="pll-move-list" aria-label="棱块与角块的目标位置">
      <strong>换位方向</strong>
      {list.length ? <ul>{list}</ul> : <span className="pll-move-list-empty">顶层块已归位</span>}
    </div>}
  </div>;
}

export function CaseDiagram({ item, facelets, compact = true }) {
  if (item.stage === 'F2L' || item.stage === 'Cross') {
    if (compact) return <IsoCube facelets={facelets} size={46} />;
    const label = item.stage === 'Cross' ? '底层十字案例起始状态' : '前两层案例起始状态';
    const description = item.stage === 'Cross'
      ? '观察底面十字棱块的位置'
      : '观察底层角块与中层棱块的位置';
    return <div className="case-diagram-card full">
      <div className="case-diagram-art cube"><IsoCube facelets={facelets} size={148} label={label} /></div>
      <div className="case-diagram-caption"><strong>案例观察</strong><span>{description}</span></div>
    </div>;
  }
  if (item.stage === 'PLL') return <PllPermutationDiagram facelets={facelets} caseId={item.nickname} compact={compact}/>;
  const top = facelets[4];
  const color = index => (item.stage === 'OLL' && facelets[index] !== top ? '#484c54' : COLORS[facelets[index]]);
  const size = compact ? 52 : 184;
  const diagram = <svg width={size} height={size} viewBox="0 0 52 52"
    role={compact ? undefined : 'img'} aria-hidden={compact ? 'true' : undefined}
    aria-label={compact ? undefined : 'OLL 案例顶面定向与四侧上层色块'}>
    {!compact && <title>OLL 案例顶面定向与四侧上层色块</title>}
    {Array.from({length:9}, (_,i) => <rect key={i} x={9+i%3*11.7} y={9+Math.floor(i/3)*11.7} width="10.4" height="10.4" rx="1.1" fill={color(i)} />)}
    {[0,1,2].map(i=><React.Fragment key={i}>
      <rect x={9+i*11.7} y="3.7" width="10.4" height="3" rx=".8" fill={color(47-i)}/>
      <rect x={9+i*11.7} y="45.2" width="10.4" height="3" rx=".8" fill={color(18+i)}/>
      <rect x="3.7" y={9+i*11.7} width="3" height="10.4" rx=".8" fill={color(36+i)}/>
      <rect x="45.2" y={9+i*11.7} width="3" height="10.4" rx=".8" fill={color(11-i)}/>
    </React.Fragment>)}
  </svg>;
  if (compact) return diagram;
  return <div className="case-diagram-card full">
    <div className="case-diagram-art top">{diagram}</div>
    <div className="case-diagram-caption"><strong>顶层定向</strong><span>四侧色条辅助辨认顶层块朝向</span></div>
  </div>;
}

export function CubeNet({ facelets, onSticker }) {
  return <div className="net">{[...FACES].map((face,f)=>
    <div className={'net-face face-'+face} key={face} aria-label={FACE_NAMES[face]}>{Array.from({length:9},(_,i)=>{
      const style = {background:COLORS[facelets[f*9+i]] || '#53545f'};
      return onSticker && i!==4 ? <button key={i} style={style} onClick={()=>onSticker(f*9+i)} aria-label={FACE_NAMES[face]+'第 '+(i+1)+' 格'}/> :
        <span key={i} style={style}>{i===4 ? face:null}</span>;
    })}</div>
  )}</div>;
}
