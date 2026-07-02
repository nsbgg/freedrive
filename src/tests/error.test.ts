import { describe, expect, it } from "vitest";
import {
  buildErrorPagePayload,
  escapeInlineJson,
} from "../modules/error.js";

describe("error page payloads", () => {
  it("uses status-specific copy for known HTTP errors", () => {
    const payload = buildErrorPagePayload(404, "/missing");

    expect(payload).toEqual({
      status: 404,
      path: "/missing",
      title: "404 - Not Found",
      headline: "Route nicht gefunden",
      message:
        "Die angeforderte Seite oder Ressource existiert hier nicht oder wurde verschoben.",
      hint: "Kontrolliere die URL oder gehe zur Startseite zurueck.",
    });
  });

  it("lets explicit detail override the default headline", () => {
    const payload = buildErrorPagePayload(403, "/api/overpass", "Origin blocked");

    expect(payload.headline).toBe("Origin blocked");
    expect(payload.message).toBe(
      "Die Anfrage wurde verstanden, aber der Zugriff auf diese Ressource ist nicht erlaubt.",
    );
  });

  it("falls back to a generic payload for unknown status codes", () => {
    const payload = buildErrorPagePayload(418, "/teapot");

    expect(payload.title).toBe("418 - HTTP Error");
    expect(payload.headline).toBe("HTTP 418");
    expect(payload.path).toBe("/teapot");
  });
});

describe("inline JSON escaping", () => {
  it("escapes HTML-significant characters for inline script usage", () => {
    expect(escapeInlineJson('{"x":"<&>"}')).toBe(
      '{"x":"\\u003c\\u0026\\u003e"}',
    );
  });
});
