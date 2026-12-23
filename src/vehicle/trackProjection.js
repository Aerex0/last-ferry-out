const ITERATIONS = 3;
const CURVATURE_SPAN = 2;

/** Follows a world position along the track: road frame, curvature and track coordinates. */
export function createTrackProjection() {
  const centre = { x: 0, y: 0, z: 0 };
  const road = { s: 0, x: 0, yaw: 0, curvature: 0, forwardX: 0, forwardZ: -1, rightX: 1, rightZ: 0 };

  const orient = (track, s) => {
    road.yaw = track.yaw(s);
    road.forwardX = -Math.sin(road.yaw);
    road.forwardZ = -Math.cos(road.yaw);
    road.rightX = -road.forwardZ;
    road.rightZ = road.forwardX;
    track.toWorld(s, 0, 0, centre);
  };

  /** Finds the track point beside (x, z), searching from a nearby s. */
  road.project = (track, x, z, nearS) => {
    let s = nearS;
    for (let i = 0; i < ITERATIONS; i++) {
      orient(track, s);
      s += (x - centre.x) * road.forwardX + (z - centre.z) * road.forwardZ;
    }
    orient(track, s);
    road.s = s;
    road.x = (x - centre.x) * road.rightX + (z - centre.z) * road.rightZ;
    road.curvature = wrapAngle(track.yaw(s + CURVATURE_SPAN) - track.yaw(s - CURVATURE_SPAN)) / (2 * CURVATURE_SPAN);
  };
  return road;
}

export const wrapAngle = (angle) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));
