import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Clock3, CornerDownLeft, History, Layers3, Play, Redo2, RotateCcw, RotateCw, Route, Shuffle, Undo2 } from 'lucide-react';
import { SOLVED, applyMove, invertMove, parseAlgorithm, scramble } from './cube.js';
import { COLORS, FACE_NAMES, FACES } from './diagrams.jsx';
import { IconButton, PlaybackControls, TokenRow, Viewport, pretty, usePlayer } from './player.jsx';
import { PracticeSolvePanel } from './Solver.jsx';
import { ScrambleFormula } from './ScrambleFormula.jsx';
import { SolveTimer } from './SolveTimer.jsx';
import './practice.css';

const modes = [
  ['', '顺时针', RotateCw],
  ["'", '逆时针', RotateCcw],
  ['2', '180°', CornerDownLeft],
];

function appendTurns(timeline, tokens, animate, shuffleBatch, fromSolved = false) {
  const frames = timeline.frames.slice(0, timeline.target + 1);
  if (fromSolved && frames.at(-1).facelets !== SOLVED) {
    frames.push({ facelets: SOLVED, label: '复原' });
  }
  for (const token of tokens) {
    frames.push({ facelets: applyMove(frames.at(-1).facelets, token), token, shuffleBatch });
  }
  const target = frames.length - 1;
  return { frames, target, index: animate ? timeline.index : target };
}

function shuffleRecords(frames, index) {
  const records = [];
  let lastSolved = 0;
  for (let i = 1; i <= index; i++) {
    const frame = frames[i];
    if (frame.shuffleBatch) {
      const prior = records.at(-1);
      if (prior?.tokens === frame.shuffleBatch) {
        prior.end = i;
      } else {
        records.push({ tokens: frame.shuffleBatch, start: i - 1, end: i, lastSolved });
      }
    }
    if (frame.facelets === SOLVED) lastSolved = i;
  }
  return records;
}

function RecordedShuffle({ record, frames, heading, featured = false }) {
  const [showReplay, setShowReplay] = useState(false);
  const { tokens, start, end, lastSolved } = record;
  const fromSolved = frames[start].facelets === SOLVED;
  const count = end - start;
  const origin = '起点 · ' + (fromSolved ? '标准复原局面' : '打乱前局面');
  const progress = count < tokens.length ? ' · 已采用前 ' + count + ' / ' + tokens.length + ' 步' : '';
  return <div className={featured ? 'practice-featured-shuffle' : 'practice-shuffle-entry'}>
    <ScrambleFormula tokens={tokens} label={heading + '公式'} origin={origin + progress}/>
    {!fromSolved && <details className="practice-replay" onToggle={e => setShowReplay(e.currentTarget.open)}>
      <summary>从标准复原局面重现</summary>
      {showReplay && <ScrambleFormula label="完整复现公式" tokens={[
        ...frames.slice(lastSolved + 1, start + 1).map(frame => frame.token), ...tokens,
      ]}/>}
    </details>}
  </div>;
}

function FormulaPlayer({ start, tokens, onReturn }) {
  const p = usePlayer(start, tokens);
  useEffect(() => { p.toggle(); }, []);
  const selectedStep = p.motion?.to ?? p.step;
  return <>
    <Viewport facelets={p.facelets} motion={p.motion} player={p}/>
    <div className="tool-detail practice-detail">
      <button className="practice-back" onClick={() => onReturn(tokens.slice(0, selectedStep))}>
        <ArrowLeft size={15}/>继续手动练习
      </button>
      <h2>自定义公式</h2>
      <div className="notation-label"><span><Layers3 size={14}/>转动公式</span></div>
      <div className="practice-sequence"><TokenRow p={p}/></div>
      <PlaybackControls p={p}/>
    </div>
  </>;
}

