/** Loads the aircraft glTF and places it in the world each frame. */
import { rotationMatrix } from '../physics/math.js';

/**
 * Convert the physics state into Cesium coordinates.
 * Returns the ECEF position and the model matrix (model x = nose, y = left, z = up).
 */
export function aircraftTransform(state) {
  const position = Cesium.Cartesian3.fromRadians(state.longitude, state.latitude, state.height);
  const enuToFixed = Cesium.Transforms.eastNorthUpToFixedFrame(position);
  const body = rotationMatrix(state.attitude);

  // Body axis (NED components) -> ECEF direction via East-North-Up.
  const toFixed = (column, sign) => {
    const enu = new Cesium.Cartesian3(sign * body[1][column], sign * body[0][column], -sign * body[2][column]);
    return Cesium.Matrix4.multiplyByPointAsVector(enuToFixed, enu, new Cesium.Cartesian3());
  };
  const forward = toFixed(0, 1);
  const left = toFixed(1, -1);
  const up = toFixed(2, -1);

  const rotation = new Cesium.Matrix3(
    forward.x, left.x, up.x,
    forward.y, left.y, up.y,
    forward.z, left.z, up.z,
  );
  return { position, modelMatrix: Cesium.Matrix4.fromRotationTranslation(rotation, position) };
}

export async function loadAircraft(scene, url, state) {
  const model = await Cesium.Model.fromGltfAsync({
    url,
    modelMatrix: aircraftTransform(state).modelMatrix,
  });
  return scene.primitives.add(model);
}
