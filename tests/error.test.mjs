import test from "node:test";
import assert from "node:assert/strict";

import {
  buildErrorPagePayload,
  escapeInlineJson,
} from "../dist/modules/error.js";

test("buildErrorPagePayload uses status-specific copy for known errors", () => {
  assert.deepEqual(buildErrorPagePayload(404, "/missing"), {
    status: 404,
    path: "/missing",
    title: "404 - Not Found",
    headline: "Route nicht gefunden",
    message:
      "Die angeforderte Seite oder Ressource existiert hier nicht oder wurde verschoben.",
    hint: "Kontrolliere die URL oder gehe zur Startseite zurueck.",
  });
});

test("buildErrorPagePayload lets explicit detail override the headline", () => {
  const payload = buildErrorPagePayload(403, "/api/overpass", "Origin blocked");

  assert.equal(payload.headline, "Origin blocked");
  assert.equal(
    payload.message,
    "Die Anfrage wurde verstanden, aber der Zugriff auf diese Ressource ist nicht erlaubt.",
  );
});

test("buildErrorPagePayload falls back for unknown status codes", () => {
  const payload = buildErrorPagePayload(418, "/teapot");

  assert.equal(payload.title, "418 - HTTP Error");
  assert.equal(payload.headline, "HTTP 418");
  assert.equal(payload.path, "/teapot");
});

test("escapeInlineJson escapes HTML-significant characters", () => {
  assert.equal(
    escapeInlineJson('{"x":"<&>"}'),
    '{"x":"\\u003c\\u0026\\u003e"}',
  );
});
