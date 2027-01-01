/** Map, airports, teleport, missions and guidance. Needs Leaflet (global L). */
import { DEG, eulerFromQuat } from '../physics/math.js';
import { wrapDeg } from './autopilot.js';

const CSV = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
// [code, name, lat, lon, elevation m]; used if the world list cannot be downloaded.
const FALLBACK = [
  ['DTTA', 'Tunis Carthage', 36.851, 10.227, 7], ['DTNH', 'Enfidha', 36.076, 10.439, 6],
  ['DTTJ', 'Djerba', 33.875, 10.776, 6], ['LFPG', 'Paris Charles de Gaulle', 49.01, 2.548, 119],
  ['LFMN', 'Nice', 43.658, 7.216, 4], ['LTFM', 'Istanbul', 41.262, 28.728, 99],
  ['EGLL', 'London Heathrow', 51.47, -0.454, 25], ['LIRF', 'Roma Fiumicino', 41.8, 12.25, 4],
  ['OMDB', 'Dubai', 25.253, 55.364, 19], ['KJFK', 'New York JFK', 40.64, -73.78, 4],
];

export function distanceKm(a, b, c, d) {
  const p = (c - a) * DEG, l = (d - b) * DEG;
  const h = Math.sin(p / 2) ** 2 + Math.cos(a * DEG) * Math.cos(c * DEG) * Math.sin(l / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export function bearing(a, b, c, d) {
  const l = (d - b) * DEG;
  return (Math.atan2(Math.sin(l) * Math.cos(c * DEG),
    Math.cos(a * DEG) * Math.sin(c * DEG) - Math.sin(a * DEG) * Math.cos(c * DEG) * Math.cos(l)) / DEG + 360) % 360;
}
function greatCircle(a, b) {
  const A = Cesium.Cartographic.fromDegrees(a[1], a[0]), B = Cesium.Cartographic.fromDegrees(b[1], b[0]);
  const g = new Cesium.EllipsoidGeodesic(A, B);
  return Array.from({ length: 101 }, (_, i) => {
    const c = g.interpolateUsingFraction(i / 100);
    return [c.latitude / DEG, c.longitude / DEG];
  });
}
function parseCsv(text) {
  const rows = text.split('\n').map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)]
    .map((m) => m[1].replace(/^"|"\r?$/g, '')));
  const col = (n) => rows[0].indexOf(n);
  const [type, ident, name, lat, lon, elev] = ['type', 'ident', 'name', 'latitude_deg', 'longitude_deg', 'elevation_ft'].map(col);
  return rows.slice(1).filter((r) => r[type] === 'large_airport' || r[type] === 'medium_airport')
    .map((r) => [r[ident], r[name], +r[lat], +r[lon], (+r[elev] || 0) * 0.3048]);
}

export function createNav({ viewer, spawn, teleport, notify }) {
  const map = L.map('map', { preferCanvas: true, keyboard: false }).setView([spawn.latitudeDeg, spawn.longitudeDeg], 8);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
  const plane = L.marker([spawn.latitudeDeg, spawn.longitudeDeg], {
    icon: L.divIcon({ className: 'planeIcon', html: '<span>▲</span>', iconSize: [22, 22] }),
  }).addTo(map);
  const trail = L.polyline([], { color: '#1e6bff', weight: 2 }).addTo(map);
  const list = document.getElementById('airports');
  const dots = L.layerGroup().addTo(map);
  let airports = [], mission = null, line, entity, last = 0, lastPoint = 0;

  function show(data) {
    airports = data;
    dots.clearLayers();
    list.replaceChildren(...data.map((a) => new Option(`${a[0]} ${a[1]}`)));
    for (const a of data) {
      L.circleMarker([a[2], a[3]], { radius: 3, color: '#0a7d4f' })
        .bindTooltip(`${a[0]} ${a[1]}`).on('click', (e) => { L.DomEvent.stop(e); popup(a[2], a[3], a); }).addTo(dots);
    }
  }
  show(FALLBACK);
  fetch(CSV).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((t) => show(parseCsv(t)))
    .catch(() => notify('Liste mta3 el matarat ma t7allitch, fama ken el matarat el kbar'));

  function popup(lat, lon, airport) {
    const box = document.createElement('div');
    box.textContent = airport ? `${airport[0]} ${airport[1]} ` : 'Teleport: ';
    const add = (label, run) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { map.closePopup(); run(); };
      box.append(b);
    };
    for (const alt of [0, 1000, 5000, 10000]) add(`${alt} m`, () => { trail.setLatLngs([]); teleport(lat, lon, alt); });
    if (airport) add('Mission lel matar hedha', () => start(airport));
    L.popup().setLatLng([lat, lon]).setContent(box).openOn(map);
  }
  map.on('click', (e) => { const p = e.latlng.wrap(); popup(p.lat, p.lng); });

  function start(to) {
    const at = plane.getLatLng();
    mission = to;
    const points = greatCircle([at.lat, at.lng], [to[2], to[3]]);
    line?.remove();
    line = L.polyline(points, { color: '#ff3fa4', weight: 3 }).addTo(map);
    map.fitBounds(line.getBounds());
    if (entity) viewer.entities.remove(entity);
    entity = viewer.entities.add({ polyline: {
      positions: Cesium.Cartesian3.fromDegreesArray(points.flatMap(([a, b]) => [b, a])),
      clampToGround: true, width: 4, material: Cesium.Color.HOTPINK } });
    notify(`Mission: ${to[1]} (${Math.round(distanceKm(at.lat, at.lng, to[2], to[3]))} km)`);
  }
  document.getElementById('dest').addEventListener('change', (e) => {
    const found = airports.find((a) => `${a[0]} ${a[1]}` === e.target.value);
    if (found) start(found);
    e.target.blur();
  });

  /** Returns what the autopilot should follow, or null without a mission. */
  return function update(state, now) {
    const lat = state.latitude / DEG, lon = state.longitude / DEG;
    const yaw = eulerFromQuat(state.attitude).yaw / DEG;
    plane.setLatLng([lat, lon]);
    const icon = plane.getElement()?.firstChild;
    if (icon) icon.style.transform = `rotate(${yaw}deg)`;
    if (now - lastPoint > 2000) { lastPoint = now; trail.addLatLng([lat, lon]); }
    if (!mission) return null;
    const km = distanceKm(lat, lon, mission[2], mission[3]);
    const heading = bearing(lat, lon, mission[2], mission[3]);
    const altitude = Math.min(3000, mission[4] + 150 + Math.max(0, km - 5) * 50);
    const speed = km < 25 ? 45 : 90;
    if (km < 3 && state.height - mission[4] < 300) {
      notify(`Wselt ${mission[1]}! Habbet el train w el flaps w a7bet`);
      mission = null;
      return null;
    }
    if (now - last > 8000) {
      last = now;
      const turn = wrapDeg(heading - yaw), dh = altitude - state.height;
      const tips = [];
      if (Math.abs(turn) > 10) tips.push(`Dour ${Math.round(Math.abs(turn))}° 3al ${turn > 0 ? 'limin' : 'lisar'}`);
      if (Math.abs(dh) > 200) tips.push(dh > 0 ? 'Tla3 akther' : 'Na9es fel ertife3');
      if (state.airspeed > speed + 15) tips.push('Na9es sor3tek');
      if (state.airspeed < speed - 15) tips.push('Zid fi sor3tek');
      notify(`${tips.join(' · ') || 'Mrigel, kammel hakka'} (${Math.round(km)} km)`);
    }
    return { heading, altitude, speed };
  };
}
