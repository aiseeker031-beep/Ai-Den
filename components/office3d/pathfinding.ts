import type { OfficeZone, Vec3 } from '@/lib/types';
import { CENTRAL_BOARD_POS } from '@/lib/default-workforce';

/**
 * Pure corridor pathfinder between offices or to the central task board.
 * Ensures agents exit through their own sliding glass doorway into the wide central
 * boulevard (Z = ±3.4) before turning toward their destination door, never clipping through walls.
 */
export function computeOfficeWaypoints(
  fromOffice: OfficeZone,
  toOffice: OfficeZone,
): Vec3[] {
  const fromCorridorZ = fromOffice.deskPosition.z < 0 ? -3.4 : 3.4;
  const toCorridorZ = toOffice.deskPosition.z < 0 ? -3.4 : 3.4;

  const waypoints: Vec3[] = [
    { x: fromOffice.standPosition.x, y: 0, z: fromOffice.standPosition.z },
    { x: fromOffice.doorPosition.x, y: 0, z: fromOffice.doorPosition.z },
    { x: fromOffice.doorPosition.x, y: 0, z: fromCorridorZ },
  ];

  // If crossing between north and south wings, route cleanly around central collaboration island
  if (fromCorridorZ !== toCorridorZ) {
    const crossX = Math.abs(toOffice.doorPosition.x) > 3.5 ? toOffice.doorPosition.x : fromOffice.doorPosition.x >= 0 ? 4.4 : -4.4;
    if (Math.abs(crossX - fromOffice.doorPosition.x) > 0.25) {
      waypoints.push({ x: crossX, y: 0, z: fromCorridorZ });
    }
    waypoints.push({ x: crossX, y: 0, z: toCorridorZ });
  }

  waypoints.push(
    { x: toOffice.doorPosition.x, y: 0, z: toCorridorZ },
    { x: toOffice.doorPosition.x, y: 0, z: toOffice.doorPosition.z },
    { x: toOffice.standPosition.x, y: 0, z: toOffice.standPosition.z },
  );

  return deduplicateWaypoints(waypoints);
}

export function computeTaskBoardWaypoints(fromOffice: OfficeZone): Vec3[] {
  const corridorZ = fromOffice.deskPosition.z < 0 ? -3.4 : 3.4;
  return deduplicateWaypoints([
    { x: fromOffice.standPosition.x, y: 0, z: fromOffice.standPosition.z },
    { x: fromOffice.doorPosition.x, y: 0, z: fromOffice.doorPosition.z },
    { x: fromOffice.doorPosition.x, y: 0, z: corridorZ },
    { x: CENTRAL_BOARD_POS.x, y: 0, z: corridorZ },
    { x: CENTRAL_BOARD_POS.x, y: 0, z: CENTRAL_BOARD_POS.z - 1.35 },
  ]);
}

function deduplicateWaypoints(pts: Vec3[]): Vec3[] {
  const result: Vec3[] = [];
  for (const pt of pts) {
    const prev = result[result.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.z - prev.z) > 0.08) {
      result.push(pt);
    }
  }
  return result;
}

export function computePathLength(pts: Vec3[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return len;
}
