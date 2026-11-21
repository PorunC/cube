import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Shuffle } from 'lucide-react';
import './scramble.css';

export function ScrambleFormula({ tokens, label = '打乱公式', origin }) {
  const formula = (tokens || []).join(' ').replace(/[’‘′ʼ]/g, "'").replace(/²/g, '2');
  const text = useRef(null);
  const [feedback, setFeedback] = useState(null);
  const status = feedback?.formula === formula ? feedback.status : '';

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(formula);
      setFeedback({ formula, status: '已复制' });
    } catch {
      const selection = window.getSelection();
      if (!selection || text.current?.textContent !== formula) return;
      const range = document.createRange();
      range.selectNodeContents(text.current);
      selection.removeAllRanges();
      selection.addRange(range);
      try {
        if (document.execCommand('copy')) {
          selection.removeAllRanges();
          setFeedback({ formula, status: '已复制' });
          return;
        }
      } catch { /* Keep the selected formula available for manual copying. */ }
      setFeedback({ formula, status: '已选中，请手动复制' });
    }
  }

  if (!formula) return null;
  return <section className="scramble-formula" aria-label={label}>
    <div className="scramble-heading">
      <span className="scramble-title"><Shuffle size={14}/>{label}</span>
      {origin && <span className="scramble-origin">{origin}</span>}
      <button type="button" className="scramble-copy" onClick={copy} title={'复制' + label} aria-label={'复制' + label}>
        {status === '已复制' ? <Check size={14}/> : <Copy size={14}/>}
      </button>
    </div>
    <code className="scramble-moves" ref={text} dir="ltr">{formula}</code>
    <span className="scramble-feedback" aria-live="polite">{status}</span>
  </section>;
}
