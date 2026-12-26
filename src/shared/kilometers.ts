// How far two places are from each other. Databases measure on different shapes of the earth,
// so the answer comes from here, and is the same with every one.

import type { Place } from './records.ts';

/** The mean radius of the earth, as the International Union of Geodesy and Geophysics has it. */
const RADIUS_KM = 6371.0088;

const HALF_TURN = 180;
const radians = (degrees: number): number => (degrees * Math.PI) / HALF_TURN;

const haversine = (angle: number): number => Math.sin(angle / 2) ** 2;

/** The kilometers between two places, over the ground of an earth that is a ball. */
export function kilometersBetween(one: Place, other: Place): number {
  const share =
    haversine(radians(other.lat - one.lat)) +
    Math.cos(radians(one.lat)) *
      Math.cos(radians(other.lat)) *
      haversine(radians(other.lon - one.lon));
  // Rounding can bring two opposite places a hair above 1, where there is no angle.
  return 2 * RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, share)));
}

/** Half of the way around: no two places are farther apart. */
export const FARTHEST_KM = RADIUS_KM * Math.PI;
