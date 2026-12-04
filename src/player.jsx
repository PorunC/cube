import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Check, ChevronDown, Copy, Expand, Grid2X2, Layers3, Minimize, Pause, Play, Repeat2, RotateCcw, Settings2, SkipBack, SkipForward, Star, StepBack, StepForward } from 'lucide-react';
import CubeView from './CubeView.jsx';
import { applyMove, invertMove } from './cube.js';
import { CaseDiagram, CubeNet, STAGES } from './diagrams.jsx';

export function IconButton({ icon: Icon, label, size = 17, className = '', ...props }) {
  return <button type="button" className={'icon-button '+className} title={label} aria-label={label} {...props}><Icon size={size} strokeWidth={1.7}/></button>;
}
export const pretty = token => token.replace(/'/g,'′');
const turnNames = { R:'右面',L:'左面',U:'顶面',D:'底面',F:'前面',B:'后面',M:'中层（从左看）',E:'中层（从底看）',S:'中层（从前看）',x:'整颗魔方（从右看）',y:'整颗魔方（从顶看）',z:'整颗魔方（从前看）' };
function describe(token) {
  if (!token) return '';
  const base=token[0];
  const name=turnNames[base] || turnNames[base.toUpperCase()];
  const wide=/^[rufldb]|w/.test(token);
  return (wide ? name.replace(/[面]$/,'侧两层') : name) + (token.includes('2')?'转 180°':token.includes("'")?'逆时针 90°':'顺时针 90°');
}

export function usePlayer(start, tokens, onFinish) {
  const states = useMemo(()=> {
    const snapshots = [start];
    for (const token of tokens) snapshots.push(applyMove(snapshots.at(-1),token));
    return snapshots;
  },[start,tokens]);
  const [step,setStep] = useState(0);
  const [motion,setMotion] = useState(null);
  const [playing,setPlaying] = useState(false);
  const [speed,setSpeed] = useState(1);
  const [loop,setLoop] = useState(false);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const id = useRef(0);
  function move(direction) {
    const to = step + direction;
    if (motion || to < 0 || to > tokens.length) return;
    const token = direction === 1 ? tokens[step] : invertMove(tokens[to]);
    setMotion({token, id:++id.current, duration:Math.round((token.includes('2')?700:540)/speed), to});
  }
  useEffect(()=> {
    if (!motion) return;
    const t = setTimeout(()=>{
      setStep(motion.to);
      setMotion(null);
      if (motion.to === tokens.length) finish.current?.();
    },motion.duration + 20);
    return ()=>clearTimeout(t);
  },[motion,tokens.length]);
  useEffect(()=>{
    if (!playing || motion) return;
    if (step === tokens.length) {
      if (!loop || !tokens.length) {setPlaying(false); return;}
      const restart = setTimeout(()=>setStep(0),650);
      return ()=>clearTimeout(restart);
    }
    const timer = setTimeout(()=>move(1),120/speed);
    return ()=>clearTimeout(timer);
  },[playing,step,motion,speed,loop,tokens.length]);
  function jump(n) { setPlaying(false); setMotion(null); setStep(Math.max(0,Math.min(n,tokens.length))); }
  function toggle() {
    if (!tokens.length) return;
    if (!playing && step===tokens.length) jump(0);
    setPlaying(!playing);
  }
  function advance(dir) { setPlaying(false); move(dir); }
  useEffect(()=>{
    function keyboard(e) {
      if (document.querySelector('[aria-modal="true"]:not(.viewport-expanded)') || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.code==='Space' && /^(BUTTON|A)$/.test(e.target.tagName)) return;
      if (e.code==='Space') {e.preventDefault();toggle();}
      if (e.code==='ArrowLeft' || e.code==='ArrowRight') {e.preventDefault();advance(e.code==='ArrowLeft'?-1:1);}
    }
    window.addEventListener('keydown',keyboard);
    return ()=>window.removeEventListener('keydown',keyboard);
  });
  return { step, motion, facelets:states[step] ?? start, tokens, playing, speed, setSpeed, loop, setLoop, jump, toggle, advance };
}

function Axis() {
  return <svg viewBox="0 0 55 48" width="44" height="42" aria-label="XYZ 坐标轴" role="img">
    <g fill="none" strokeWidth="1.5"><path d="M24 31V11" stroke="#68b58b"/><path d="m24 31 18 7" stroke="#d87372"/><path d="m24 31-15 8" stroke="#7898d3"/></g>
    <g fontFamily="monospace" fontSize="9"><text x="21" y="9" fill="#83c69e">Y</text><text x="45" y="42" fill="#d98383">X</text><text x="1" y="44" fill="#8ca7d7">Z</text></g>
    <circle cx="24" cy="31" r="2" fill="#aeb1b9"/>
  </svg>;
}

export function Viewport({ facelets, motion = null, onSticker, initialNet = false, player }) {
  const [net,setNet] = useState(initialNet);
  const [reset,setReset] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const [settings,setSettings] = useState(false);
  const [zoom,setZoom] = useState(1);
  const [spread,setSpread] = useState(0);
  const popover=useRef(null);
  useEffect(()=>{
    if (!settings) return;
    const dismiss=e=>{if(!popover.current?.contains(e.target))setSettings(false);};
    const esc=e=>{if(e.key==='Escape')setSettings(false);};
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('keydown',esc);
    return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',esc);};
  },[settings]);
  useEffect(()=>{
    if (!expanded) return;
    const esc=e=>{if(e.key==='Escape')setExpanded(false);};
    window.addEventListener('keydown',esc);
    return ()=>window.removeEventListener('keydown',esc);
  },[expanded]);
  return <>
    {expanded && <div className="viewport-scrim" onClick={()=>setExpanded(false)}/>}
    <div className={'viewport'+(expanded?' viewport-expanded':'')} role={expanded?'dialog':undefined} aria-modal={expanded || undefined} aria-label="魔方视图">
      <div className="view-heading"><Box size={16}/><span>{net?'展开视图':'三维视图'}</span></div>
      <div className="view-tools" ref={popover}>
        <IconButton icon={Settings2} label="模型设置" aria-expanded={settings} onClick={()=>{setNet(false);setSettings(!settings);}}/>
        <IconButton icon={RotateCcw} label="复位视角" onClick={()=>{setNet(false);setSpread(0);setZoom(1);setReset(r=>r+1);setSettings(false);}}/>
        <IconButton icon={expanded?Minimize:Expand} label={expanded?'退出放大':'放大视图'} onClick={()=>setExpanded(!expanded)}/>
        {settings && <div className="view-settings">
          <label>模型缩放 <b>{Math.round(zoom*100)}%</b><input type="range" aria-label="模型缩放" min=".7" max="1.15" step=".05" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label>
          <label>层间距 <b>{Math.round(spread*100)}%</b><input type="range" aria-label="层间距" min="0" max="1" step=".05" value={spread} onChange={e=>setSpread(+e.target.value)}/></label>
        </div>}
      </div>
      <div className="scene-surface">{net?<CubeNet facelets={facelets} onSticker={onSticker}/>:<CubeView facelets={facelets} move={motion} resetKey={reset} zoom={zoom} spread={spread} onSticker={onSticker}/>}</div>
      <div className="axes"><Axis/></div>
      {expanded && player && <div className="expanded-transport">
        <IconButton icon={StepBack} label="放大视图上一步" onClick={()=>player.advance(-1)} disabled={!!motion || !player.step}/>
        <IconButton icon={player.playing?Pause:Play} label={player.playing?'暂停演示':'播放演示'} onClick={player.toggle}/>
        <IconButton icon={StepForward} label="放大视图下一步" onClick={()=>player.advance(1)} disabled={!!motion || player.step===player.tokens.length}/>
        <span>{player.step} / {player.tokens.length}</span>
      </div>}
      <div className="view-switch" aria-label="视图模式">
        <button className={!net?'selected':''} onClick={()=>setNet(false)} title="三维模型" aria-pressed={!net}><Box size={13}/>3D</button>
        <button className={net?'selected':''} onClick={()=>setNet(true)} title="展开图" aria-pressed={net}><Grid2X2 size={13}/>展开</button>
      </div>
    </div>
  </>;
}

export function PlaybackControls({ p }) {
  const {step, tokens,playing,motion} = p;
  return <div className="playback">
    <div className="progress-info"><span>{motion?'转动中':step===tokens.length?'演示完成':'下一步'}{(motion || step<tokens.length) && <em>{describe(motion?.token ?? tokens[step])}</em>}</span><span><b>{String(step).padStart(2,'0')}</b> / {String(tokens.length).padStart(2,'0')}</span></div>
    <input className="progress-range" aria-label="播放进度" type="range" min="0" max={tokens.length} value={step} style={{'--fill':100*step/(tokens.length||1)+'%'}} onChange={e=>p.jump(+e.target.value)}/>
    <div className="transport">
      <IconButton icon={SkipBack} label="跳至起点" disabled={!step && !motion} onClick={()=>p.jump(0)}/>
      <IconButton icon={StepBack} label="上一步" disabled={!!motion || !step} onClick={()=>p.advance(-1)}/>
      <button className="play-button" title={playing?'暂停':'播放公式'} aria-label={playing?'暂停':'播放公式'} onClick={p.toggle} disabled={!tokens.length}>{playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}</button>
      <IconButton icon={StepForward} label="下一步" disabled={!!motion || step===tokens.length} onClick={()=>p.advance(1)}/>
      <IconButton icon={SkipForward} label="跳至终点" disabled={step===tokens.length} onClick={()=>p.jump(tokens.length)}/>
    </div>
    <div className="play-options"><button className={'loop-option '+(p.loop?'is-on':'')} onClick={()=>p.setLoop(!p.loop)} aria-pressed={p.loop}><Repeat2 size={15}/>循环播放</button>
      <label className="speed-label"><span>速度</span><select value={p.speed} onChange={e=>p.setSpeed(+e.target.value)} aria-label="播放速度">{[.25,.5,.75,1,1.5,2].map(s=><option value={s} key={s}>{s}×</option>)}</select><ChevronDown size={12}/></label>
    </div>
  </div>;
}

export function TokenRow({p}) {
  const current=p.motion?Math.min(p.step,p.motion.to):p.step;
  return <div className="tokens">{p.tokens.map((t,i)=><button key={i} className={'token '+(i===current?'current':i<current?'passed':'')} title={'第 '+(i+1)+' 步，'+describe(t)} onClick={()=>p.jump(i)}>{pretty(t)}</button>)}</div>;
}

export function displayId(item) {return item.stage==='PLL' ? 'PLL '+(item.nickname || item.name) : item.stage+' '+String(item.number).padStart(2,'0');}
export function CasePlayer({item, start, favored, onFavorite, onFinish}) {
  const tokens = useMemo(()=>item.alg.split(/\s+/).filter(Boolean),[item]);
  const p = usePlayer(start,tokens,onFinish);
  const [copied,setCopied]=useState(false);
  const [copyError,setCopyError]=useState(false);
  const timeout=useRef(null);
  useEffect(()=>()=>clearTimeout(timeout.current),[]);
  async function copy() {
    try { await navigator.clipboard.writeText(item.alg); setCopied(true); }
    catch {setCopyError(true);}
    clearTimeout(timeout.current);
    timeout.current=setTimeout(()=>{setCopied(false);setCopyError(false);},1800);
  }
  const stage=STAGES.find(s=>s.key===item.stage);
  return <section className="workbench" aria-label="公式演示">
    <Viewport facelets={p.facelets} motion={p.motion} player={p}/>
    <div className="case-detail">
      <div className="detail-eyebrow"><span className="stage-tag" style={{'--accent':stage.color}}>{item.stage}</span><span>{stage.label}</span>
        <IconButton className={'fav-action '+(favored?'starred':'')} label={favored?'取消收藏':'收藏公式'} icon={Star} onClick={onFavorite} aria-pressed={favored}/>
      </div>
      <h2>{displayId(item)}</h2>
      <div className="case-subtitle">{item.name}{item.nickname && item.nickname!==item.name && item.stage!=='PLL' && <><i/> <span lang="en">{item.nickname}</span></>}</div>
      {item.stage==='PLL' && <CaseDiagram item={item} facelets={start} compact={false}/>}
      <div className="notation-label"><span><Layers3 size={14}/>转动公式</span><button onClick={copy} title="复制公式" aria-label="复制公式">{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'已复制':copyError?'复制失败':''}</button></div>
      <TokenRow p={p}/>
      <PlaybackControls p={p}/>
    </div>
  </section>;
}
