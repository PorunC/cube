import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Box, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Gamepad2, GraduationCap, Grid2X2, House, Keyboard, Layers3, LibraryBig, ListFilter, Menu, PanelLeftClose, Search, Star, X } from 'lucide-react';
import { algorithms } from './algorithms.js';
import { SOLVED, applyAlgorithm, invertAlgorithm } from './cube.js';
import { CaseDiagram, IsoCube, STAGES } from './diagrams.jsx';
import { CasePlayer, displayId, IconButton } from './player.jsx';
import Practice from './Practice.jsx';
import Solver from './Solver.jsx';

const INITIAL = 'oll-27';
const startOf = Object.fromEntries(algorithms.map(a=>[a.id,applyAlgorithm(SOLVED,invertAlgorithm(a.alg))]));
const counts = Object.fromEntries(STAGES.map(s=>[s.key,algorithms.filter(a=>a.stage===s.key).length]));
const recommended = [27,26,21,22,23,24,25];
const stageDescription = {
  Cross:'底层十字 · 将四个底棱归位，并对齐侧面中心色。',
  F2L:'前两层 · 将角块与棱块配对，一起送入对应槽位。',
  OLL:'顶层定向 · 将顶面色块调整为同一颜色。',
  PLL:'顶层排列 · 交换顶层块的位置，完成还原。',
};
const items = [...algorithms].sort((a,b)=>{
  if (a.stage!=='OLL' || b.stage!=='OLL') return 0;
  const rank=n=>recommended.includes(n)?recommended.indexOf(n):10+n;
  return rank(a.number)-rank(b.number);
});
const navigation = [
  {id:'studio',label:'公式工作台',icon:Layers3},
  {id:'solver',label:'魔方求解器',icon:Box},
  {id:'practice',label:'自由练习',icon:Gamepad2},
  {id:'favorites',label:'我的收藏',icon:Star},
];
const referencePages = [
  {id:'notation',label:'转动记号',icon:BookOpen},
  {id:'sources',label:'参考资料',icon:LibraryBig},
];
function readSaved(key) {
  try {
    const value=JSON.parse(localStorage.getItem('cubelab.'+key)||'[]');
    return Array.isArray(value)?value.filter(id=>algorithms.some(a=>a.id===id)):[];
  } catch {return [];}
}
function useSaved(key) {
  const [value,setValue]=useState(()=>readSaved(key));
  useEffect(()=>{try{localStorage.setItem('cubelab.'+key,JSON.stringify(value));}catch{}},[value,key]);
  return [value,setValue];
}
function Logo() {
  return <div className="brand"><span className="brand-mark"><svg viewBox="0 0 35 38" width="30" height="32" aria-hidden="true"><g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9"><path d="m17.5 2.8 14 7.8v16.2l-14 8-14-8V10.6z M3.5 10.6l14 8.3 14-8.3 M17.5 18.9v15.9"/><path d="m10.5 6.8 14 8v8.1l-7 4-7-4v-8.2"/></g></svg></span><strong>Cube<span>Lab</span></strong></div>;
}
function Sidebar({page,navigate,showModal,favorites,done,mobile,close}) {
  const link=(item,action,selected=false,trailing=null)=><button key={item.id} className={'nav-link '+(selected?'active':'')} title={item.label} aria-label={item.label} aria-current={selected?'page':undefined} onClick={action}><item.icon size={18} strokeWidth={1.7}/><span>{item.label}</span>{trailing}</button>;
  return <>
    {mobile&&<div onClick={close} className="mobile-shade"/>}
    <aside className={'sidebar '+(mobile?'drawer-open':'')}>
      <div className="brand-line"><Logo/><IconButton icon={PanelLeftClose} label="关闭导航" className="drawer-close" onClick={close}/></div>
      <nav><div className="nav-group-label">学习空间</div>
        {navigation.slice(0,3).map(n=>link(n,()=>navigate(n.id),page===n.id))}
        {link(navigation[3],()=>navigate('favorites'),page==='favorites',favorites.length>0?<small>{favorites.length}</small>:null)}
        <div className="nav-divider"/><div className="nav-group-label">学习资源</div>
        {referencePages.map(n=>link(n,()=>showModal(n.id)))}
      </nav>
      <div className="sidebar-bottom">
        <div className="study-heading"><GraduationCap size={17}/><span>学习进度</span></div>
        <div className="study-bar"><i style={{width:100*done.length/algorithms.length+'%'}}/></div>
        <div className="study-count">已演示 <b>{done.length}</b><span>/ {algorithms.length}</span></div>
        <div className="local-workspace"><i/>本地工作区</div>
      </div>
    </aside>
  </>;
}
function StageTabs({stage,change}) {
  return <div className="stage-tabs" role="tablist" aria-label="CFOP 阶段">{STAGES.map(s=>
    <button role="tab" aria-selected={stage===s.key} className={'stage '+(stage===s.key?'active':'')} key={s.key} onClick={()=>change(s.key)}>
      <span className="stage-glyph"><IsoCube stage={s.key} size={35}/></span>
      <span className="stage-names"><strong>{s.key==='Cross'?'Cross':s.key}</strong><small>{s.label}</small></span>
      <span className="stage-count">{counts[s.key]}</span>
    </button>)}</div>;
}
const size=8;
function Library({stage,selected,choose,favoriteOnly,favorites,toggleFavorite,done}) {
  const [query,setQuery]=useState('');
  const [group,setGroup]=useState('');
  const [page,setPage]=useState(1);
  const base=items.filter(i=>favoriteOnly?favorites.includes(i.id):i.stage===stage);
  const groups=[...new Set(base.map(i=>i.group))];
  const filtered=base.filter(i=>(!group || i.group===group) && [i.id,displayId(i),i.name,i.nickname,i.group,i.alg].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const pages=Math.max(1,Math.ceil(filtered.length/size));
  const current=Math.min(page,pages);
  const visible=filtered.slice((current-1)*size,current*size);
  return <section className="library" aria-label={favoriteOnly?'收藏列表':'公式库'}>
    <div className="library-bar">
      <div className="section-title"><span className="section-cue"/><h2>{favoriteOnly?'收藏列表':'公式库'}</h2><span className="number-badge">{base.length}</span></div>
      <div className="library-tools">
        <label className="search-field"><Search size={15}/><input type="search" placeholder="搜索公式…" aria-label="搜索公式" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
        <label className="filter-select"><ListFilter size={15}/><select aria-label="按分组筛选" value={group} onChange={e=>{setGroup(e.target.value);setPage(1);}}><option value="">全部分组</option>{groups.map(g=><option key={g}>{g}</option>)}</select><ChevronDown size={12}/></label>
      </div>
    </div>
    <div className="case-grid">{visible.map(a=>{
      const active=selected===a.id && !favoriteOnly;
      return <div key={a.id} className={'case-card '+(active?'active':'')}><button className="case-select" onClick={()=>choose(a)} aria-label={'选择 '+displayId(a)+' '+a.name} aria-pressed={active}>
        <div className={'diagram'+(a.stage==='PLL'?' diagram-pll':'')}><CaseDiagram item={a} facelets={startOf[a.id]}/></div>
        <div className="case-text"><strong>{displayId(a)}</strong><span>{a.name}</span></div>
      </button>
      <button className={'card-star '+(favorites.includes(a.id)?'starred':'')} title={favorites.includes(a.id)?'取消收藏':'收藏公式'} aria-label={(favorites.includes(a.id)?'取消收藏 ':'收藏 ')+displayId(a)} onClick={()=>toggleFavorite(a.id)}><Star size={13}/></button>
      {done.includes(a.id)&&<Check className="case-complete" size={11} aria-label="已演示"/>}
      </div>;
    })}</div>
    {!visible.length && <div className="empty-state">{favoriteOnly&&!base.length?<Star size={28}/>:<Search size={26}/>}<strong>{favoriteOnly&&!base.length?'还没有收藏的公式':'没有匹配的公式'}</strong><p>{favoriteOnly&&!base.length?'收藏后可以在这里集中复习。':'试试其他公式名称或分组。'}</p></div>}
    {!!visible.length&&<div className="pagination"><span>显示 {(current-1)*size+1}–{Math.min(current*size,filtered.length)} 项，共 {filtered.length} 项</span>
      <div><IconButton icon={ChevronLeft} label="上一页" onClick={()=>setPage(current-1)} disabled={current<=1}/><span>{current} / {pages}</span><IconButton icon={ChevronRight} label="下一页" onClick={()=>setPage(current+1)} disabled={current>=pages}/></div>
    </div>}
  </section>;
}
const sources=[
  ['Cube Academy','OLL 顶层定向公式','https://www.cube.academy/oll-algs'],
  ['Cube Academy','PLL 顶层排列公式','https://www.cube.academy/pll-algs'],
  ['J Perm','CFOP 分类与公式','https://jperm.net/'],
  ['SpeedCubeDB','F2L 案例编号与公式','https://speedcubedb.com/a/3x3/F2L'],
  ['Rubik’s Cube Solver','三维配色与求解交互','https://rubiks-cube-solver.com/zh/'],
];
function InfoModal({type,close}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const el=dialog.current,previous=document.activeElement;
    el.showModal();
    return ()=>{el.close();previous?.focus?.();};
  },[]);
  const title=type==='sources'?'参考资料':type==='shortcuts'?'快捷键':'转动记号';
  return <dialog ref={dialog} aria-modal="true" className="info-dialog" aria-labelledby="dialog-title" onCancel={close} onClick={e=>{if(e.target===dialog.current)close();}}>
    <div className="dialog-content"><header><h2 id="dialog-title">{title}</h2><IconButton icon={X} label="关闭" onClick={close}/></header>
      {type==='sources'? sources.map(([site,label,href])=><a key={href} className="source-link" href={href} target="_blank" rel="noreferrer"><span><b>{site}</b><small>{label}</small></span><ArrowUpRight size={16}/></a>) :
        type==='shortcuts'?<div className="notation-table">{[['Space','随机打乱后，按住准备，松开开始计时'],['Space','全屏计时中，按下停止'],['Space','公式回放时，播放 / 暂停'],['←','上一步'],['→','下一步'],['Esc','退出当前视图（计时中会停表）']].map(([k,v])=><div key={v}><kbd>{k}</kbd><span>{v}</span></div>)}</div>:
        <><p>正对要转动的那一面观察方向。</p><div className="notation-table">{[['R / L','右面 / 左面'],['U / D','上面 / 底面'],['F / B','前面 / 后面'],['R','右面顺时针转 90°'],['R′','右面逆时针转 90°'],['R2','右面转 180°'],['r / Rw','右侧两层一起转'],['M / E / S','中层，分别与 L、D、F 同向'],['x / y / z','整颗魔方，分别与 R、U、F 同向']].map(([k,v])=><div key={k}><kbd>{k}</kbd><span>{v}</span></div>)}</div></>}
    </div>
  </dialog>;
}
const currentPage = () => navigation.find(item => '#' + item.id === window.location.hash)?.id || 'studio';
export default function App() {
  const [page,setPage]=useState(currentPage);
  const [selected,setSelected]=useState(INITIAL);
  const [modal,setModal]=useState('');
  const [mobile,setMobile]=useState(false);
  const [favorites,setFavorites]=useSaved('favorites');
  const [done,setDone]=useSaved('completed');
  const item=algorithms.find(a=>a.id===selected);
  const pageLabel=navigation.find(n=>n.id===page)?.label;
  const playerAnchor=useRef(null);
  useEffect(()=>{
    const follow=()=>{setPage(currentPage());setMobile(false);window.scrollTo({top:0});};
    window.addEventListener('hashchange',follow);
    return ()=>window.removeEventListener('hashchange',follow);
  },[]);
  function navigate(id) {window.location.hash=id;setPage(id);setMobile(false);window.scrollTo({top:0});}
  function choose(a) {
    setSelected(a.id);
    if(page==='favorites')navigate('studio');
    else if (playerAnchor.current && playerAnchor.current.getBoundingClientRect().top < -100) playerAnchor.current.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function toggleFavorite(id) {setFavorites(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  const showModal=value=>{setMobile(false);setModal(value);};
  return <div className="app">
    <Sidebar page={page} navigate={navigate} showModal={showModal} favorites={favorites} done={done} mobile={mobile} close={()=>setMobile(false)}/>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumbs"><IconButton className="hamburger" icon={Menu} label="打开导航" onClick={()=>setMobile(true)}/><House size={15}/><span>学习空间</span><ChevronRight size={13}/><strong>{pageLabel}</strong></div>
        <div className="top-actions">{page==='practice' && <IconButton icon={Keyboard} label="快捷键" onClick={()=>showModal('shortcuts')}/>}<span className="cube-type"><Grid2X2 size={14}/>三阶魔方 <b>3×3×3</b></span><i/><IconButton icon={CircleHelp} label="转动记号帮助" onClick={()=>showModal('notation')}/></div>
      </header>
      <main>
        {page==='practice' ? <h1 className="visually-hidden">自由练习</h1> : <div className="page-heading"><div><h1>{page==='studio'?'CFOP 公式工作台':pageLabel}</h1><p>{page==='studio'?stageDescription[item.stage]:page==='solver'?'录入当前配色，查看逐步还原过程。':'已收藏的公式与案例'}</p></div>
          <button className="shortcut-button" onClick={()=>showModal('shortcuts')}><Keyboard size={16}/>快捷键</button></div>}
        {page==='studio'&&<>
          <StageTabs stage={item.stage} change={stage=>{if(stage!==item.stage)setSelected((stage==='OLL'?algorithms.find(a=>a.id===INITIAL):algorithms.find(a=>a.stage===stage)).id);}}/>
          <div ref={playerAnchor}><CasePlayer key={selected} item={item} start={startOf[selected]} favored={favorites.includes(selected)} onFavorite={()=>toggleFavorite(selected)} onFinish={()=>setDone(old=>old.includes(selected)?old:[...old,selected])}/></div>
          <Library key={item.stage} stage={item.stage} selected={selected} choose={choose} favorites={favorites} toggleFavorite={toggleFavorite} done={done}/>
        </>}
        {page==='favorites'&&<Library favoriteOnly choose={choose} favorites={favorites} toggleFavorite={toggleFavorite} done={done}/>}
        {page==='solver'&&<Solver/>}
        {page==='practice'&&<Practice/>}
      </main>
    </div>
    {modal&&<InfoModal type={modal} close={()=>setModal('')}/>}
  </div>;
}
