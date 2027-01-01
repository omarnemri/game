import { createClouds } from './clouds.js';
/** Sun, shadows, time of day, clouds, bot aircraft and sound. */
export function createScenery(viewer) {
  const { scene } = viewer;
  scene.globe.enableLighting = true;
  scene.globe.dynamicAtmosphereLighting = true;
  viewer.shadows = true;
  viewer.terrainShadows = Cesium.ShadowMode.RECEIVE_ONLY;
  viewer.shadowMap.softShadows = true;
  viewer.shadowMap.size = 2048;
  scene.fog.enabled = true;

  const clouds = createClouds(viewer);

  function setHour(hourTunis) {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    viewer.clock.currentTime = Cesium.JulianDate.fromDate(new Date(d.getTime() + (hourTunis - 1) * 3600e3));
    clouds.light(hourTunis);
  }

  /** Bots circle over fixed points. */
  function addBots(lat, lon) {
    for (let i = 0; i < 6; i++) {
      const r = 0.03 + i * 0.012, h = 900 + i * 250, phase = i * 1.05;
      const at = () => {
        const a = phase + performance.now() / 1000 * (0.05 - i * 0.004);
        return { a, p: Cesium.Cartesian3.fromDegrees(lon + r * Math.sin(a), lat + r * 0.8 * Math.cos(a), h) };
      };
      viewer.entities.add({
        position: new Cesium.CallbackPositionProperty(() => at().p, false),
        orientation: new Cesium.CallbackProperty(() => {
          const { a, p } = at(); // clockwise circle: bearing = a + 90 deg, model heading = bearing - 90 deg
          return Cesium.Transforms.headingPitchRollQuaternion(p, new Cesium.HeadingPitchRoll(a, 0, 0));
        }, false),
        model: { uri: 'assets/airliner.glb', minimumPixelSize: 24, maximumScale: 20 },
      });
    }
  }
  return { cloudsAround: clouds.around, setHour, addBots };
}

export function createSound() {
  let ctx, engine, engineGain, wind, warn;
  let muted = false;
  function start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new AudioContext();
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(ctx.destination); return g; };
    const osc = (type, f, out) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(out); o.start(); return o; };
    engineGain = gain(0);
    const low = ctx.createBiquadFilter(); low.frequency.value = 500; low.connect(engineGain);
    engine = osc('sawtooth', 60, low);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    buffer.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    wind = gain(0);
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 700;
    noise.connect(band); band.connect(wind); noise.start();
    warn = gain(0); osc('square', 750, warn);
  }
  return {
    start,
    toggle: () => { muted = !muted; },
    update(throttle, airspeed, stall, active) {
      if (!ctx) return;
      const on = active && !muted ? 1 : 0, t = ctx.currentTime;
      engine.frequency.setTargetAtTime(45 + throttle * 95, t, 0.3);
      engineGain.gain.setTargetAtTime(on * (0.05 + throttle * 0.1), t, 0.2);
      wind.gain.setTargetAtTime(on * Math.min(0.15, airspeed / 900), t, 0.2);
      warn.gain.setTargetAtTime(on && stall && Math.floor(t * 4) % 2 ? 0.05 : 0, t, 0.01);
    },
  };
}
