import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Check, Minimize2, Play, Square, Timer } from 'lucide-react';
import './solve-timer.css';

const labels = { ready: '准备就绪', armed: '松开即开始', running: '计时中', stopped: '已停止' };
const interactive = 'button, a[href], summary, [tabindex], [role="button"], [role="link"], [role="tab"], [role="menuitem"]';
const editable = 'input, textarea, select, [role="textbox"], [role="slider"], [role="spinbutton"], [role="combobox"]';

function formatTime(hundredths) {
  const minutes = Math.floor(hundredths / 6000);
  const seconds = String(Math.floor(hundredths / 100) % 60).padStart(2, '0');
  return minutes + ':' + seconds + '.' + String(hundredths % 100).padStart(2, '0');
}

function acceptsSpace(e) {
  if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
  if (document.querySelector('dialog[open], [aria-modal="true"]')) return false;
  const target = e.target;
  if (!(target instanceof Element)) return true;
  if (target.isContentEditable || target.closest(editable + ', [role="dialog"]')) return false;
  const control = target.closest(interactive);
  return !control || control.matches('[data-timer-space]');
}

const orbit = <div className="timer-orbit" aria-hidden="true">
  <svg className="timer-dial" viewBox="0 0 200 200" fill="none">
    <circle className="timer-dial-track" cx="100" cy="100" r="94"/>
    {Array.from({length:60}, (_,i)=><line key={i} className={'timer-dial-tick'+(i%5===0?' is-major':'')}
      x1="100" x2="100" y1={i%5===0?19:16} y2="11" transform={'rotate('+i*6+' 100 100)'}/>)}
    <circle className="timer-dial-sweep" cx="100" cy="100" r="94" pathLength="60" transform="rotate(-90 100 100)"/>
  </svg>
</div>;

// A practice round may be replaced while its stop key is still down.
let awaitingStopRelease = false;

