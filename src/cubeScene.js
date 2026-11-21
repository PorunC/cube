import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACELETS, getMoveSpec, SOLVED } from './facelets.js';
import { createCanvasPainter } from './cubePainter.js';
import { drawTurnGuide } from './turnGuide.js';

const COLORS = { U: '#f9d437', R: '#2486f6', F: '#f34b47', D: '#eff3f6', L: '#27b467', B: '#ff842c' };
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: Z_AXIS };
const DEFAULT_YAW = 0.66;
const DEFAULT_PITCH = 0.54;

function stickerGeometry() {
  const half = 0.434, corner = 0.086;
  const edge = half - corner;
  const shape = new THREE.Shape();
  shape.moveTo(-edge, -half);
  shape.lineTo(edge, -half);
  shape.quadraticCurveTo(half, -half, half, -edge);
  shape.lineTo(half, edge);
  shape.quadraticCurveTo(half, half, edge, half);
  shape.lineTo(-edge, half);
  shape.quadraticCurveTo(-half, half, -half, edge);
  shape.lineTo(-half, -edge);
  shape.quadraticCurveTo(-half, -half, -edge, -half);
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.010, bevelEnabled: true, bevelSegments: 3,
    bevelSize: 0.013, bevelThickness: 0.009, curveSegments: 6,
  });
}

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const shade = context.createRadialGradient(64, 64, 4, 64, 64, 64);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0.84)');
  shade.addColorStop(0.47, 'rgba(0, 0, 0, 0.57)');
  shade.addColorStop(0.76, 'rgba(0, 0, 0, 0.16)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = shade;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 5.7), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, -1.59, 0);
  return plane;
}

