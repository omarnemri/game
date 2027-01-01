/** Plain text readout for testing. The real HUD replaces this later. */
import { DEG, eulerFromQuat } from '../physics/math.js';

const MPS_TO_KNOTS = 1.943844;
const INTERVAL_S = 0.1;

export function createTelemetry(element) {
  let elapsed = INTERVAL_S;
  let frames = 0;
  let fps = 0;
  let fpsTime = 0;

  return (state, ground, dt) => {
    frames += 1;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fps = Math.round(frames / fpsTime);
      frames = 0;
      fpsTime = 0;
    }
    elapsed += dt;
    if (elapsed < INTERVAL_S) return;
    elapsed = 0;

    const { pitch, roll, yaw } = eulerFromQuat(state.attitude);
    const heading = (Math.round(yaw / DEG) + 360) % 360;
    const agl = ground === undefined ? '—' : `${Math.round(state.height - ground)} m`;
    element.textContent = [
      `Airspeed   ${Math.round(state.airspeed * MPS_TO_KNOTS)} kt`,
      `Altitude   ${Math.round(state.height)} m (ellipsoid)`,
      `Above gnd  ${agl}`,
      `V/S        ${(-state.velocity[2]).toFixed(1)} m/s`,
      `Heading    ${String(heading).padStart(3, '0')}°`,
      `Pitch/Roll ${Math.round(pitch / DEG)}° / ${Math.round(roll / DEG)}°`,
      `AoA        ${(state.alpha / DEG).toFixed(1)}°`,
      `Throttle   ${Math.round(state.throttle * 100)} %`,
      `FPS        ${fps}`,
    ].join('\n');
  };
}
