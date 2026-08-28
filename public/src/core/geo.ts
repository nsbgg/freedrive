import {
  GERMAN_HIGHWAY_SPEED_FALLBACKS,
  SPEED_FALLBACKS,
} from "./constants.js";
import { toDegrees, toRadians } from "./math.js";
import type { LngLat, OverpassGeometryPoint, OverpassWay } from "./types";

export function parseSpeed(
  value: string | number | null | undefined,
): number | null {
  if (!value) return null;
  // const lookup = SPEED_FALLBACKS[String(value)];
  // if (lookup !== undefined) return lookup;
  const numeric = Number.parseInt(String(value), 10);
  return Number.isFinite(numeric) ? numeric : null;
}

export function parseSpeedFallback(
  value: string | number | null | undefined,
): number | null {
  if (!value) return null;
  const lookup = SPEED_FALLBACKS[String(value)];
  // console.log(`Parsing speed value: ${value}, lookup: ${lookup}`);
  if (lookup !== undefined) return lookup;
  const numeric = Number.parseInt(String(value), 10);
  return Number.isFinite(numeric) ? numeric : null;
}

export function getGermanDefaultSpeedLimit(
  highway: string | undefined,
  maxspeedType?: string,
): number | null {
  if (maxspeedType) {
    const typedLimit = parseSpeedFallback(maxspeedType);
    if (typedLimit !== null) return typedLimit;
  }
  return highway ? (GERMAN_HIGHWAY_SPEED_FALLBACKS[highway] ?? null) : null;
}

export function calculateBearing(start: LngLat, end: LngLat): number {
  const [lng1, lat1] = start.map(toRadians);
  const [lng2, lat2] = end.map(toRadians);
  const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function distanceToSegment(
  point: LngLat,
  start: LngLat,
  end: LngLat,
): number {
  const px = point[0];
  const py = point[1];
  const x1 = start[0];
  const y1 = start[1];
  const x2 = end[0];
  const y2 = end[1];
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);

  const t = Math.max(
    0,
    Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)),
  );
  const projectionX = x1 + t * dx;
  const projectionY = y1 + t * dy;
  return Math.hypot(px - projectionX, py - projectionY);
}

export function scoreWay(
  geometry: OverpassGeometryPoint[],
  coords: LngLat,
  heading: number,
): number {
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestHeading = heading;

  for (let index = 0; index < geometry.length - 1; index += 1) {
    const start: LngLat = [geometry[index].lon, geometry[index].lat];
    const end: LngLat = [geometry[index + 1].lon, geometry[index + 1].lat];
    const distance = distanceToSegment(coords, start, end);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestHeading = calculateBearing(start, end);
    }
  }

  const headingDelta = Math.min(
    Math.abs(bestHeading - heading),
    360 - Math.abs(bestHeading - heading),
  );
  return 100 - bestDistance * 700 - headingDelta * 0.35;
}

export function findBestSpeedLimit(
  ways: OverpassWay[],
  coords: LngLat,
  heading: number,
  currentSpeedLimit: number,
): number | null {
  let best: { score: number; speedLimit: number | null } | null = null;

  // check if all ways have the same speed limit
  const speedLimits = new Set(
    ways
      .map((way) => parseSpeed(way.tags?.maxspeed))
      .filter((limit) => limit !== null),
  );
  // console.log("Speed limits found:", Array.from(speedLimits));
  if (speedLimits.size === 1) {
    return Array.from(speedLimits)[0]!;
  }

  // otherwise, find the best way based on distance and heading
  for (const way of ways) {
    if (!Array.isArray(way.geometry) || way.geometry.length < 2) continue;
    if (!way.tags?.highway || !way.tags?.maxspeed) continue;
    const score = scoreWay(way.geometry, coords, heading);
    // console.log(
    //   `Way ${way.tags.highway} has score ${score} and speed limit ${way.tags.maxspeed}`,
    // );
    if (!best || score > best.score) {
      best = {
        score,
        speedLimit: parseSpeed(way.tags?.maxspeed),
      };
    }
    // console.log(`Way ${way.tags} has score ${score} and speed limit ${way.tags?.maxspeed}`);
  }

  return best?.speedLimit ?? null;
}

export function matchesAny(value: string, needles: string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}

export const findBestSpeedEstimate = (
  ways: OverpassWay[],
  coords: LngLat,
  heading: number,
): number => {
  let best: { score: number; speedLimit: number | null } | null = null;

  for (const way of ways) {
    if (!Array.isArray(way.geometry) || way.geometry.length < 2) continue;
    // console.log(`Evaluating way with tags: ${JSON.stringify(way.tags)}`);
    const score = scoreWay(way.geometry, coords, heading);
    const speedLimit = getGermanDefaultSpeedLimit(
      way.tags?.highway,
      way.tags?.["maxspeed:type"],
    );
    if (!best || score > best.score) {
      best = { score, speedLimit };
    }
  }

  return best?.speedLimit ?? 0;
};
