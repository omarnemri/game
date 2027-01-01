/** Small vector / quaternion helpers. Quaternions are [w, x, y, z]. */

export const DEG = Math.PI / 180;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function quatFromEuler(roll, pitch, yaw) {
  const cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  const cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2);
  return [
    cr * cp * cy + sr * sp * sy,
    sr * cp * cy - cr * sp * sy,
    cr * sp * cy + sr * cp * sy,
    cr * cp * sy - sr * sp * cy,
  ];
}

export function eulerFromQuat([w, x, y, z]) {
  return {
    roll: Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y)),
    pitch: Math.asin(clamp(2 * (w * y - z * x), -1, 1)),
    yaw: Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)),
  };
}

/** Rotation matrix (rows) taking body-frame vectors to the world NED frame. */
export function rotationMatrix([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

export const rotate = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);

export const rotateInverse = (m, v) =>
  [0, 1, 2].map((i) => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]);

/** Advance an attitude quaternion by body rates (p, q, r) over dt seconds. */
export function integrateQuat([w, x, y, z], p, q, r, dt) {
  const h = dt / 2;
  const next = [
    w + h * (-x * p - y * q - z * r),
    x + h * (w * p + y * r - z * q),
    y + h * (w * q - x * r + z * p),
    z + h * (w * r + x * q - y * p),
  ];
  const norm = Math.hypot(...next);
  return next.map((c) => c / norm);
}