export function SolveTimer({ onRoundComplete }) {
  const [phase,setPhase] = useState('ready');
  const [expanded,setExpanded] = useState(false);
  const [hundredths,setHundredths] = useState(0);
  const card = useRef(null);
  const stage = useRef(null);
  const returnFocus = useRef(null);
  const held = useRef(null);
  const started = useRef(null);
  const finished = useRef(null);
  const reported = useRef(false);
  const complete = useRef(onRoundComplete);
  complete.current = onRoundComplete;
  const origin = useRef(null);

  const arm = useCallback(source => {
    if (started.current !== null || held.current !== null) return;
    held.current = source;
    setPhase('armed');
  }, []);

  const disarm = useCallback(() => {
    if (held.current === null) return;
    held.current = null;
    setPhase('ready');
  }, []);

  const start = useCallback(source => {
    if (held.current !== source || started.current !== null) return;
    held.current = null;
    started.current = performance.now();
    const rect = card.current.getBoundingClientRect();
    origin.current = {'--timer-origin-x':rect.left+rect.width/2+'px','--timer-origin-y':rect.top+rect.height/2+'px'};
    returnFocus.current = document.activeElement;
    flushSync(()=>{setPhase('running');setExpanded(true);});
    stage.current.focus({preventScroll:true});
  }, []);

  const stop = useCallback(() => {
    if (started.current === null || finished.current !== null) return;
    finished.current = Math.floor((performance.now()-started.current)/10);
    setHundredths(finished.current);
    setPhase('stopped');
  }, []);

  const close = useCallback(() => {
    stop();
    setExpanded(false);
  }, [stop]);

  useEffect(()=>{
    if (phase !== 'running') return;
    let frame;
    function tick() {
      if (finished.current !== null) return;
      setHundredths(Math.floor((performance.now()-started.current)/10));
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[phase]);

  useEffect(()=>{
    if (!expanded || phase !== 'stopped') return;
    const timeout=setTimeout(close,700);
    return ()=>clearTimeout(timeout);
  },[expanded,phase,close]);

  useEffect(()=>{
    if (!expanded) return;
    const root=document.getElementById('root');
    const previousInert=root.inert;
    const overflow=document.body.style.overflow;
    root.inert=true;
    document.body.style.overflow='hidden';
    return ()=>{
      root.inert=previousInert;
      document.body.style.overflow=overflow;
      if (returnFocus.current?.isConnected) returnFocus.current.focus({preventScroll:true});
    };
  },[expanded]);

  useEffect(()=>{
    if (expanded || finished.current === null || reported.current) return;
    reported.current = true;
    complete.current?.(formatTime(finished.current));
  },[expanded]);

  useEffect(()=>{
    let spaceDown=false;
    let pressedOn=null;
    const isSpace=e=>e.code==='Space' || e.key===' ';
    const consume=e=>{e.preventDefault();e.stopImmediatePropagation();};
    function down(e) {
      if (e.key==='Escape') {
        if (stage.current) {consume(e);close();}
        else if (held.current!==null) {consume(e);disarm();}
        return;
      }
      if (!isSpace(e)) return;
      if (awaitingStopRelease && e.repeat) {consume(e);return;}
      if (!e.repeat) awaitingStopRelease=false;
      if (spaceDown || e.repeat) {if (spaceDown || stage.current) consume(e);return;}
      if (!stage.current && !acceptsSpace(e)) return;
      consume(e);
      spaceDown=true;
      if (stage.current) {awaitingStopRelease=true;stop();}
      else {pressedOn=e.target;arm('space');}
    }
    function up(e) {
      if (!isSpace(e) || (!spaceDown && !awaitingStopRelease)) return;
      const canStart = held.current==='space' && !document.hidden &&
        e.target===pressedOn && acceptsSpace(e);
      consume(e);
      awaitingStopRelease=false;
      spaceDown=false;
      if (held.current==='space') {
        if (!canStart) disarm();
        else start('space');
      }
    }
    const onBlur=()=>{spaceDown=false;disarm();};
    const onHidden=()=>{if(document.hidden)onBlur();};
    window.addEventListener('keydown',down,true);
    window.addEventListener('keyup',up,true);
    window.addEventListener('blur',onBlur);
    document.addEventListener('visibilitychange',onHidden);
    return ()=>{
      window.removeEventListener('keydown',down,true);
      window.removeEventListener('keyup',up,true);
      window.removeEventListener('blur',onBlur);
      document.removeEventListener('visibilitychange',onHidden);
    };
  },[arm,disarm,start,stop,close]);

  const time=formatTime(hundredths);
  const done=phase==='stopped';
  function pointerDown(e) {
    if (!e.isPrimary || e.button!==0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arm(e.pointerId);
  }
  const cancelPointer=e=>{if(held.current===e.pointerId)disarm();};
  return <>
    <section ref={card} className="solve-timer" data-phase={phase} aria-label="复原计时器">
      <div className="solve-timer-info">
        <div className="solve-timer-label"><Timer size={15}/><h3>复原计时</h3></div>
        <span className="solve-timer-state" role="status">{labels[phase]}{done && <span className="solve-timer-sr">，用时 {time}</span>}</span>
      </div>
      <span className="solve-timer-time" role="timer" aria-label="复原用时" aria-live="off">{time}</span>
      <div className="solve-timer-control">
        <button type="button" className="command" data-timer-space disabled={done} onPointerDown={pointerDown}
          onPointerUp={e=>start(e.pointerId)} onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer}
          onClick={e=>{if(e.detail===0 && started.current===null && held.current===null){arm('activate');start('activate');}}}>
          {done?<Check size={14}/>:<Play size={14}/>}
          {done?'计时结束':phase==='armed'?'松开开始':'按住准备'}
        </button>
        {!done && <small className="solve-timer-hint">按住空格，松开开始</small>}
      </div>
    </section>
    {expanded && createPortal(<div ref={stage} className="timer-stage" data-phase={phase} style={origin.current}
      role="dialog" aria-modal="true" aria-label="全屏复原计时" tabIndex={-1}>
      <div className="timer-stage-header">
        <span className="timer-stage-title"><Timer size={19}/>复原计时</span>
        <button type="button" className="timer-stage-exit" onClick={close}><Minimize2 size={16}/>{done?'返回':'停止并返回'}</button>
      </div>
      <div className="timer-stage-body">
        {orbit}
        <div className="timer-stage-readout">
          <div className="timer-stage-status" role="status"><i/>{done?'本次用时':'计时中'}</div>
          <div className="timer-stage-time" role="timer" aria-label="复原用时" aria-live="off">
            <span className="timer-whole">{time.slice(0,-3)}</span><span className="timer-fraction">{time.slice(-3)}</span>
          </div>
          <div className="timer-stage-hint">{done?'计时结束':<>按 <kbd>空格</kbd> 停止计时</>}</div>
          <button type="button" className="timer-stage-action" onPointerDown={e=>{if(e.isPrimary && e.button===0)stop();}}
            onClick={stop} disabled={done}>{done?<Check size={15}/>:<Square size={14}/>} {done?'已停止':'停止计时'}</button>
        </div>
      </div>
    </div>,document.body)}
  </>;
}
