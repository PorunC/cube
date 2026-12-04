import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, CircleAlert, Eraser, Layers3, LoaderCircle, Palette, RotateCcw, Route, Settings2, Shuffle, Sparkles, X } from 'lucide-react';
import { FACES, SOLVED, applyAlgorithm, scramble, solveWithMode } from './cube.js';
import { COLORS, FACE_NAMES } from './diagrams.jsx';
import { FACE_COLORS } from './face-colors.js';
import { Viewport } from './player.jsx';
import CubeScanner from './CubeScanner.jsx';
import SolverResult from './SolverResult.jsx';
import { ScrambleFormula } from './ScrambleFormula.jsx';
import { SolveTimer } from './SolveTimer.jsx';
import './solver.css';

const normalizeColors = state => {
  const centers = [...FACES].map((_, i) => state[i * 9 + 4]);
  if (new Set(centers).size !== 6) throw new Error('六个面的中心颜色应各不相同');
  const names = Object.fromEntries(centers.map((color, i) => [color, FACES[i]]));
  return [...state].map(color => names[color] || '?').join('');
};

const modes = [
  { id: 'optimal', name: '最少步', icon: Route, detail: '单面转动 90° 或 180° 均计 1 步（HTM）' },
  { id: 'cfop', name: 'CFOP 公式', icon: Layers3, detail: '底层十字 → 四组 F2L → OLL → PLL' },
];

function ModeSelector({mode,select}) {
  return <div className="solver-method">
    <div className="method-switch" role="group" aria-label="求解模式">{modes.map(({id,name,icon:Icon})=>
      <button key={id} type="button" aria-pressed={id===mode} onClick={()=>select(id)}><Icon size={16}/>{name}</button>
    )}</div>
    <span>{modes.find(m=>m.id===mode).detail}</span>
  </div>;
}

function SearchStatus({progress,onCancel}) {
  const [seconds,setSeconds] = useState(0);
  useEffect(()=>{
    const start=Date.now();
    const ticker=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);
    return ()=>clearInterval(ticker);
  },[]);
  return <div className="solve-search">
    <div className="search-progress"><span role="status">{progress || '正在计算解法…'}</span><time>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</time></div>
    <button className="command" onClick={onCancel}><X size={13}/>取消计算</button>
  </div>;
}

