/** Chase and cockpit cameras. Drag to look around, wheel to zoom, C to switch. */
import { DEG, clamp, eulerFromQuat, rotationMatrix } from '../physics/math.js';

export function createChaseCamera(viewer, settings) {
  viewer.scene.screenSpaceCameraController.enableInputs = false;
  let heading = null, pitch = 0, lookX = 0, lookY = 0, distance = settings.distanceM;
  let cockpit = false, drag = false;
  const canvas = viewer.canvas;
  canvas.addEventListener('pointerdown', (e) => { drag = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', () => { drag = false; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    lookX += e.movementX * 0.005;
    lookY = clamp(lookY + e.movementY * 0.005, -1.2, 1.2);
  });
  canvas.addEventListener('wheel', (e) => { distance = clamp(distance * (1 + Math.sign(e.deltaY) * 0.1), 12, 300); }, { passive: true });

  return {
    reset() { heading = null; lookX = 0; lookY = 0; },
    toggle() { cockpit = !cockpit; lookX = 0; lookY = 0; return cockpit; },
    update(state, position, dt) {
      const attitude = eulerFromQuat(state.attitude);
      const frame = Cesium.Transforms.eastNorthUpToFixedFrame(position);
      if (cockpit) {
        const m = rotationMatrix(state.attitude); // eye: 19 m forward, 1 m up
        const ned = [19 * m[0][0] - m[0][2], 19 * m[1][0] - m[1][2], 19 * m[2][0] - m[2][2]];
        const eye = Cesium.Matrix4.multiplyByPoint(frame, new Cesium.Cartesian3(ned[1], ned[0], -ned[2]), new Cesium.Cartesian3());
        viewer.camera.setView({ destination: eye, orientation: {
          heading: attitude.yaw + lookX, pitch: attitude.pitch - lookY, roll: attitude.roll } });
        return;
      }
      if (heading === null) { heading = attitude.yaw; pitch = attitude.pitch; }
      const blend = 1 - Math.exp(-settings.damping * dt);
      heading += Math.atan2(Math.sin(attitude.yaw - heading), Math.cos(attitude.yaw - heading)) * blend;
      pitch += (attitude.pitch - pitch) * blend;
      const elevation = clamp(lookY - pitch + Math.atan2(settings.heightM, settings.distanceM), -85 * DEG, 85 * DEG);
      const flat = -distance * Math.cos(elevation);
      viewer.camera.lookAtTransform(frame, new Cesium.Cartesian3(
        flat * Math.sin(heading + lookX), flat * Math.cos(heading + lookX), distance * Math.sin(elevation)));
      viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
    },
  };
}