export default function Practice() {
  const [timeline, setTimeline] = useState(() => {
    const tokens = scramble();
    const solved = { frames: [{ facelets: SOLVED }], index: 0, target: 0 };
    return appendTurns(solved, tokens, false, tokens);
  });
  const [suffix, setSuffix] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [formula, setFormula] = useState(null);
  const [solveMode, setSolveMode] = useState(null);
  const [timerRound, setTimerRound] = useState(1);
  const [lastTime, setLastTime] = useState(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const { frames, index, target } = timeline;
  const shuffles = useMemo(() => shuffleRecords(frames, index), [frames, index]);
  const lastShuffle = shuffles.at(-1);
  const facelets = frames[index].facelets;
  const direction = Math.sign(target - index);
  const movingToken = direction > 0 ? frames[index + 1].token : direction < 0 ? frames[index].token : null;
  const motion = useMemo(() => movingToken ? {
    token: direction > 0 ? movingToken : invertMove(movingToken),
    id: (index + 1) * direction,
    duration: movingToken.endsWith('2') ? 425 : 315,
  } : null, [direction, index, movingToken]);

  // The target can move further ahead while the current layer is turning.
  useEffect(() => {
    if (!direction) return;
    const timer = setTimeout(() => setTimeline(current => ({
      ...current, index: current.index + direction,
    })), motion ? motion.duration + 20 : 0);
    return () => clearTimeout(timer);
  }, [direction, index, motion]);

  function turn(face) {
    const token = face + suffix;
    setTimeline(current => appendTurns(current, [token], true));
  }
  function shuffle() {
    const tokens = scramble();
    setTimeline(current => appendTurns(current, tokens, false, tokens));
    setTimerRound(round => round + 1);
  }
  function nextTimedRound(time) {
    const tokens = scramble();
    setLastTime(time);
    setTimeline(current => appendTurns(current, tokens, false, tokens, true));
    setTimerRound(round => round + 1);
  }
  function reset() {
    setTimerRound(0);
    setTimeline(current => {
      const history = current.frames.slice(0, current.index + 1);
      history.push({ facelets: SOLVED, label: '复原' });
      return { frames: history, index: history.length - 1, target: history.length - 1 };
    });
  }
  function openFormula(e) {
    e.preventDefault();
    if (direction) return;
    try {
      const tokens = parseAlgorithm(draft);
      if (!tokens.length) throw new Error('请输入公式');
      setError('');
      setTimerRound(0);
      setFormula({ start: facelets, tokens });
    } catch (cause) {
      setError(cause.message);
    }
  }
  function returnToManual(tokens) {
    if (tokens.length) setTimeline(current => appendTurns(current, tokens, false));
    setFormula(null);
    setSolveMode(null);
  }
  function openSolver(mode) {
    setTimerRound(0);
    setSolveMode(mode);
  }
  const recent = frames.slice(Math.max(1, index - 11), index + 1);
  if (solveMode) return <PracticeSolvePanel facelets={facelets} initialMode={solveMode}
    onReturn={returnToManual} onCancel={() => setSolveMode(null)}/>;
  if (formula) return <section className="workbench practice-workbench" aria-label="自定义公式演示">
    <FormulaPlayer {...formula} onReturn={returnToManual}/>
  </section>;
  return <div className="practice-studio">
    {lastShuffle && <div className="practice-round-head">
      <RecordedShuffle featured key={lastShuffle.start} record={lastShuffle} frames={frames}
        heading={lastShuffle.end === index && lastShuffle.end - lastShuffle.start === lastShuffle.tokens.length ? '打乱' : '上次打乱'}/>
    </div>}
    <section className="practice-arena" aria-label="自由练习">
        <Viewport facelets={facelets} motion={motion}/>
        <div className="practice-round-footer">
          <div className="practice-timing">
            {timerRound > 0 && <SolveTimer key={timerRound} onRoundComplete={nextTimedRound}/>}
            {lastTime!==null && <div className="practice-previous-result" role="status"><span><Clock3 size={14}/>上次成绩</span><strong>{lastTime}</strong></div>}
          </div>
          <div className="tool-row practice-round-commands">
            <button className="command" data-timer-space disabled={!!direction} onClick={shuffle}><Shuffle size={15}/>随机打乱</button>
            <button className="command" disabled={!!direction || facelets === SOLVED} onClick={reset}><RotateCcw size={15}/>复原</button>
          </div>
        </div>
    </section>
    <section className="practice-controls" aria-label="练习操作">
        <div className="practice-manual">
          <div className="tool-row practice-heading">
            <h2>转动控制</h2>
            <div className="practice-history-controls">
              <IconButton icon={Undo2} label="撤销转动" data-timer-space disabled={!!direction || !index}
                onClick={() => setTimeline(current => ({ ...current, target: current.index - 1 }))}/>
              <IconButton icon={Redo2} label="重做转动" data-timer-space disabled={!!direction || index === frames.length - 1}
                onClick={() => setTimeline(current => ({ ...current, target: current.index + 1 }))}/>
            </div>
          </div>
          <div className="practice-directions" role="group" aria-label="转动方向">
            {modes.map(([value, name, Icon]) =>
              <button key={value} type="button" data-timer-space aria-pressed={value === suffix} onClick={() => setSuffix(value)}>
                <Icon size={14}/>{name}
              </button>)}
          </div>
          <div className="turn-pad practice-pad">
            {[...FACES].map(face => <button key={face} data-timer-space onClick={() => turn(face)} disabled={direction < 0}
              title={FACE_NAMES[face] + ' · ' + pretty(face + suffix)} aria-label={'转动 ' + face + suffix}>
              <i style={{backgroundColor: COLORS[facelets[FACES.indexOf(face) * 9 + 4]]}}/>
              <b>{pretty(face + suffix)}</b><span>{FACE_NAMES[face]}</span>
            </button>)}
          </div>
        </div>
        <div className="practice-extra">
          <h2>局面求解</h2>
          <div className="tool-row practice-commands practice-solvers" role="group" aria-label="求解当前局面">
            <button className="command" disabled={!!direction} onClick={() => openSolver('cfop')}>
              <Layers3 size={15}/>CFOP 求解
            </button>
            <button className="command" disabled={!!direction} onClick={() => openSolver('optimal')}>
              <Route size={15}/>最少步求解
            </button>
          </div>
          <form className="tool-section practice-form" onSubmit={openFormula}>
            <label htmlFor="practice-formula">自定义公式</label>
            <div className="practice-input-row">
              <input id="practice-formula" value={draft} onChange={e => {setDraft(e.target.value); setError('');}}
                placeholder="R U R′ U′" autoComplete="off" spellCheck={false} aria-invalid={!!error}
                aria-describedby={error ? 'practice-error' : undefined}/>
              <button className="command primary" disabled={!!direction || !draft.trim()} type="submit" title="演示公式">
                <Play size={14}/>演示
              </button>
            </div>
            {error && <div className="notice practice-error" role="alert" id="practice-error">{error}</div>}
          </form>
        </div>
    </section>
    {shuffles.length > 1 && <section className="practice-shuffles" aria-label="打乱公式记录">
      <details className="practice-earlier" onToggle={e => setShowEarlier(e.currentTarget.open)}>
        <summary>更早的打乱（{shuffles.length - 1}）</summary>
        {showEarlier && shuffles.slice(0, -1).reverse().map((record, i) =>
          <RecordedShuffle key={record.start} record={record} frames={frames} heading={'第 ' + (shuffles.length - 1 - i) + ' 次打乱'}/>)}
      </details>
    </section>}
    <section className="practice-history" aria-label="转动记录">
      <h3><History size={16}/>转动记录</h3>
      <div className="practice-trail">
        {!recent.length && <span className="practice-empty">暂无转动</span>}
        {index > recent.length && <span className="practice-empty">…</span>}
        {recent.map(({token, label}, i) => <span key={index - recent.length + i} className="practice-trail-token">
          {token ? pretty(token) : label}
        </span>)}
      </div>
    </section>
  </div>;
}
