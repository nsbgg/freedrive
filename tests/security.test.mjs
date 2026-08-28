import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-chars";
process.env.DB_ENCRYPTION_KEY = "test-db-key-that-is-at-least-32-chars";

test("JWT tokens are signed and reject tampering", async () => {
  const auth = await import("../dist/modules/auth.js");
  const token = await auth.generateAuthToken(
    "user-1",
    "user@example.com",
    "Test User",
    process.env.JWT_SECRET,
  );

  const session = await auth.verifyAuthToken(token.accessToken, process.env.JWT_SECRET);
  assert.equal(session.userId, "user-1");

  const tampered = `${token.accessToken.slice(0, -1)}x`;
  assert.equal(await auth.verifyAuthToken(tampered, process.env.JWT_SECRET), null);
});

test("state-changing API requests require the CSRF header", async (t) => {
  const { app } = await import("../dist/app.js");
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const firstResponse = await fetch(`${baseUrl}/api/auth/profile`);
  const setCookie = firstResponse.headers.get("set-cookie");
  assert.match(setCookie || "", /csrfToken=/);
  const csrfCookie = setCookie.split(";")[0];

  const rejected = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: csrfCookie },
  });
  assert.equal(rejected.status, 403);

  const accepted = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: csrfCookie,
      "X-CSRF-Token": decodeURIComponent(csrfCookie.slice("csrfToken=".length)),
    },
  });
  assert.equal(accepted.status, 200);
});