export function createCubeScene(host, onSticker) {
  let canvas = document.createElement('canvas');
  let renderer;
  try {
    const options = { alpha: true, antialias: true, powerPreference: 'low-power' };
    const context = canvas.getContext('webgl2', options);
    if (context) {
      renderer = new THREE.WebGLRenderer({ ...options, canvas, context });
      renderer.setClearColor(0x000000, 0);
    }
  } catch {
    canvas = document.createElement('canvas');
  }
  const context2d = renderer ? null : canvas.getContext('2d');
  canvas.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;touch-action:none;';
  host.appendChild(canvas);
  const guide = document.createElement('canvas');
  guide.setAttribute('aria-hidden', 'true');
  guide.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  host.appendChild(guide);
  const guideContext = guide.getContext('2d');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xfbfaff, 0xc6d1e3, 1.55));
  const key = new THREE.PointLight(0xfff5e5, 113);
  key.position.set(-2.8, 5.3, 4.3);
  scene.add(key);
  const fill = new THREE.PointLight(0xebf5ff, 74);
  fill.position.set(6.2, 3.1, 2.9);
  scene.add(fill);
  const rim = new THREE.PointLight(0xf4f6ff, 17);
  rim.position.set(-3.4, 4.5, -5.1);
  scene.add(rim);

  const body = new RoundedBoxGeometry(0.982, 0.982, 0.982, 3, 0.089);
  const tile = stickerGeometry();
  const plastic = new THREE.MeshPhysicalMaterial({
    color: '#151b26', roughness: 0.34, metalness: 0.08, clearcoat: 0.50, clearcoatRoughness: 0.24,
  });
  const materials = Object.fromEntries(Object.entries(COLORS).map(([face, color]) => [
    face, new THREE.MeshPhysicalMaterial({
      color, roughness: 0.40, metalness: 0.025, clearcoat: 0.23, clearcoatRoughness: 0.32,
    }),
  ]));
  const blank = new THREE.MeshStandardMaterial({ color: '#777e87', roughness: 0.48 });
  const cubies = new Map();
  const stickers = [];
  const hitTargets = [];
  FACELETS.forEach(({ position, normal }, index) => {
    const id = position.join(',');
    if (!cubies.has(id)) {
      const cubie = new THREE.Mesh(body, plastic);
      cubie.position.fromArray(position);
      cubie.userData.home = cubie.position.clone();
      scene.add(cubie);
      cubies.set(id, cubie);
      hitTargets.push(cubie);
    }
    const sticker = new THREE.Mesh(tile, blank);
    const outward = new THREE.Vector3(...normal);
    sticker.position.copy(outward).multiplyScalar(0.491);
    sticker.quaternion.setFromUnitVectors(Z_AXIS, outward);
    sticker.userData.index = index;
    cubies.get(id).add(sticker);
    stickers.push(sticker);
    hitTargets.push(sticker);
  });
  const pieces = Array.from(cubies.values());
  const painter = context2d ? createCanvasPainter(context2d, pieces, camera) : null;
  const shadow = contactShadow();
  scene.add(shadow);
  let yaw = DEFAULT_YAW, pitch = DEFAULT_PITCH, zoom = 1, spread = 0;
  let width = 1, height = 1, pixelRatio = 1;
  let raf = 0, motion = null;

  function orientCamera() {
    const span = Math.max(5.75, 5.35 / camera.aspect) * (1 + spread * 0.36);
    const distance = span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) / zoom;
    camera.position.set(
      distance * Math.cos(pitch) * Math.sin(yaw),
      distance * Math.sin(pitch),
      distance * Math.cos(pitch) * Math.cos(yaw),
    );
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }

  function render(time) {
    raf = 0;
    if (motion) {
      const progress = Math.max(0, Math.min(1, (time - motion.start) / motion.duration));
      const eased = progress * progress * (3 - 2 * progress);
      for (const piece of motion.pieces) {
        piece.quaternion.setFromAxisAngle(AXES[motion.axis], motion.angle * eased);
        piece.position.copy(piece.userData.home).multiplyScalar(1 + spread * 0.54).applyQuaternion(piece.quaternion);
      }
      if (progress < 1) invalidate();
    }
    if (renderer) renderer.render(scene, camera);
    else {
      scene.updateMatrixWorld();
      painter?.draw(width, height, pixelRatio, spread);
    }
    guideContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    guideContext.clearRect(0, 0, width, height);
    if (motion) drawTurnGuide(guideContext, camera, width, height, motion, spread);
  }

  function invalidate() {
    if (!raf) raf = requestAnimationFrame(render);
  }

  function resize() {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    guide.width = Math.round(width * pixelRatio);
    guide.height = Math.round(height * pixelRatio);
    if (renderer) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
    } else {
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    orientCamera();
    invalidate();
  }

  function setPosition(facelets = SOLVED, move) {
    for (const piece of pieces) {
      piece.position.copy(piece.userData.home).multiplyScalar(1 + spread * 0.54);
      piece.quaternion.identity();
    }
    for (const [index, sticker] of stickers.entries()) {
      const value = facelets?.[index];
      sticker.material = materials[value] ?? blank;
      sticker.userData.fill = COLORS[value] ?? '#777e87';
    }
    motion = null;
    if (move?.token) {
      const spec = getMoveSpec(move.token);
      if (spec) motion = {
        ...spec, duration: Math.max(1, move.duration || 1), start: performance.now(),
        pieces: pieces.filter(piece => spec.layers.includes(piece.userData.home[spec.axis])),
      };
    }
    invalidate();
  }

  const raycaster = new THREE.Raycaster();
  function pick(event) {
    if (motion || !onSticker) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 2 - 1;
    const y = 1 - (event.clientY - rect.top) / rect.height * 2;
    scene.updateMatrixWorld();
    raycaster.setFromCamera({ x, y }, camera);
    const hit = raycaster.intersectObjects(hitTargets, false)[0]?.object;
    if (Number.isInteger(hit?.userData.index)) onSticker(hit.userData.index);
  }
  let drag;
  function pointerDown(event) {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, moved: false };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  }
  function pointerMove(event) {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    yaw = drag.yaw - dx * 0.010;
    pitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.009, -1.52, 1.52);
    orientCamera();
    invalidate();
  }
  function finishPointer(event) {
    if (event.pointerId !== drag?.id) return;
    if (event.type === 'pointerup' && !drag.moved) pick(event);
    drag = null;
    canvas.style.cursor = 'grab';
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);
  canvas.addEventListener('lostpointercapture', finishPointer);
  canvas.addEventListener('webglcontextrestored', invalidate);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  setPosition();
  return {
    setPosition,
    resetView() { yaw = DEFAULT_YAW; pitch = DEFAULT_PITCH; orientCamera(); invalidate(); },
    setZoom(next) { zoom = THREE.MathUtils.clamp(Number(next) || 1, 0.65, 1.6); orientCamera(); invalidate(); },
    setSpread(next) {
      spread = THREE.MathUtils.clamp(Number(next) || 0, 0, 1);
      for (const piece of pieces) {
        piece.position.copy(piece.userData.home).multiplyScalar(1 + spread * 0.54).applyQuaternion(piece.quaternion);
      }
      shadow.position.y = -1.59 - spread * 0.54;
      shadow.scale.setScalar(1 + spread * 0.36);
      orientCamera();
      invalidate();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(raf);
      for (const geometry of [tile, body, shadow.geometry]) geometry.dispose();
      for (const material of [plastic, blank, ...Object.values(materials), shadow.material]) material.dispose();
      shadow.material.map.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      canvas.remove();
      guide.remove();
    },
  };
}
