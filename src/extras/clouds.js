/** Layered volumetric-looking clouds: clusters of soft puffs that drift with the wind. */
const WIND_MPS = 25;
// [count, base m, height spread m, cluster radius m, puff size m, puffs, opacity]
const LAYERS = [
  [70, 1600, 700, 900, 800, 22, 0.9],
  [35, 4500, 600, 1300, 1000, 16, 0.75],
  [60, 8000, 2000, 2500, 1800, 12, 0.55],
];

function puffTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 80;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.65, r = 18 + Math.random() * 30;
    const shade = Math.round(255 - Math.max(0, y - 110) * 0.8);
    const fill = g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, `rgba(${shade},${shade},${shade + 5},0.35)`);
    fill.addColorStop(1, `rgba(${shade},${shade},${shade + 5},0)`);
    g.fillStyle = fill;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return canvas;
}

export function createClouds(viewer) {
  const puffs = viewer.scene.primitives.add(new Cesium.BillboardCollection({ scene: viewer.scene }));
  const textures = Array.from({ length: 5 }, puffTexture);
  let centre, east, born, brightness = 1;
  const random = () => Math.random() - 0.5;
  const tint = (alpha) => new Cesium.Color(brightness, brightness, brightness, alpha);

  function build(lat, lon) {
    centre = Cesium.Cartesian3.fromRadians(lon, lat);
    east = new Cesium.Cartesian3(-Math.sin(lon), Math.cos(lon), 0);
    born = performance.now();
    puffs.removeAll();
    for (const [count, base, spread, radius, size, number, alpha] of LAYERS) {
      for (let c = 0; c < count; c++) {
        const cLat = lat + random() * 0.016, cLon = lon + random() * 0.02, h = base + Math.random() * spread;
        const scale = 0.6 + Math.random();
        for (let i = 0; i < number; i++) {
          const dx = random() * radius * 2 * scale, dy = random() * radius * scale;
          const width = size * scale * (0.7 + Math.random() * 0.7);
          puffs.add({
            position: Cesium.Cartesian3.fromRadians(
              cLon + dx / (6371000 * Math.cos(lat)), cLat + dy / 6371000,
              h + Math.random() * radius * 0.35 * scale * (1 - Math.abs(dx) / (radius * scale))),
            image: textures[i % textures.length],
            width, height: width * 0.7, sizeInMeters: true, color: tint(alpha),
          });
        }
      }
    }
  }

  return {
    /** lat / lon in degrees, called every frame. */
    around(latDeg, lonDeg) {
      const here = Cesium.Cartesian3.fromDegrees(lonDeg, latDeg);
      if (!centre || Cesium.Cartesian3.distance(here, centre) > 25000) {
        build(Cesium.Math.toRadians(latDeg), Cesium.Math.toRadians(lonDeg));
      }
      const drift = Cesium.Cartesian3.multiplyByScalar(east, WIND_MPS * (performance.now() - born) / 1000, new Cesium.Cartesian3());
      puffs.modelMatrix = Cesium.Matrix4.fromTranslation(drift);
    },
    light(hour) {
      brightness = Math.min(1, Math.max(0.15, (Math.min(hour - 5.5, 19.5 - hour)) / 2));
      for (let i = 0; i < puffs.length; i++) puffs.get(i).color = tint(puffs.get(i).color.alpha);
    },
  };
}
