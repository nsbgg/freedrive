import { describe, expect, it } from "vitest";
import {
  calculateBearing,
  distanceToSegment,
  findBestSpeedLimit,
  parseSpeed,
  scoreWay,
} from "../src/core/geo.js";
import {
  lerpAngle,
  normalizeHeading,
  shortestAngleDelta,
} from "../src/core/math.js";
import type { OverpassWay } from "../src/core/types.js";

describe("speed parsing", () => {
  it("parses numeric speed strings and ignores non-numeric tags", () => {
    expect(parseSpeed("80")).toBe(80);
    expect(parseSpeed("80 mph")).toBe(80);
    expect(parseSpeed("DE:urban")).toBeNull();
    expect(parseSpeed("walk")).toBeNull();
    expect(parseSpeed("signals")).toBeNull();
    expect(parseSpeed(undefined)).toBeNull();
    expect(parseSpeed("unknown")).toBeNull();
  });
});

describe("geometry and heading behavior", () => {
  it("normalizes headings into 0..359", () => {
    expect(normalizeHeading(-10)).toBe(350);
    expect(normalizeHeading(370)).toBe(10);
  });

  it("computes shortest angle delta and interpolation", () => {
    expect(shortestAngleDelta(350, 10)).toBe(20);
    expect(shortestAngleDelta(10, 350)).toBe(-20);
    expect(lerpAngle(350, 10, 0.5)).toBe(0);
  });

  it("calculates bearing and segment distance compatibly", () => {
    const east = calculateBearing([7, 50], [8, 50]);
    expect(east).toBeGreaterThan(80);
    expect(east).toBeLessThan(100);

    const distance = distanceToSegment([1, 1], [0, 0], [2, 0]);
    expect(distance).toBeCloseTo(1, 10);
  });
});

describe("speed limit selection", () => {
  it("returns the shared limit immediately when every parsed way matches", () => {
    const ways: OverpassWay[] = [
      { tags: { highway: "residential", maxspeed: "30" } },
      { tags: { highway: "service", maxspeed: "30" } },
    ];

    expect(findBestSpeedLimit(ways, [7.0, 50.0], 0, 50)).toBe(30);
  });

  it("prefers the best scored nearby way", () => {
    const ways: OverpassWay[] = [
      {
        geometry: [
          { lon: 7.0, lat: 50.0 },
          { lon: 7.0, lat: 50.01 },
        ],
        tags: { highway: "residential", maxspeed: "30" },
      },
      {
        geometry: [
          { lon: 7.001, lat: 50.0 },
          { lon: 7.001, lat: 50.01 },
        ],
        tags: { highway: "primary", maxspeed: "70" },
      },
    ];

    const limit = findBestSpeedLimit(ways, [7.0009, 50.005], 0, 50);
    expect(limit).toBe(70);
  });

  it("falls back to current limit when no geometry can be scored", () => {
    const ways: OverpassWay[] = [{ tags: { maxspeed: "20" } }];
    expect(findBestSpeedLimit(ways, [7.5, 50.3], 90, 50)).toBe(50);
  });

  it("uses score penalties for distance and heading delta", () => {
    const aligned = scoreWay(
      [
        { lon: 7, lat: 50 },
        { lon: 7, lat: 51 },
      ],
      [7, 50.2],
      0,
    );
    const opposite = scoreWay(
      [
        { lon: 7, lat: 50 },
        { lon: 7, lat: 51 },
      ],
      [7, 50.2],
      180,
    );

    expect(aligned).toBeGreaterThan(opposite);
  });
});
