/** All tunable settings live here. */

/** Start position: airborne over Tunis, heading towards Jebel Boukornine. */
export const SPAWN = Object.freeze({
  latitudeDeg: 36.851,
  longitudeDeg: 10.227,
  heightM: 1200, // metres above the WGS84 ellipsoid
  headingDeg: 145,
  speedMps: 50,
  throttle: 0.6,
});

/** A light single-engine trainer, roughly Cessna 172 sized. SI units. */
export const AIRCRAFT = Object.freeze({
  massKg: 1050,
  wingAreaM2: 16.2,
  spanM: 11.0,
  chordM: 1.49,
  inertia: Object.freeze({ x: 1285, y: 1825, z: 2667 }), // roll, pitch, yaw (kg·m²)

  maxPowerW: 120000,
  propEfficiency: 0.8,
  maxStaticThrustN: 2800,

  cl0: 0.3,
  clAlpha: 5.0,
  clMax: 1.5,
  cd0: 0.032,
  inducedDragK: 0.054,
  cyBeta: -0.6,

  // Moment derivatives (per radian)
  cm0: 0.036,
  cmAlpha: -0.9,
  cmQ: -12.4,
  cmElevator: 0.24, // at full deflection
  clBeta: -0.09,
  clP: -0.47,
  clR: 0.1,
  clAileron: 0.055, // at full deflection
  cnBeta: 0.065,
  cnR: -0.1,
  cnRudder: 0.028, // at full deflection
});

export const SIM = Object.freeze({
  fixedStepS: 1 / 120,
  maxFrameS: 0.1,
  /** Aircraft reference point to the bottom of the wheels. */
  gearHeightM: 4,
});

export const CAMERA = Object.freeze({
  distanceM: 80,
  heightM: 18,
  damping: 5, // higher = tighter follow
});
