import React from 'react';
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

export function IsoCube({ stage, facelets, size = 32 }) {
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
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 36 38">
    {[0,1,2].flatMap(f => Array.from({length:9}, (_, i) =>
      <polygon key={f*9+i} points={tile(f, Math.floor(i/3), i%3)} fill={fill(f,Math.floor(i/3),i%3)} />
    ))}
  </svg>;
}

export function CaseDiagram({ item, facelets }) {
  if (item.stage === 'F2L' || item.stage === 'Cross') return <IsoCube facelets={facelets} size={46} />;
  const top = facelets[4];
  const color = index => (item.stage === 'OLL' && facelets[index] !== top ? '#484c54' : COLORS[facelets[index]]);
  return <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
    {Array.from({length:9}, (_,i) => <rect key={i} x={9+i%3*11.7} y={9+Math.floor(i/3)*11.7} width="10.4" height="10.4" rx="1.1" fill={color(i)} />)}
    {[0,1,2].map(i=><React.Fragment key={i}>
      <rect x={9+i*11.7} y="3.7" width="10.4" height="3" rx=".8" fill={color(47-i)}/>
      <rect x={9+i*11.7} y="45.2" width="10.4" height="3" rx=".8" fill={color(18+i)}/>
      <rect x="3.7" y={9+i*11.7} width="3" height="10.4" rx=".8" fill={color(36+i)}/>
      <rect x="45.2" y={9+i*11.7} width="3" height="10.4" rx=".8" fill={color(11-i)}/>
    </React.Fragment>)}
  </svg>;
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
