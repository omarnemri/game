/** Heading / altitude / speed hold with gradual changes. Pure: writes into `controls`. */
import { DEG, clamp, eulerFromQuat } from '../physics/math.js';

export const wrapDeg = (d) => ((d + 540) % 360) - 180;
const approach = (value, target, step) => value + clamp(target - value, -step, step);

export function createAutopilot() {
  let last, bank, vs, speed, trim;
  function autopilot(state, c, t, dt) {
    const { roll, pitch, yaw } = eulerFromQuat(state.attitude);
    const [p, q] = state.rates;
    if (state !== last) {
      // Start from what the aircraft is doing now, so engaging never jerks.
      last = state;
      bank = roll;
      vs = -state.velocity[2];
      speed = state.airspeed;
      trim = 0.15;
    }
    bank = approach(bank, clamp(wrapDeg(t.heading - yaw / DEG) * 0.8, -25, 25) * DEG, 4 * DEG * dt);
    c.roll = clamp((bank - roll) * 2 - p * 1.5, -1, 1);
    vs = approach(vs, clamp((t.altitude - state.height) * 0.05, -8, 7), 0.8 * dt);
    const err = vs + state.velocity[2];
    trim = clamp(trim + err * 0.012 * dt, -0.5, 0.8);
    c.pitch = clamp(trim + err * 0.04 - q * 2 - Math.max(0, pitch - 0.3) * 3, -1, 1);
    c.yaw = 0;
    speed = approach(speed, Math.max(t.speed, 45), 1.2 * dt);
    c.throttle = approach(c.throttle, clamp(c.throttle + (speed - state.airspeed) * 0.2, 0, 1), 0.1 * dt);
  }
  autopilot.reset = () => { last = undefined; };
  return autopilot;
}
