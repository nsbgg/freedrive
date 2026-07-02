import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateBearing,
  distanceToSegment,
  findBestSpeedLimit,
  parseSpeed,
  scoreWay,
} from "../public/dist/core/geo.js";
import {
  lerpAngle,
  normalizeHeading,
  shortestAngleDelta,
} from "../public/dist/core/math.js";

test("parseSpeed parses numeric values and ignores non-numeric tags", () => {
  assert.equal(parseSpeed("80"), 80);
  assert.equal(parseSpeed("80 mph"), 80);
  assert.equal(parseSpeed("DE:urban"), null);
  assert.equal(parseSpeed("walk"), null);
  assert.equal(parseSpeed("signals"), null);
  assert.equal(parseSpeed(undefined), null);
  assert.equal(parseSpeed("unknown"), null);
});

test("heading helpers normalize and interpolate across 360 degrees", () => {
  assert.equal(normalizeHeading(-10), 350);
  assert.equal(normalizeHeading(370), 10);
  assert.equal(shortestAngleDelta(350, 10), 20);
  assert.equal(shortestAngleDelta(10, 350), -20);
  assert.equal(lerpAngle(350, 10, 0.5), 0);
});

test("geometry helpers calculate bearing and segment distance", () => {
  const east = calculateBearing([7, 50], [8, 50]);
  assert.ok(east > 80 && east < 100);

  const distance = distanceToSegment([1, 1], [0, 0], [2, 0]);
  assert.equal(distance, 1);
});

test("findBestSpeedLimit returns the shared parsed limit immediately", () => {
  const ways = [
    { tags: { highway: "residential", maxspeed: "30" } },
    { tags: { highway: "service", maxspeed: "30" } },
  ];

  assert.equal(findBestSpeedLimit(ways, [7.0, 50.0], 0, 50), 30);
});

test("findBestSpeedLimit prefers the best scored nearby way", () => {
  const ways = [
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

  assert.equal(findBestSpeedLimit(ways, [7.0009, 50.005], 0, 50), 70);
});

test("findBestSpeedLimit returns a shared parsed limit even without geometry", () => {
  const ways = [{ tags: { maxspeed: "20" } }];
  assert.equal(findBestSpeedLimit(ways, [7.5, 50.3], 90, 50), 20);
});

test("findBestSpeedLimit returns null when no parsed or scorable way exists", () => {
  const ways = [{ tags: { highway: "service", maxspeed: "signals" } }];
  assert.equal(findBestSpeedLimit(ways, [7.5, 50.3], 90, 50), null);
});

test("scoreWay penalizes heading mismatch", () => {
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

  assert.ok(aligned > opposite);
});

test("findBestSpeedLimit prefers the best scored nearby way", () => {
  const ways = [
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

  assert.equal(findBestSpeedLimit(ways, [7.0009, 50.005], 0, 50), 70);
});

test("findBestSpeedLimit falls back when no way can be scored", () => {
  const ways = [{ tags: { highway: "service", maxspeed: "signals" } }];
  assert.equal(findBestSpeedLimit(ways, [7.5, 50.3], 90, 50), null);
});

test("scoreWay penalizes heading mismatch", () => {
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

  assert.ok(aligned > opposite);
});
