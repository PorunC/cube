import React, { useLayoutEffect, useRef } from 'react';
import { createCubeScene } from './cubeScene.js';

export default function CubeView({ facelets, move, resetKey, onSticker, zoom = 1, spread = 0, className = '' }) {
  const host = useRef(null);
  const scene = useRef(null);
  const onPick = useRef(onSticker);
  onPick.current = onSticker;

  useLayoutEffect(() => {
    const view = createCubeScene(host.current, index => onPick.current?.(index));
    scene.current = view;
    return () => {
      view.dispose();
      scene.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    scene.current.setPosition(facelets, move);
  }, [facelets, move?.id, move?.token, move?.duration]);

  useLayoutEffect(() => { scene.current.resetView(); }, [resetKey]);
  useLayoutEffect(() => { scene.current.setZoom(zoom); }, [zoom]);
  useLayoutEffect(() => { scene.current.setSpread(spread); }, [spread]);

  return <div ref={host} className={`cube-view ${className}`} role="img" aria-label="可拖动旋转的三阶魔方 3D 模型"
    style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', userSelect: 'none' }} />;
}
