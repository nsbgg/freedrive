export function lerp(start: number, end: number, factor: number): number {
  return start + (end - start) * factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function shortestAngleDelta(start: number, end: number): number {
  return ((end - start + 540) % 360) - 180;
}

export function normalizeHeading(value: number): number {
  return ((value % 360) + 360) % 360;
}

export function lerpAngle(start: number, end: number, factor: number): number {
  return normalizeHeading(start + shortestAngleDelta(start, end) * factor);
}

export function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function toDegrees(value: number): number {
  return (value * 180) / Math.PI;
}

export function timeout(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
