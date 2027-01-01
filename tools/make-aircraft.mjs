/**
 * Generates assets/aircraft.glb, an original low-poly high-wing trainer.
 * Run: node tools/make-aircraft.mjs
 * glTF axes: +X left wing, +Y up, +Z nose. Units are metres.
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const MATERIALS = [
  { name: 'white', color: [0.85, 0.86, 0.88, 1] },
  { name: 'red', color: [0.55, 0.03, 0.03, 1] },
  { name: 'glass', color: [0.02, 0.05, 0.09, 1] },
  { name: 'black', color: [0.02, 0.02, 0.02, 1] },
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A convex solid joining cross-sections (rings of equal length). */
function loft(rings, material) {
  const all = rings.flat();
  const centre = [0, 1, 2].map((i) => all.reduce((sum, p) => sum + p[i], 0) / all.length);
  const faces = [rings[0], rings.at(-1)];
  for (let r = 0; r < rings.length - 1; r += 1) {
    const a = rings[r];
    const b = rings[r + 1];
    for (let i = 0; i < a.length; i += 1) {
      const j = (i + 1) % a.length;
      faces.push([a[i], a[j], b[j], b[i]]);
    }
  }
  const positions = [];
  const normals = [];
  for (const face of faces) {
    for (let i = 1; i < face.length - 1; i += 1) {
      let tri = [face[0], face[i], face[i + 1]];
      let n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
      const length = Math.hypot(...n);
      if (length < 1e-6) continue;
      const middle = [0, 1, 2].map((k) => (tri[0][k] + tri[1][k] + tri[2][k]) / 3);
      if (dot(n, sub(middle, centre)) < 0) {
        tri = [tri[0], tri[2], tri[1]];
        n = n.map((c) => -c);
      }
      positions.push(...tri);
      normals.push(...Array(3).fill(n.map((c) => c / length)));
    }
  }
  return { positions, normals, material };
}

const ellipse = (z, y, rx, ry, sides = 12) =>
  Array.from({ length: sides }, (_, i) => {
    const t = (i / sides) * 2 * Math.PI;
    return [rx * Math.cos(t), y + ry * Math.sin(t), z];
  });

/** Rectangle in the y-z plane at station x: wing section (leading edge z0, trailing edge z1). */
const wingSection = (x, y, z0, z1, thickness) => [
  [x, y + thickness / 2, z0], [x, y + thickness / 2, z1],
  [x, y - thickness / 2, z1], [x, y - thickness / 2, z0],
];

const box = (cx, cy, cz, sx, sy, sz, material) => loft([
  wingSection(cx - sx / 2, cy, cz + sz / 2, cz - sz / 2, sy),
  wingSection(cx + sx / 2, cy, cz + sz / 2, cz - sz / 2, sy),
], material);

