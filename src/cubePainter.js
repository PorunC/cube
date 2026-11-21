import * as THREE from 'three';

const FRONT = new THREE.Vector3(0, 0, 1);
const SIDES = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const LIGHT = new THREE.Vector3(-0.4, 1, 0.8).normalize();

function outline(half, radius, depth) {
  const edge = half - radius;
  const vertices = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = corner === 0 || corner === 3 ? edge : -edge;
    const cy = corner < 2 ? edge : -edge;
    for (let part = 0; part <= 4; part++) {
      const angle = (corner + part / 4) * Math.PI / 2;
      vertices.push(new THREE.Vector3(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), depth));
    }
  }
  return vertices;
}

function shadedColor(hex, factor) {
  const rgb = parseInt(hex.slice(1), 16);
  const channel = shift => Math.min(255, Math.round(((rgb >> shift) & 255) * factor));
  return 'rgb(' + [channel(16), channel(8), channel(0)].join(',') + ')';
}

// The software painter projects the same physical cubies used by the WebGL scene and raycaster.
export function createCanvasPainter(context, pieces, camera) {
  const bodyOutline = outline(0.492, 0.080, 0);
  const tileOutline = outline(0.447, 0.090, 0.017);
  const faces = pieces.flatMap(piece => SIDES.map(side => {
    const normal = new THREE.Vector3(...side);
    const position = normal.clone().multiplyScalar(0.491);
    const rotation = new THREE.Quaternion().setFromUnitVectors(FRONT, normal);
    const local = new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1));
    const sticker = piece.children.find(child => child.position.distanceToSquared(position) < 0.001);
    return { piece, local, sticker, world: new THREE.Matrix4(), center: new THREE.Vector3(), normal: new THREE.Vector3() };
  }));
  const vector = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let width, height;
  function project(point) {
    point.project(camera);
    point.x = (point.x + 1) * width / 2;
    point.y = (1 - point.y) * height / 2;
    return point;
  }
  function fillOutline(face, points, fill, stroke) {
    context.beginPath();
    points.forEach((point, i) => {
      project(vector.copy(point).applyMatrix4(face.world));
      if (i === 0) context.moveTo(vector.x, vector.y);
      else context.lineTo(vector.x, vector.y);
    });
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = stroke;
    context.lineWidth = 0.7;
    context.stroke();
  }
  return {
    draw(w, h, pixelRatio, spread) {
      width = w; height = h;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, width, height);
      if (camera.position.y > 0) {
        project(vector.set(0, -1.59 - spread * 0.54, 0));
        const scale = Math.min(width, height);
        context.save();
        context.translate(vector.x, vector.y);
        context.scale(1, 0.25);
        const shadow = context.createRadialGradient(0, 0, 0, 0, 0, scale * 0.4);
        shadow.addColorStop(0, 'rgba(0,0,0,.62)');
        shadow.addColorStop(1, 'transparent');
        context.fillStyle = shadow;
        context.fillRect(-scale, -scale, scale * 2, scale * 2);
        context.restore();
      }
      const visible = [];
      for (const face of faces) {
        face.world.multiplyMatrices(face.piece.matrixWorld, face.local);
        face.center.setFromMatrixPosition(face.world);
        face.normal.copy(FRONT).transformDirection(face.world);
        eye.subVectors(camera.position, face.center);
        if (face.normal.dot(eye) <= 0) continue;
        face.distance = eye.lengthSq();
        visible.push(face);
      }
      visible.sort((a, b) => b.distance - a.distance);
      for (const face of visible) {
        const light = 0.89 + Math.max(0, LIGHT.dot(face.normal)) * 0.14;
        fillOutline(face, bodyOutline, shadedColor('#171e29', light), '#11151b');
        if (face.sticker) {
          const color = face.sticker.userData.fill;
          fillOutline(face, tileOutline, shadedColor(color, light), shadedColor(color, light + 0.06));
        }
      }
    },
  };
}
