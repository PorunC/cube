import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, ImagePlus, ScanLine, X } from 'lucide-react';
import { FACE_NAMES } from './diagrams.jsx';

// Each face is framed in the same orientation as its facelet array.
const captureOrder = ['F', 'R', 'B', 'L', 'U', 'D'];
const upperNeighbor = { F: '上面', R: '上面', B: '上面', L: '上面', U: '后面', D: '前面' };
const standard = { U: [245, 218, 28], R: [28, 92, 210], F: [205, 34, 38], D: [230, 230, 224], L: [26, 155, 76], B: [245, 116, 18] };
const faceIds = Object.keys(standard);

// Lab chromaticity helps color matching tolerate shadows between faces.
function lab(rgb) {
  const [r, g, b] = rgb.map(value => {
    const n = value / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  const convert = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const x = convert((0.41246 * r + 0.35758 * g + 0.18044 * b) / 0.95047);
  const y = convert(0.21267 * r + 0.71515 * g + 0.07218 * b);
  const z = convert((0.01933 * r + 0.11919 * g + 0.95030 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const targets = Object.fromEntries(Object.entries(standard).map(([face, rgb]) => [face, lab(rgb)]));
const distance = (a, b) => 0.32 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const nearest = (color, palette) => faceIds.reduce((best, face) => distance(color, palette[face]) < distance(color, palette[best]) ? face : best);

function decodeCaptures(samples) {
  const centers = faceIds.map(face => samples[face][4]);
  if (centers.some((center, i) => centers.slice(i + 1).some(other => distance(center, other) < 40))) {
    throw new Error('两个面的中心色过于接近，请检查是否重复采集，或在明亮处重拍。');
  }
  // Assign all six centers together so one dimly lit face cannot duplicate a color.
  let best = { total: Infinity, assignment: [] };
  function fit(assignment, total) {
    if (total >= best.total) return;
    if (assignment.length === 6) { best = { total, assignment }; return; }
    const center = centers[assignment.length];
    for (const face of faceIds) {
      if (!assignment.includes(face)) fit([...assignment, face], total + distance(center, targets[face]));
    }
  }
  fit([], 0);
  const measured = Object.fromEntries(best.assignment.map((face, i) => [face, centers[i]]));
  return faceIds.map((face, idx) => samples[face].map((color, cell) =>
    cell === 4 ? best.assignment[idx] : nearest(color, measured)).join('')).join('');
}

function sampleFace(media) {
  const width = media.videoWidth || media.naturalWidth;
  const height = media.videoHeight || media.naturalHeight;
  if (!width || !height) throw new Error('请等待图像加载完成');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 300;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const side = Math.min(width, height);
  context.drawImage(media, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 300, 300);
  return Array.from({ length: 9 }, (_, index) => {
    const cx = 54 + (index % 3 + 0.5) * 64;
    const cy = 54 + (Math.floor(index / 3) + 0.5) * 64;
    const data = context.getImageData(cx - 5, cy - 5, 11, 11).data;
    const channels = [[], [], []];
    for (let k = 0; k < data.length; k += 4) channels.forEach((values, c) => values.push(data[k + c]));
    const median = channels.map(values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);
    return lab(median);
  });
}

export default function CubeScanner({ onClose, onApply }) {
  const [index, setIndex] = useState(0);
  const [samples, setSamples] = useState({});
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [photoReady, setPhotoReady] = useState(false);
  const video = useRef(null);
  const img = useRef(null);
  const file = useRef(null);
  const dialog = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const face = captureOrder[index];
  useEffect(() => {
    let disposed = false;
    let stream;
    const previous = document.activeElement;
    dialog.current.focus();
    function key(e) {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const items = dialog.current?.querySelectorAll('button:not(:disabled)');
      if (!items?.length) return;
      if (e.shiftKey && (document.activeElement === items[0] || document.activeElement === dialog.current)) {
        e.preventDefault(); items[items.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
        e.preventDefault(); items[0].focus();
      }
    }
    window.addEventListener('keydown', key);
    async function connect() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (disposed) { stream.getTracks().forEach(track => track.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
      } catch {
        if (!disposed) setError('摄像头不可用，可选择一张正对该面的照片。');
      }
    }
    connect();
    return () => {
      disposed = true;
      stream?.getTracks().forEach(track => track.stop());
      window.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  function capture() {
    try {
      const next = { ...samples, [face]: sampleFace(photo ? img.current : video.current) };
      if (index === 5) { onApply(decodeCaptures(next)); return; }
      setSamples(next);
      setIndex(index + 1);
      setPhoto('');
      setPhotoReady(false);
      setError('');
    } catch (e) { setError(e.message); }
  }
  return <div className="solver-modal-backdrop" onClick={onClose}>
    <section className="solver-scanner" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="scanner-title" tabIndex="-1" onClick={e => e.stopPropagation()}>
      <header><h2 id="scanner-title"><ScanLine size={20}/>扫描魔方</h2><button type="button" className="icon-button" aria-label="关闭扫描" onClick={onClose}><X size={18}/></button></header>
      <div className="scan-face-heading"><strong>{FACE_NAMES[face]} <b>{face}</b></strong><span>{index + 1} / 6</span></div>
      <p>让{FACE_NAMES[face]}正对镜头，与九宫格对齐，{upperNeighbor[face]}朝上。</p>
      <div className="scanner-camera">
        <video ref={video} autoPlay playsInline muted onLoadedData={() => setCameraReady(true)} style={{ visibility: photo ? 'hidden' : undefined }}/>
        {photo && <img ref={img} src={photo} alt="待识别的魔方面" onLoad={() => setPhotoReady(true)} onError={() => {setPhotoReady(false);setError('图像读取失败，请重新选择照片');}}/>}
        <div className="scan-grid">{Array.from({ length: 9 }, (_, i) => <i key={i}/>)}</div>
      </div>
      <div className="scan-faces">{captureOrder.map((f, i) => <span key={f} aria-current={index === i ? 'step' : undefined}>{samples[f] ? <Check size={12}/> : null}{f}</span>)}</div>
      {error && <p role="status" className="scan-warning">{error}</p>}
      <input ref={file} type="file" accept="image/*" hidden onChange={e => {
        const image = e.target.files?.[0]; if (!image) return;
        setError(''); setPhotoReady(false); setPhoto(URL.createObjectURL(image)); e.target.value = '';
      }}/>
      <div className="scan-actions">
        <button className="command" type="button" disabled={!index} title="重拍上一面" aria-label="重拍上一面" onClick={() => { setIndex(index - 1); setPhoto(''); setPhotoReady(false); }}><ChevronLeft size={16}/></button>
        <button className="command" type="button" onClick={() => file.current.click()}><ImagePlus size={15}/>选择照片</button>
        <button className="command primary" type="button" disabled={photo ? !photoReady : !cameraReady} onClick={capture}><Camera size={15}/>{index === 5 ? '完成扫描' : '采集此面'}</button>
      </div>
    </section>
  </div>;
}