const parts = {
  fuselage: [
    loft([ellipse(2.9, -0.05, 0.28, 0.28), ellipse(2.5, -0.05, 0.48, 0.5), ellipse(1.5, 0.02, 0.58, 0.68)], 1),
    loft([ellipse(1.5, 0.02, 0.58, 0.68), ellipse(-0.6, 0.02, 0.55, 0.66), ellipse(-2.4, 0.08, 0.3, 0.36), ellipse(-5.0, 0.2, 0.07, 0.12)], 0),
    // Windscreen and cabin windows
    loft([
      [[0.5, 0.45, 1.6], [-0.5, 0.45, 1.6], [-0.5, 0.3, 1.6], [0.5, 0.3, 1.6]],
      [[0.56, 0.88, 0.75], [-0.56, 0.88, 0.75], [-0.6, 0.25, 0.75], [0.6, 0.25, 0.75]],
      [[0.56, 0.88, -0.6], [-0.56, 0.88, -0.6], [-0.59, 0.3, -0.6], [0.59, 0.3, -0.6]],
    ], 2),
  ],
  wing: [
    loft([wingSection(-4.2, 0.98, 0.95, -0.55, 0.14), wingSection(4.2, 0.98, 0.95, -0.55, 0.14)], 0),
    loft([wingSection(4.2, 0.98, 0.95, -0.55, 0.14), wingSection(5.5, 1.04, 0.8, -0.4, 0.08)], 1),
    loft([wingSection(-4.2, 0.98, 0.95, -0.55, 0.14), wingSection(-5.5, 1.04, 0.8, -0.4, 0.08)], 1),
    ...[-1, 1].map((s) => loft([
      wingSection(s * 0.5, -0.45, 0.35, 0.15, 0.06), wingSection(s * 2.6, 0.92, 0.35, 0.15, 0.06),
    ], 0)),
  ],
  tail: [
    loft([wingSection(-1.75, 0.3, -4.0, -5.05, 0.07), wingSection(0, 0.3, -3.7, -5.1, 0.1), wingSection(1.75, 0.3, -4.0, -5.05, 0.07)], 0),
    loft([
      [[0.05, 0.25, -3.6], [-0.05, 0.25, -3.6], [-0.05, 0.25, -5.1], [0.05, 0.25, -5.1]],
      [[0.03, 2.0, -4.75], [-0.03, 2.0, -4.75], [-0.03, 2.0, -5.35], [0.03, 2.0, -5.35]],
    ], 1),
  ],
  gear: [
    ...[-1, 1].flatMap((s) => [
      loft([wingSection(s * 0.35, -0.5, 0.15, -0.05, 0.08), wingSection(s * 1.25, -1.22, 0.1, -0.05, 0.06)], 0),
      box(s * 1.28, -1.27, 0.02, 0.18, 0.46, 0.46, 3),
    ]),
    box(0, -0.9, 2.05, 0.07, 0.75, 0.07, 0),
    box(0, -1.3, 2.05, 0.14, 0.4, 0.4, 3),
  ],
  propeller: [
    box(0, -0.05, 2.97, 0.14, 1.9, 0.04, 3),
    loft([ellipse(2.9, -0.05, 0.2, 0.2), ellipse(3.28, -0.05, 0.03, 0.03)], 1),
  ],
};

const chunks = [];
const bufferViews = [];
const accessors = [];
let offset = 0;

function addAccessor(vectors) {
  const data = new Float32Array(vectors.flat());
  const bytes = Buffer.from(data.buffer);
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target: 34962 });
  chunks.push(bytes);
  offset += bytes.length;
  const axis = (i) => vectors.map((v) => v[i]);
  accessors.push({
    bufferView: bufferViews.length - 1, componentType: 5126, count: vectors.length, type: 'VEC3',
    min: [0, 1, 2].map((i) => Math.fround(Math.min(...axis(i)))),
    max: [0, 1, 2].map((i) => Math.fround(Math.max(...axis(i)))),
  });
  return accessors.length - 1;
}

const meshes = Object.entries(parts).map(([name, solids]) => ({
  name,
  primitives: solids.map((s) => ({
    attributes: { POSITION: addAccessor(s.positions), NORMAL: addAccessor(s.normals) },
    material: s.material,
  })),
}));

const gltf = {
  asset: { version: '2.0', generator: 'flightsim make-aircraft', copyright: 'CC0-1.0' },
  scene: 0,
  scenes: [{ nodes: meshes.map((_, i) => i) }],
  nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })),
  meshes,
  materials: MATERIALS.map((m) => ({
    name: m.name,
    pbrMetallicRoughness: { baseColorFactor: m.color, metallicFactor: 0.1, roughnessFactor: 0.6 },
  })),
  buffers: [{ byteLength: offset }],
  bufferViews,
  accessors,
};

const pad = (buf, fill) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, fill)]);
const json = pad(Buffer.from(JSON.stringify(gltf)), 0x20);
const bin = pad(Buffer.concat(chunks), 0);
const header = (...words) => Buffer.from(new Uint32Array(words).buffer);
const glb = Buffer.concat([
  header(0x46546c67, 2, 12 + 8 + json.length + 8 + bin.length),
  header(json.length, 0x4e4f534a), json,
  header(bin.length, 0x004e4942), bin,
]);
mkdirSync(new URL('../assets/', import.meta.url), { recursive: true });
writeFileSync(new URL('../assets/aircraft.glb', import.meta.url), glb);
console.log(`assets/aircraft.glb: ${glb.length} bytes`);
