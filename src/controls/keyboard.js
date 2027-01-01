/**
 * Keyboard input. Uses physical key positions (event.code), so the layout
 * works the same on QWERTY and AZERTY keyboards.
 */
import { clamp } from '../physics/math.js';

const AXES = {
  pitch: { positive: 'ArrowDown', negative: 'ArrowUp' },
  roll: { positive: 'ArrowRight', negative: 'ArrowLeft' },
  yaw: { positive: 'KeyD', negative: 'KeyA' },
};
const HELD_KEYS = new Set(['KeyW', 'KeyS', ...Object.values(AXES).flatMap((a) => [a.positive, a.negative])]);

const DEFLECT_RATE = 2.5; // full travel per second
const CENTRE_RATE = 4.0;
const THROTTLE_RATE = 0.4;

export function createKeyboard(actions) {
  const held = new Set();
  const controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.tagName === 'INPUT') return;
    if (HELD_KEYS.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (actions[event.code] && !event.repeat) {
      actions[event.code]();
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  return {
    controls,
    reset(throttle) {
      held.clear();
      Object.assign(controls, { pitch: 0, roll: 0, yaw: 0, throttle });
    },
    update(dt) {
      for (const [axis, { positive, negative }] of Object.entries(AXES)) {
        const target = Number(held.has(positive)) - Number(held.has(negative));
        const maxStep = (target === 0 ? CENTRE_RATE : DEFLECT_RATE) * dt;
        controls[axis] += clamp(target - controls[axis], -maxStep, maxStep);
      }
      const lever = Number(held.has('KeyW')) - Number(held.has('KeyS'));
      controls.throttle = clamp(controls.throttle + lever * THROTTLE_RATE * dt, 0, 1);
      return controls;
    },
  };
}
