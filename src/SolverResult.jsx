import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, CornerDownLeft, Flag } from 'lucide-react';
import { algorithms } from './algorithms.js';
import { PlaybackControls, TokenRow, Viewport, usePlayer, displayId, pretty } from './player.jsx';

const cases = new Map(algorithms.map(item => [item.id, item]));
function caseLabel(stage) {
  const item=cases.get(stage.caseId);
  return item ? displayId(item) : '';
}

function StageMoves({stage,tokens,index,jump}) {
  if (stage.end===stage.start) return <span className="stage-skip"><Check size={13}/>此阶段已完成</span>;
  const parts=stage.caseId ? [
    ['准备动作',stage.start,stage.algorithmStart],
    ['公式',stage.algorithmStart,stage.algorithmEnd],
    ['回正握持方向',stage.algorithmEnd,stage.end],
  ].filter(([,a,b])=>b>a) : [['',stage.start,stage.end]];
  return parts.map(([label,from,to])=><div key={from} className="stage-part">
    {parts.length>1 && <span className="stage-part-label">{label}</span>}
    <div className="tokens">{tokens.slice(from,to).map((t,i)=>{
      const n=from+i;
      return <button key={n} title={'第 '+(n+1)+' 步'} aria-label={'第 '+(n+1)+' 步 '+t} className={'token '+(index===n?'current':index>n?'passed':'')} onClick={()=>jump(n)}>{pretty(t)}</button>;
    })}</div>
  </div>);
}

export default function SolverResult({ start, result, mode, onEdit, onApply }) {
  const {tokens,stages}=result;
  const p=usePlayer(start,tokens);
  const index=p.motion ? Math.min(p.step,p.motion.to) : p.step;
  const [picked,setPicked]=useState(null);
  const playerSection=useRef(null);
  const pending=stages.find(s=>index>=s.start && index<s.end);
  const active=picked && picked.start===index && !p.motion && !p.playing ? picked : pending || stages.filter(s=>s.end>s.start).at(-1);
  const cfop=mode==='cfop';
  function selectStage(stage) {
    setPicked(stage);
    p.jump(stage.start);
    const section=playerSection.current;
    if (section && section.querySelector('.viewport').getBoundingClientRect().bottom < 80) {
      section.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  }
  return <>
    <section className="workbench solver-bench solver-result" aria-label="还原解法" ref={playerSection}>
      <Viewport facelets={p.facelets} motion={p.motion} player={p}/>
      <div className="tool-detail solver-detail solution-detail">
        <div className="solver-section-heading"><h2>{cfop?'CFOP 分阶段解法':'最少步解法'}</h2><span className="solver-step-count">{tokens.length} {cfop?'个动作':'步 HTM'}</span></div>
        {cfop && active ? <div className="current-stage">
          <div className="current-stage-heading"><Flag size={15}/><b>{active.title}</b><span>{caseLabel(active)}</span></div>
          <StageMoves stage={active} tokens={tokens} index={index} jump={n=>{p.jump(n);setPicked(null);}}/>
        </div>: <TokenRow p={p}/>}
        <PlaybackControls p={p}/>
        {onApply ? <div className="solution-practice-actions">
          <button className="command" onClick={onEdit}><ArrowLeft size={15}/>返回原局面</button>
          <button className="command primary" disabled={!!p.motion} onClick={()=>onApply(tokens.slice(0,p.step))}><CornerDownLeft size={15}/>从此步继续练习</button>
        </div> : <button className="command solver-reedit" onClick={onEdit}><ArrowLeft size={15}/>返回编辑</button>}
      </div>
    </section>
    {cfop && <section className="solve-stages" aria-label="CFOP 分段步骤">
      <div className="section-title"><span className="section-cue"/><h2>分段步骤</h2></div>
      <ol>{stages.map(stage=>{
        const length=stage.end-stage.start;
        const label=caseLabel(stage);
        return <li key={stage.slot || stage.key}><button className={'solve-stage-row '+(active===stage?'active':'')} onClick={()=>selectStage(stage)} aria-current={active===stage?'step':undefined}>
          <span className={'solve-stage-tag stage-'+stage.key.toLowerCase()}>{stage.key}</span>
          <span className="solve-stage-name">{stage.title.replace('F2L · ','')}{label && <small>{label}</small>}</span>
          <span className="stage-notation">{length ? tokens.slice(stage.start,stage.end).map((token,i)=>{
            const n=i+stage.start;
            const formula=stage.caseId && n>=stage.algorithmStart && n<stage.algorithmEnd;
            return <span key={n} className={formula?'formula-move':''}>{pretty(token)} </span>;
          }) : '已完成'}</span>
          <span className="stage-length">{length ? length+' 个动作':<Check size={14}/>}</span><ChevronRight size={14}/>
        </button></li>;
      })}</ol>
    </section>}
  </>;
}
