import { MathUtils, Vector3 } from 'three';

const axes = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };

export function drawTurnGuide(ctx, camera, width, height, motion, spread) {
  const axis = axes[motion.axis];
  const outer = motion.layers.length === 3 ? Math.sign(camera.position[motion.axis]) : motion.layers.reduce((sum, layer) => sum + layer, 0);
  const plane = outer * (1.56 + 0.54 * spread);
  const center = axis.clone().multiplyScalar(plane);
  const eye = camera.position.clone().sub(center).projectOnPlane(axis);
  if (eye.lengthSq() < 0.01) eye.copy(motion.axis === 'y' ? axes.z : axes.y);
  eye.normalize();
  // Keep the guide near the silhouette, including when the active layer faces away.
  const radial = new Vector3().crossVectors(axis, eye);
  if (radial.y < 0) radial.negate();
  radial.addScaledVector(eye, 0.38).normalize();
  const tangent = new Vector3().crossVectors(axis, radial);
  const radius = 2.1 + 0.77 * spread;
  const halfArc = Math.abs(motion.angle) > 2 ? 1.15 : 0.83;
  const point = new Vector3();
  const points = [];
  for (let step = 0; step <= 40; step++) {
    const angle = Math.sign(motion.angle) * halfArc * (2 * step / 40 - 1);
    point.copy(center).addScaledVector(radial, radius * Math.cos(angle)).addScaledVector(tangent, radius * Math.sin(angle)).project(camera);
    points.push([(1 + point.x) * width / 2, (1 - point.y) * height / 2]);
  }
  const tip = points.at(-1), previous = points.at(-3);
  const heading = Math.atan2(tip[1] - previous[1], tip[0] - previous[0]);
  const line = MathUtils.clamp(Math.min(width, height) / 160, 1.8, 3.2);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  for (const offset of [-0.55, 0.55]) {
    ctx.moveTo(...tip);
    ctx.lineTo(tip[0] - 4.1 * line * Math.cos(heading + offset), tip[1] - 4.1 * line * Math.sin(heading + offset));
  }
  ctx.lineWidth = line + 2.4;
  ctx.strokeStyle = 'rgba(31,22,57,0.86)';
  ctx.stroke();
  ctx.lineWidth = line;
  ctx.strokeStyle = '#e4d5ff';
  ctx.stroke();
  ctx.restore();
}
