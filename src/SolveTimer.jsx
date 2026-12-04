import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Play, Square, Timer } from 'lucide-react';
import './solve-timer.css';

const labels = { ready: '准备就绪', running: '计时中', stopped: '已停止' };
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

export function SolveTimer() {
  const [phase, setPhase] = useState('ready');
  const [hundredths, setHundredths] = useState(0);
  const started = useRef(null);
  const stopped = useRef(false);

  const toggle = useCallback(() => {
    if (stopped.current) return;
    const now = performance.now();
    if (started.current === null) {
      started.current = now;
      setPhase('running');
    } else {
      stopped.current = true;
      setHundredths(Math.floor((now - started.current) / 10));
      setPhase('stopped');
    }
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    let frame;
    function update() {
      if (stopped.current) return;
      setHundredths(Math.floor((performance.now() - started.current) / 10));
      frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useEffect(() => {
    let held = false;
    function consume(e) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    const isSpace = e => e.code === 'Space' || e.key === ' ';
    function down(e) {
      if (!isSpace(e) || (!held && !acceptsSpace(e))) return;
      consume(e);
      if (!held && !e.repeat) toggle();
      held = true;
    }
    function up(e) {
      if (!isSpace(e) || !held) return;
      consume(e);
      held = false;
    }
    const release = () => { held = false; };
    // Capture before playback shortcuts and native button activation.
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', release);
    };
  }, [toggle]);

  const running = phase === 'running', finished = phase === 'stopped';
  const time = formatTime(hundredths);
  return <section className="solve-timer" data-phase={phase} aria-label="复原计时器">
    <div className="solve-timer-info">
      <div className="solve-timer-label"><Timer size={15}/><h3>复原计时</h3></div>
      <span className="solve-timer-state" role="status">
        {labels[phase]}{finished && <span className="solve-timer-sr">，用时 {time}</span>}
      </span>
    </div>
    <span className="solve-timer-time" role="timer" aria-label="复原用时" aria-live="off">{time}</span>
    <div className="solve-timer-control">
      <button type="button" className="command" data-timer-space onClick={toggle} disabled={finished}>
        {finished ? <Check size={14}/> : running ? <Square size={13}/> : <Play size={14}/>}
        {finished ? '计时结束' : running ? '停止计时' : '开始计时'}
      </button>
      {!finished && <small className="solve-timer-hint">也可按空格键</small>}
    </div>
  </section>;
}
