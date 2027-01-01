/**
 * Generates assets/airliner.glb, an original twin-engine airliner.
 * Run: node tools/make-aircraft.mjs
 * glTF axes: +X left wing, +Y up, +Z nose. Units are metres.
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const MATERIALS = [
  { name: 'white', color: [0.88, 0.89, 0.91, 1] },
  { name: 'teal', color: [0.0, 0.16, 0.2, 1] },
  { name: 'glass', color: [0.015, 0.03, 0.06, 1] },
  { name: 'black', color: [0.015, 0.015, 0.015, 1] },
  { name: 'gold', color: [0.75, 0.45, 0.06, 1] },
  { name: 'metal', color: [0.35, 0.37, 0.4, 1] },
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

const tube = (stations, material) => loft(stations.map(([z, y, r]) => ellipse(z, y, r, r, 28)), material);
// A plate from root to tip: [x, y, leading z, trailing z, thickness]
const plate = (a, b, material) => loft([wingSection(...a), wingSection(...b)], material);
const sides = [-1, 1];

const parts = {
  fuselage: [
    tube([[18.5, -0.5, 0.15], [17.8, -0.4, 0.9], [16.3, -0.15, 1.55], [14, 0, 1.95]], 0),
    tube([[14, 0, 1.95], [-8, 0, 1.95]], 0),
    tube([[-8, 0, 1.95], [-13, 0.3, 1.45], [-17, 0.75, 0.75], [-19.5, 1, 0.2]], 0),
    // cockpit glass and passenger windows, with a cheat line under them
    ...sides.map((s) => plate([s * 0.15, 1.25, 16.55, 15.4, 0.55], [s * 1.5, 0.85, 15.9, 14.9, 0.5], 2)),
    ...sides.flatMap((s) => [
      ...Array.from({ length: 34 }, (_, i) => box(s * 1.91, 0.45, 11.8 - i * 0.6, 0.08, 0.38, 0.26, 2)),
      box(s * 1.94, -0.15, 2, 0.05, 0.14, 24, 4),
      box(s * 1.9, -0.1, 13.2, 0.12, 1.7, 0.8, 5),
    ]),
  ],
  wing: sides.flatMap((s) => [
    plate([s * 1.5, -0.9, 4.2, -2.8, 0.7], [s * 7, -0.55, 1.5, -3, 0.45], 5),
    plate([s * 7, -0.55, 1.5, -3, 0.45], [s * 17, 0.45, -3.8, -5.6, 0.18], 5),
    loft([
      [[s * 17, 0.5, -3.8], [s * 17.1, 0.5, -3.8], [s * 17.1, 0.5, -5.6], [s * 17, 0.5, -5.6]],
      [[s * 17.6, 2.9, -5.7], [s * 17.7, 2.9, -5.7], [s * 17.7, 2.9, -6.6], [s * 17.6, 2.9, -6.6]],
    ], 1),
  ]),
  engines: sides.flatMap((s) => [
    tube([[4.9, -2.1, 1.05], [4, -2.1, 1.2], [1.6, -2.1, 1.05], [0.6, -2.1, 0.75]], 1),
    tube([[4.95, -2.1, 1.1], [4.75, -2.1, 1.12]], 4),
    tube([[4.98, -2.1, 0.92], [4.8, -2.1, 0.92]], 3),
    tube([[5.4, -2.1, 0.04], [4.9, -2.1, 0.3]], 5),
    tube([[0.7, -2.1, 0.55], [-0.5, -2.1, 0.2]], 5),
    box(s * 5.7, -1.15, 2, 0.25, 1, 2.4, 0),
  ]).map((part, i) => {
    const s = i < 6 ? -1 : 1;
    if (i % 6 === 5) return part;
    part.positions = part.positions.map(([x, y, z]) => [x + s * 5.7, y, z]);
    return part;
  }),
  tail: [
    ...sides.map((s) => plate([s * 0.6, 0.6, -14.2, -17.6, 0.35], [s * 6.5, 1.2, -18, -19.6, 0.1], 5)),
    loft([
      [[0.25, 1.4, -12], [-0.25, 1.4, -12], [-0.2, 1.1, -18], [0.2, 1.1, -18]],
      [[0.08, 8.2, -17.6], [-0.08, 8.2, -17.6], [-0.08, 8.2, -20], [0.08, 8.2, -20]],
    ], 1),
    ...sides.map((s) => loft([
      [[s * 0.28, 2.6, -14.4], [s * 0.3, 2.6, -14.4], [s * 0.26, 2.6, -18], [s * 0.24, 2.6, -18]],
      [[s * 0.22, 3.5, -15.1], [s * 0.24, 3.5, -15.1], [s * 0.22, 3.5, -18.4], [s * 0.2, 3.5, -18.4]],
    ], 4)),
  ],
  gear: [[0, 13], [-3, -0.8], [3, -0.8]].flatMap(([x, z]) => [
    box(x, -2.4, z, 0.25, 2.4, 0.25, 5),
    ...sides.map((s) => box(x + s * 0.35, -3.45, z, 0.35, 1.1, 1.1, 3)),
  ]),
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
writeFileSync(new URL('../assets/airliner.glb', import.meta.url), glb);
console.log(`assets/airliner.glb: ${glb.length} bytes`);