function useSolverSession(state,initialMode) {
  const [solution, setSolution] = useState(null);
  const [mode,setMode] = useState(initialMode);
  const [progress,setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const currentJob = useRef(null);
  const cached = useRef(new Map());
  useEffect(() => () => currentJob.current?.abort(), []);
  function cancel() {
    currentJob.current?.abort();
    currentJob.current=null;
    setProgress('');
    setBusy(false);
  }
  function invalidate(message) {
    cancel();
    cached.current.clear();
    setSolution(null);
    setNotice(message ? { message } : null);
  }
  function chooseMode(next,auto=false) {
    if (next===mode) return;
    const comparing=auto || !!solution || busy || cached.current.has(next);
    cancel();
    setMode(next);
    setNotice(null);
    setSolution(null);
    if (comparing) resolve(next);
  }
  async function resolve(method=mode) {
    cancel();
    const controller = new AbortController();
    currentJob.current=controller;
    setBusy(true);
    setNotice(null);
    try {
      const filled = [...state].filter(face => FACES.includes(face)).length;
      for (const face of FACES) {
        const count = [...state].filter(color => color === face).length;
        if (count !== 9 && filled === 54) throw new Error(FACE_COLORS[face].name + '色有 ' + count + ' 个色块，应为 9 个');
      }
      const result = cached.current.get(method) ?? await solveWithMode(normalizeColors(state),method,{
        signal:controller.signal,
        onProgress:info=>{if(!controller.signal.aborted)setProgress(typeof info==='string'?info:info.message);},
      });
      if (controller.signal.aborted) return;
      cached.current.set(method,result);
      if (result.tokens.length) setSolution(result);
      else setNotice({ message: method==='optimal'?'魔方已复原，最少 0 步。':'魔方已复原，各阶段均已完成。' });
    } catch (error) {
      if (!controller.signal.aborted) setNotice({ error: true, message: error.message });
    } finally {
      if (currentJob.current===controller) {currentJob.current=null;setBusy(false);}
    }
  }
  function edit() {setSolution(null);setNotice(null);}
  return {solution,mode,progress,busy,notice,cancel,invalidate,chooseMode,resolve,edit};
}

export function PracticeSolvePanel({facelets,initialMode,onReturn,onCancel}) {
  const session=useSolverSession(facelets,initialMode);
  useEffect(()=>{
    session.resolve(initialMode);
    // The practice timeline stays frozen until the user leaves this panel.
  },[facelets,initialMode]);
  return <>
    <ModeSelector mode={session.mode} select={next=>session.chooseMode(next,true)}/>
    {session.solution ? <SolverResult key={session.mode} start={facelets} mode={session.mode} result={session.solution} onEdit={onCancel} onApply={onReturn}/> :
      <section className="workbench solver-bench" aria-label="练习局面求解">
        <Viewport facelets={facelets}/>
        <div className="tool-detail solver-detail">
          <div className="solver-section-heading"><h2>{session.mode==='cfop'?'CFOP 分阶段解法':'最少步解法'}</h2></div>
          {session.busy && <SearchStatus progress={session.progress} onCancel={onCancel}/>}
          {session.notice && <div className={'notice solver-notice '+(session.notice.error?'error':'')} role={session.notice.error?'alert':'status'}>
            {session.notice.error?<CircleAlert size={15}/>:<Check size={15}/>}<span>{session.notice.message}</span></div>}
          {!session.busy && <button className="command" onClick={onCancel}><ArrowLeft size={15}/>返回自由练习</button>}
        </div>
      </section>}
  </>;
}

export default function Solver() {
  const [state, setState] = useState(SOLVED);
  const [selected, setSelected] = useState('U');
  const [scanning, setScanning] = useState(false);
  const [showCenters, setShowCenters] = useState(false);
  const [lastScramble,setLastScramble]=useState(null);
  const [timerRound,setTimerRound]=useState(0);
  const {solution,mode,progress,busy,notice,cancel,invalidate,chooseMode,resolve,edit}=useSolverSession(state,'cfop');
  const centers = [...FACES].map((_, i) => state[i * 9 + 4]);
  const filled = [...state].filter(face => FACES.includes(face)).length;
  const uniform = centers.map(face => face.repeat(9)).join('');
  function change(next,message) {
    setTimerRound(0);
    invalidate(message);
    setState(next);
  }
  function paint(index) {
    if (index % 9 === 4 || state[index] === selected) return;
    change(state.slice(0, index) + selected + state.slice(index + 1));
  }
  function shuffle() {
    const tokens=scramble();
    const next=applyAlgorithm(uniform,tokens);
    setLastScramble({tokens,state:next});
    invalidate();
    setState(next);
    setTimerRound(round=>round+1);
  }
  return <>
    <ModeSelector mode={mode} select={chooseMode}/>
    {lastScramble && <ScrambleFormula tokens={lastScramble.tokens} label={lastScramble.state===state?'打乱公式':'上次打乱公式'} origin="从已复原局面起"/>}
    {solution ? <SolverResult key={mode} start={state} mode={mode} result={solution} onEdit={edit}/> :
    <section className="workbench solver-bench" aria-label="魔方状态录入">
      <Viewport facelets={state} onSticker={paint}/>
      <div className="tool-detail solver-detail">
        <div className="solver-section-heading"><h2>颜色录入</h2><span className="solver-fill-count">{filled}<i> / 54</i></span></div>
        <div className="tool-section solver-paint">
          <div className="solver-palette-heading"><h3><Palette size={15}/>调色盘</h3><button type="button" onClick={() => setShowCenters(!showCenters)} aria-expanded={showCenters} title="设置六个面的中心颜色"><Settings2 size={13}/>中心配色</button></div>
          {showCenters && <div className="solver-centers">{[...FACES].map((face, i) =>
            <label key={face}>{FACE_NAMES[face]}<select value={centers[i]} aria-label={FACE_NAMES[face] + '中心颜色'} onChange={e => {
              const before = centers[i];
              const after = e.target.value;
              change([...state].map(color => color === before ? after : color === after ? before : color).join(''));
            }}>{[...FACES].map(color => <option value={color} key={color}>{FACE_COLORS[color].name}</option>)}</select></label>)}</div>}
          <div className="solver-swatches" aria-label="贴纸颜色">{[...FACES].map(face => {
            const count = [...state].filter(color => color === face).length;
            return <button type="button" className={'solver-swatch' + (selected === face ? ' active' : '')} key={face}
              aria-label={FACE_COLORS[face].name + '色，' + count + ' 格'} aria-pressed={selected === face}
              onClick={() => setSelected(face)} title={FACE_COLORS[face].name + '色'}>
              <span className="solver-ink" style={{ background: COLORS[face] }}>{selected === face && <Check size={13} strokeWidth={3}/>}</span>
              <span>{FACE_COLORS[face].name}</span><small>{count}</small>
            </button>;
          })}</div>
        </div>
        <div className="tool-section solver-tools">
          <h3>状态工具</h3>
          <div className="tool-row">
            <button className="command" data-timer-space onClick={shuffle}><Shuffle size={15}/>随机打乱</button>
            <button className="command" onClick={() => {cancel();setScanning(true);}}><Camera size={15}/>扫描录入</button>
            <button className="command" onClick={() => change([...state].map((v, i) => i % 9 === 4 ? v : '?').join(''))}><Eraser size={15}/>清空</button>
            <button className="command" onClick={() => change(uniform)}><RotateCcw size={15}/>重置</button>
          </div>
        </div>
        {timerRound > 0 && <SolveTimer key={timerRound}/>}
        <button type="button" className="command primary solver-submit" onClick={()=>{setTimerRound(0);resolve();}} disabled={busy}>
          {busy ? <LoaderCircle size={16} className="solver-spinner"/> : <Sparkles size={16}/>}
          {busy ? '正在计算解法' : '开始求解'}
        </button>
        {busy && <SearchStatus progress={progress} onCancel={cancel}/>}
        {notice && <div className={'notice solver-notice' + (notice.error ? ' error' : '')} role={notice.error ? 'alert' : 'status'}>
          {notice.error ? <CircleAlert size={15}/> : <Check size={15}/>}<span>{notice.message}</span>
        </div>}
      </div>
    </section>}
    {scanning && <CubeScanner onClose={() => setScanning(false)} onApply={next => {
      setScanning(false); change(next, '六个面已录入，可核对色块后求解。');
    }}/>}
  </>;
}
