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

/** A box on the map, in degrees. */
export interface Box {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/**
 * A box that holds everything this near to a place, for a database that searches by box. There
 * is none when it would reach a pole, or the line where the longitude jumps from 180 to -180.
 */
export function boxAround(
  { lon, lat }: Place,
  kilometers: number,
): Box | undefined {
  // A little more than asked for, because databases differ on the shape of the earth.
  const up = ((kilometers * 1.01) / FARTHEST_KM) * HALF_TURN;
  const nearestToPole = Math.abs(lat) + up;
  if (nearestToPole >= HALF_TURN / 2) {
    return undefined;
  }
  const aside = up / Math.cos(radians(nearestToPole));
  return Math.abs(lon) + aside >= HALF_TURN
    ? undefined
    : {
        west: lon - aside,
        south: lat - up,
        east: lon + aside,
        north: lat + up,
      };
}
