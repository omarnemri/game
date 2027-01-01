/** Wires the modules together and runs the simulation loop. */
import { SPAWN, AIRCRAFT, SIM, CAMERA } from './config.js';
import { createState, step } from './physics/flightModel.js';
import { DEG, clamp, eulerFromQuat, quatFromEuler } from './physics/math.js';
import { createKeyboard } from './controls/keyboard.js';
import { loadAircraft, aircraftTransform } from './aircraft/aircraft.js';
import { createChaseCamera } from './camera/chaseCamera.js';
import { createWorld, terrainHeight } from './world/world.js';
import { runStartScreen, forgetToken } from './ui/startScreen.js';
import { createTelemetry } from './ui/telemetry.js';
import { createAutopilot } from './extras/autopilot.js';
import { createScenery, createSound } from './extras/scenery.js';
import { createNav } from './extras/nav.js';

const byId = (id) => document.getElementById(id);
const message = byId('message');
let toastTimer;

function showMessage(text) {
  message.textContent = text;
  message.hidden = !text;
}
function notify(text) {
  byId('toast').textContent = text;
  byId('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { byId('toast').hidden = true; }, 6000);
}

async function main() {
  const viewer = await runStartScreen((token) => createWorld('cesiumContainer', token));

  let state = createState(SPAWN);
  // Put your own licensed airliner model at assets/custom.glb to replace the default.
  const model = await loadAircraft(viewer.scene, 'assets/custom.glb', state)
    .catch(() => loadAircraft(viewer.scene, 'assets/airliner.glb', state));
  const camera = createChaseCamera(viewer, CAMERA);
  const telemetry = createTelemetry(byId('telemetry'));
  const scenery = createScenery(viewer);
  const sound = createSound();
  const autopilot = createAutopilot();
  const ap = {};
  const syncAp = () => Object.assign(ap, { heading: input('apHdg'), altitude: input('apAlt'), speed: input('apSpd') });
  for (const id of ['apHdg', 'apAlt', 'apSpd']) {
    byId(id).addEventListener('change', (e) => { syncAp(); e.target.blur(); });
  }

  let paused = true, crashed = false, accumulator = 0;
  let flaps = 0, gear = true, brakes = false, spoiler = false, apOn = false;
  const input = (id) => Number(byId(id).value) || 0;

  const status = () => {
    byId('status').textContent = `Flaps ${flaps}/4 | Gear ${gear ? 'habet' : 'tale3'} | Brakes ${brakes ? 'ON' : 'off'} | Spoiler ${spoiler ? 'ON' : 'off'} | AP ${apOn ? 'ON' : 'off'}`;
  };
  const act = (fn) => () => { fn(); status(); };
  function setAutopilot(on) {
    apOn = on;
    if (on) {
      byId('apHdg').value = Math.round((eulerFromQuat(state.attitude).yaw / DEG + 360) % 360);
      byId('apAlt').value = Math.round(state.height);
      byId('apSpd').value = Math.round(Math.max(state.airspeed, 60));
      syncAp();
      autopilot.reset();
    } else {
      Object.assign(keyboard.controls, { pitch: 0, roll: 0, yaw: 0 });
    }
  }

  const keyboard = createKeyboard({
    Space: () => {
      sound.start();
      if (crashed) return;
      paused = !paused;
      showMessage(paused ? 'Paused — press Space' : '');
    },
    KeyR: restart,
    KeyH: () => { byId('help').hidden = !byId('help').hidden; },
    KeyF: act(() => { flaps = Math.min(4, flaps + 1); }),
    KeyV: act(() => { flaps = Math.max(0, flaps - 1); }),
    KeyG: act(() => { gear = !gear; }),
    KeyB: act(() => { brakes = !brakes; }),
    KeyX: act(() => { spoiler = !spoiler; }),
    KeyP: act(() => setAutopilot(!apOn)),
    KeyC: () => { model.show = !camera.toggle(); },
    KeyM: () => sound.toggle(),
    KeyN: () => { byId('map').hidden = !byId('map').hidden; },
  });

  function place(latDeg, lonDeg, height, speed, headingDeg) {
    state = createState({ latitudeDeg: latDeg, longitudeDeg: lonDeg, heightM: height, headingDeg, speedMps: speed, throttle: speed ? 0.7 : 0 });
    keyboard.reset(state.throttle);
    camera.reset();
    accumulator = 0;
    crashed = false;
    paused = true;
    apOn = false;
    gear = speed === 0;
    brakes = false;
    flaps = 0;
    spoiler = false;
    status();
    showMessage('Press Space to fly');
  }
  function restart() {
    place(SPAWN.latitudeDeg, SPAWN.longitudeDeg, SPAWN.heightM, SPAWN.speedMps, SPAWN.headingDeg);
  }
  async function teleport(lat, lon, alt) {
    const heading = eulerFromQuat(state.attitude).yaw / DEG;
    const point = Cesium.Cartographic.fromDegrees(lon, lat);
    try {
      await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, [point]);
    } catch {
      notify('Teleport ma najjemch, 3awed jarreb');
      return;
    }
    place(lat, lon, point.height + Math.max(alt, SIM.gearHeightM), alt === 0 ? 0 : alt >= 5000 ? 100 : 70, heading);
  }

  const navigate = createNav({ viewer, spawn: SPAWN, teleport, notify });
  scenery.addBots(SPAWN.latitudeDeg, SPAWN.longitudeDeg);
  byId('hour').addEventListener('input', (e) => scenery.setHour(Number(e.target.value)));
  byId('hour').addEventListener('change', (e) => e.target.blur());

  byId('telemetry').hidden = false;
  byId('help').hidden = false;
  byId('bar').hidden = false;
  byId('forgetToken').addEventListener('click', () => {
    forgetToken();
    location.reload();
  });
  restart();

  let previous = performance.now();
  viewer.scene.preUpdate.addEventListener(() => {
    const now = performance.now();
    const dt = Math.min((now - previous) / 1000, SIM.maxFrameS);
    previous = now;

    const ground = terrainHeight(viewer, state.latitude, state.longitude);
    const floor = ground === undefined ? undefined : ground + SIM.gearHeightM;
    const target = navigate(state, now);

    if (!paused && !crashed) {
      const controls = keyboard.update(dt);
      // Stronger engine than the trainer so 10000 m is flyable; flaps, gear and spoiler change lift and drag.
      const craft = {
        ...AIRCRAFT, maxPowerW: 600000, maxStaticThrustN: 6000,
        cl0: AIRCRAFT.cl0 + flaps * 0.12 - (spoiler ? 0.25 : 0),
        clMax: AIRCRAFT.clMax + flaps * 0.15,
        cd0: AIRCRAFT.cd0 + flaps * 0.012 + (gear ? 0.015 : 0) + (spoiler ? 0.06 : 0),
      };
      if (apOn && target && byId('apNav').checked) {
        byId('apHdg').value = Math.round(target.heading);
        byId('apAlt').value = Math.round(target.altitude);
        byId('apSpd').value = target.speed;
        syncAp();
      }
      accumulator += dt * input('warp');
      while (accumulator >= SIM.fixedStepS && !crashed) {
        accumulator -= SIM.fixedStepS;
        if (apOn) autopilot(state, controls, ap, SIM.fixedStepS);
        step(state, controls, craft, SIM.fixedStepS);
        if (floor !== undefined && state.height <= floor) touchGround(controls, floor, SIM.fixedStepS);
      }
    }

    if (model.ready) {
      const legs = model.getNode('gear');
      if (legs) legs.show = gear;
    }
    scenery.cloudsAround(state.latitude / DEG, state.longitude / DEG);
    sound.update(state.throttle, state.airspeed, state.alpha > 0.24 && state.airspeed > 10, !paused && !crashed);
    const { position, modelMatrix } = aircraftTransform(state);
    model.modelMatrix = modelMatrix;
    camera.update(state, position, dt);
    telemetry(state, ground, dt);
  });

  /** Gentle touchdown with gear down rolls; anything else is a crash. */
  function touchGround(controls, floor, dt) {
    const { roll, pitch, yaw } = eulerFromQuat(state.attitude);
    if (!gear || state.velocity[2] > 4 || Math.abs(roll) > 0.2 || pitch < -0.1) {
      crashed = true;
      state.height = floor;
      showMessage('Hit the ground — press R to restart');
      return;
    }
    state.height = floor;
    const heading = yaw + controls.yaw * 0.4 * dt;
    state.attitude = quatFromEuler(0, clamp(pitch, 0, 0.25), heading);
    state.rates = [0, pitch <= 0 ? Math.max(state.rates[1], 0) : state.rates[1], 0];
    const speed = Math.max(0, Math.hypot(state.velocity[0], state.velocity[1]) - (brakes ? 4 : 0.2) * dt);
    state.velocity = [speed * Math.cos(heading), speed * Math.sin(heading), Math.min(state.velocity[2], 0)];
  }
}

main().catch((error) => {
  console.error(error);
  showMessage(`Startup failed: ${error?.message ?? error}`);
});
