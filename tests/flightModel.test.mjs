import test from 'node:test';
import assert from 'node:assert/strict';
import { SPAWN, AIRCRAFT, SIM } from '../src/config.js';
import { createState, step } from '../src/physics/flightModel.js';
import { eulerFromQuat, DEG } from '../src/physics/math.js';

function fly(seconds, controls = {}, state = createState(SPAWN)) {
  const input = { pitch: 0, roll: 0, yaw: 0, throttle: SPAWN.throttle, ...controls };
  for (let t = 0; t < seconds; t += SIM.fixedStepS) step(state, input, AIRCRAFT, SIM.fixedStepS);
  return state;
}

test('hands off, it stays stable for two minutes', () => {
  const state = fly(120);
  const { roll, pitch } = eulerFromQuat(state.attitude);
  assert.ok(Math.abs(roll) < 10 * DEG, `roll ${roll / DEG}`);
  assert.ok(Math.abs(pitch) < 15 * DEG, `pitch ${pitch / DEG}`);
  assert.ok(state.airspeed > 35 && state.airspeed < 70, `airspeed ${state.airspeed}`);
});

test('controls move the aircraft the expected way', () => {
  assert.ok(eulerFromQuat(fly(1, { pitch: 0.5 }).attitude).pitch > 8 * DEG, 'nose up');
  assert.ok(eulerFromQuat(fly(1, { roll: 0.5 }).attitude).roll > 15 * DEG, 'right roll');
  assert.ok(fly(1, { yaw: 1 }).rates[2] > 0.05, 'right yaw');
});

test('throttle decides climb or descent', () => {
  assert.ok(fly(60, { throttle: 1 }).height > SPAWN.heightM + 100, 'full power climbs');
  assert.ok(fly(60, { throttle: 0 }).height < SPAWN.heightM - 100, 'idle descends');
});

test('values stay finite under extreme input', () => {
  const state = fly(60, { pitch: 1, roll: 1, yaw: 1, throttle: 1 });
  for (const value of [...state.velocity, ...state.attitude, ...state.rates, state.height]) {
    assert.ok(Number.isFinite(value));
  }
});
