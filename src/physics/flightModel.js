/**
 * Rigid-body flight model with no dependency on Cesium, so it can be tested in Node.
 *
 * Frames: body is x forward, y right, z down. World is local North-East-Down.
 * Position is geodetic (radians, metres).
 */
import { DEG, clamp, quatFromEuler, rotationMatrix, rotate, rotateInverse, integrateQuat } from './math.js';

const EARTH_RADIUS_M = 6371000;
const GRAVITY = 9.80665;
const SEA_LEVEL_DENSITY = 1.225;
const DENSITY_SCALE_HEIGHT_M = 8500;

export function createState(spawn) {
  const yaw = spawn.headingDeg * DEG;
  const pitch = 2.5 * DEG;
  return {
    latitude: spawn.latitudeDeg * DEG,
    longitude: spawn.longitudeDeg * DEG,
    height: spawn.heightM,
    velocity: [spawn.speedMps * Math.cos(yaw), spawn.speedMps * Math.sin(yaw), 0],
    attitude: quatFromEuler(0, pitch, yaw),
    rates: [0, 0, 0], // p, q, r
    throttle: spawn.throttle,
    alpha: 0,
    beta: 0,
    airspeed: spawn.speedMps,
  };
}

export function thrust(aircraft, airspeed, throttle, density) {
  const available = (aircraft.maxPowerW * aircraft.propEfficiency) / Math.max(airspeed, 1);
  return throttle * Math.min(aircraft.maxStaticThrustN, available) * (density / SEA_LEVEL_DENSITY);
}

/** Advance the state in place. Controls are in [-1, 1]; positive = nose up, right roll, right yaw. */
export function step(state, controls, aircraft, dt) {
  const a = aircraft;
  state.throttle = clamp(controls.throttle, 0, 1);

  const body = rotationMatrix(state.attitude);
  const [u, v, w] = rotateInverse(body, state.velocity);
  const airspeed = Math.hypot(u, v, w);
  const alpha = airspeed > 1 ? Math.atan2(w, u) : 0;
  const beta = airspeed > 1 ? Math.asin(clamp(v / airspeed, -1, 1)) : 0;
  const density = SEA_LEVEL_DENSITY * Math.exp(-state.height / DENSITY_SCALE_HEIGHT_M);
  const qS = 0.5 * density * airspeed * airspeed * a.wingAreaM2;

  // Forces. Stall behaviour is not modelled yet: lift is only capped at clMax.
  const cl = clamp(a.cl0 + a.clAlpha * alpha, -a.clMax, a.clMax);
  const cd = a.cd0 + a.inducedDragK * cl * cl;
  const lift = qS * cl;
  const drag = qS * cd;
  const side = qS * a.cyBeta * beta;

  const speed = Math.max(airspeed, 0.001);
  const dir = [u / speed, v / speed, w / speed];
  // Lift is perpendicular to the airflow, in the body x-z plane.
  const liftNorm = Math.hypot(u, w) || 1;
  const liftDir = [w / liftNorm, 0, -u / liftNorm];

  const force = [
    thrust(a, airspeed, state.throttle, density) - drag * dir[0] + lift * liftDir[0],
    side - drag * dir[1],
    -drag * dir[2] + lift * liftDir[2],
  ];
  const accel = rotate(body, force).map((f) => f / a.massKg);
  accel[2] += GRAVITY;

  // Moments
  const [p, q, r] = state.rates;
  const dampingSpeed = Math.max(airspeed, 10);
  const pHat = (p * a.spanM) / (2 * dampingSpeed);
  const qHat = (q * a.chordM) / (2 * dampingSpeed);
  const rHat = (r * a.spanM) / (2 * dampingSpeed);

  const rollMoment = qS * a.spanM *
    (a.clBeta * beta + a.clP * pHat + a.clR * rHat + a.clAileron * controls.roll);
  const pitchMoment = qS * a.chordM *
    (a.cm0 + a.cmAlpha * clamp(alpha, -0.5, 0.5) + a.cmQ * qHat + a.cmElevator * controls.pitch);
  const yawMoment = qS * a.spanM *
    (a.cnBeta * beta + a.cnR * rHat + a.cnRudder * controls.yaw);

  const { x: ix, y: iy, z: iz } = a.inertia;
  state.rates = [
    p + ((rollMoment - (iz - iy) * q * r) / ix) * dt,
    q + ((pitchMoment - (ix - iz) * r * p) / iy) * dt,
    r + ((yawMoment - (iy - ix) * p * q) / iz) * dt,
  ];
  state.attitude = integrateQuat(state.attitude, ...state.rates, dt);

  state.velocity = state.velocity.map((vel, i) => vel + accel[i] * dt);
  const [vn, ve, vd] = state.velocity;
  const radius = EARTH_RADIUS_M + state.height;
  state.latitude += (vn / radius) * dt;
  state.longitude += (ve / (radius * Math.cos(state.latitude))) * dt;
  state.height -= vd * dt;

  state.alpha = alpha;
  state.beta = beta;
  state.airspeed = airspeed;
}
