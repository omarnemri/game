/** Creates the Cesium viewer with World Terrain and satellite imagery. */

export async function createWorld(containerId, token) {
  Cesium.Ion.defaultAccessToken = token;

  // Loaded before the viewer so a bad token fails here, with a clear error.
  const [terrainProvider, imageryProvider] = await Promise.all([
    Cesium.createWorldTerrainAsync({ requestVertexNormals: true }),
    Cesium.createWorldImageryAsync(),
  ]);

  const viewer = new Cesium.Viewer(containerId, {
    terrainProvider,
    baseLayer: new Cesium.ImageryLayer(imageryProvider),
    animation: false,
    baseLayerPicker: false,
    fullscreenButton: false,
    geocoder: false,
    homeButton: false,
    infoBox: false,
    navigationHelpButton: false,
    sceneModePicker: false,
    selectionIndicator: false,
    timeline: false,
  });
  viewer.scene.globe.depthTestAgainstTerrain = true;

  // Starts late morning; the time slider changes it.
  const time = new Date();
  time.setUTCHours(10, 30, 0, 0);
  viewer.clock.currentTime = Cesium.JulianDate.fromDate(time);
  viewer.clock.shouldAnimate = false;

  return viewer;
}

/** Terrain height under a position, or undefined while tiles are still loading. */
export function terrainHeight(viewer, latitude, longitude) {
  return viewer.scene.globe.getHeight(new Cesium.Cartographic(longitude, latitude));
}
