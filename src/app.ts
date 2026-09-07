import express from "express";
import fs from "node:fs";
import path from "path";
import logger from "morgan";
import cookieParser from "cookie-parser";
import bodyParser from "body-parser";
import { fileURLToPath } from "url";
import crypto from "crypto";
import helmet from "helmet";

import * as helper from "./modules/helper.js";
import * as error from "./modules/error.js";
import { authRouter } from "./modules/authRoutes.js";
import { recordSecurityEvent } from "./modules/securityMonitoring.js";
import * as db from "./modules/database.js";

export var app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const __root = path.join(__dirname, "../");

const defaultAllowedOriginPatterns = [
  "^http://localhost:\\d+$",
  "^https://localhost:\\d+$",
  "^http://127\\.0\\.0\\.1:\\d+$",
  "^https://127\\.0\\.0\\.1:\\d+$",
];

const allowedOriginPatterns = (
  process.env.ALLOWED_ORIGIN_PATTERNS || defaultAllowedOriginPatterns.join(",")
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)
  .map((pattern) => new RegExp(pattern, "i"));

const overpassProxyUserAgent =
  process.env.OVERPASS_PROXY_USER_AGENT ||
  "FreeDrive/1.0 (+https://freedrive.noahsbeller.de)";
const configuredOverpassTimeoutMs = Number(process.env.OVERPASS_PROXY_TIMEOUT_MS || 120_000);
const overpassProxyTimeoutMs = Number.isFinite(configuredOverpassTimeoutMs)
  ? Math.max(10_000, configuredOverpassTimeoutMs)
  : 120_000;

app.set("env", process.env.NODE_ENV || "production");
app.use(
  helmet({
    // The map styles and external tile providers require controlled external
    // resources; CSP is configured separately for the deployed frontend.
    contentSecurityPolicy: false,
  }),
);
app.use(logger("dev"));
// Profile pictures are sent as base64 JSON and are limited to 1 MB of image
// data, so allow room for the encoded payload and JSON overhead.
app.use(bodyParser.json({ limit: "2mb" }));
app.use(bodyParser.urlencoded({ extended: false }));
app.use(cookieParser());
const csrfCookieOptions = {
  httpOnly: false,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};
const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Double-submit cookie protection for every state-changing API request.
// The token is intentionally readable by the same-origin frontend so it can
// be copied into the X-CSRF-Token header; a cross-site form cannot read it.
app.use((req, res, next) => {
  const csrfCookie = req.cookies?.csrfToken as string | undefined;
  const csrfToken = csrfCookie || crypto.randomBytes(32).toString("base64url");
  if (!csrfCookie) res.cookie("csrfToken", csrfToken, csrfCookieOptions);

  if (req.path.startsWith("/api/") && unsafeMethods.has(req.method)) {
    const headerToken = req.get("X-CSRF-Token");
    const expected = Buffer.from(csrfToken);
    const provided = Buffer.from(headerToken || "");
    const valid =
      expected.length === provided.length &&
      crypto.timingSafeEqual(expected, provided);
    if (!valid) {
      recordSecurityEvent("security.csrf.denied", req, { status: 403 });
      res.status(403).json({ error: "Invalid CSRF token" });
      return;
    }
  }
  next();
});
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const isAllowedOrigin =
    typeof origin === "string" &&
    allowedOriginPatterns.some((pattern) => pattern.test(origin));

  if (isAllowedOrigin) {
    res.header("Access-Control-Allow-Origin", origin);
    res.header("Vary", "Origin");
    res.header(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    );
    res.header(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-CSRF-Token, CF-Access-Client-Id, CF-Access-Client-Secret",
    );
  }

  if (req.method === "OPTIONS") {
    if (isAllowedOrigin) {
      res.sendStatus(204);
      return;
    }
    res.sendStatus(403);
    return;
  }

  next();
});
app.use(express.static(path.join(__root, "public")));

// MARK: Routing
app.get("/", async (req, res) => {
  res.sendFile(path.join(__root, "public", "index.html"));
});

// MARK: API
app.use("/api/auth", authRouter);

function diagnosticsAuthorized(req: express.Request): boolean {
  const configuredToken = process.env.DIAGNOSTICS_TOKEN?.trim();
  const providedToken = req.get("X-Diagnostics-Token") || "";
  if (!configuredToken || !providedToken) return false;
  const expected = Buffer.from(configuredToken);
  const provided = Buffer.from(providedToken);
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided);
}

app.get("/api/diagnostics", (req, res) => {
  if (!diagnosticsAuthorized(req)) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const checkPath = (relativePath: string, required = true) => {
    const absolutePath = path.join(__root, relativePath);
    try {
      fs.accessSync(absolutePath, fs.constants.R_OK);
      return { required, exists: true, readable: true };
    } catch {
      return { required, exists: fs.existsSync(absolutePath), readable: false };
    }
  };

  try {
    const database = db.getDatabaseDiagnostics();
    const checks = {
      projectRoot: { path: __root, exists: fs.existsSync(__root) },
      env: {
        exists: fs.existsSync(path.join(__root, ".env")),
        jwtConfigured: Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32),
        databaseKeyConfigured: Boolean(process.env.DB_ENCRYPTION_KEY && process.env.DB_ENCRYPTION_KEY.length >= 32),
      },
      files: {
        public: checkPath("public"),
        index: checkPath(path.join("public", "index.html")),
        data: checkPath("data"),
        database: checkPath(path.join("data", "freedrive.sqlite")),
        distServer: checkPath(path.join("dist", "server.js")),
      },
      runtime: { node: process.version, platform: process.platform, cwd: process.cwd() },
      database,
    };
    res.json({ ok: true, checks });
  } catch (diagnosticError) {
    res.status(503).json({
      ok: false,
      error: diagnosticError instanceof Error ? diagnosticError.message : "Diagnostic check failed",
      checks: {
        projectRoot: { path: __root, exists: fs.existsSync(__root) },
        env: { exists: fs.existsSync(path.join(__root, ".env")) },
      },
    });
  }
});

app.get("/api/speedlimits", (req, res) => {
  const lng = Number(req.query.lng);
  const lat = Number(req.query.lat);
  const radius = Number(req.query.radius || 100);
  if (!Number.isFinite(lng) || lng < -180 || lng > 180 || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(radius) || radius < 1 || radius > 5000) {
    res.status(400).json({ error: "Invalid speed limit coordinates or radius" });
    return;
  }
  res.json({ elements: db.findSpeedLimits(lng, lat, radius) });
});

app.post("/api/overpass", async (req, res) => {
  const endpoint =
    typeof req.body?.endpoint === "string" ? req.body.endpoint.trim() : "";
  const query = typeof req.body?.query === "string" ? req.body.query : "";
  const clientId =
    typeof req.body?.clientId === "string" ? req.body.clientId.trim() : "";
  const clientSecret =
    typeof req.body?.clientSecret === "string"
      ? req.body.clientSecret.trim()
      : "";

  if (!endpoint || !query) {
    res.status(400).json({ error: "Missing endpoint or query" });
    return;
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(endpoint);
  } catch {
    res.status(400).json({ error: "Invalid endpoint" });
    return;
  }

  if (!["http:", "https:"].includes(upstreamUrl.protocol)) {
    res.status(400).json({ error: "Unsupported endpoint protocol" });
    return;
  }

  try {
    const headers = new Headers({
      "Content-Type": "text/plain;charset=UTF-8",
      Accept: "application/json,text/plain,*/*",
      "User-Agent": overpassProxyUserAgent,
    });
    if (clientId) {
      headers.set("CF-Access-Client-Id", clientId);
    }
    if (clientSecret) {
      headers.set("CF-Access-Client-Secret", clientSecret);
    }

    const upstreamResponse = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: query,
      signal: AbortSignal.timeout(overpassProxyTimeoutMs),
    });
    const responseText = await upstreamResponse.text();
    const contentType =
      upstreamResponse.headers.get("content-type") || "application/json";

    res.status(upstreamResponse.status);
    res.set("Content-Type", contentType);
    res.send(responseText);
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    helper.nodeLog(
      `Overpass proxy ${isTimeout ? "timed out" : "failed"}: ${String(error)}\n`,
      helper.colors.fg.red,
    );
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout
        ? "Overpass request timed out"
        : "Overpass proxy request failed",
    });
  }
});

// MARK: Error Handling
// catch 404 and forward to error handler
app.use(function (req, res, next) {
  helper.nodeLog(`404 Not Found: ${req.originalUrl}`, helper.colors.fg.yellow);

  // respond with html page
  if (!req.path.startsWith("/api/") && req.accepts("html")) {
    void error.sendErrorPage(req, res, 404);
    return;
  }

  // respond with json
  if (req.accepts("json")) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  // default to plain-text. send()
  res.status(404).type("txt").send("Not found");
});

// error handler
app.use(function (
  err: error.HttpError,
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  const status = err.status || 500;
  helper.nodeLog(
    `${status} Error: ${err.message}\n${err.stack}\n`,
    helper.colors.fg.red,
  );

  if (res.headersSent) {
    next(err);
    return;
  }

  if (!req.path.startsWith("/api/") && req.accepts("html")) {
    void error.sendErrorPage(
      req,
      res,
      status,
      status < 500 ? err.message : undefined,
    );
    return;
  }

  if (req.accepts("json")) {
    res.status(status).json({
      error:
        status < 500
          ? err.message || "Request failed"
          : "Internal Server Error",
      status,
    });
    return;
  }

  res
    .status(status)
    .type("txt")
    .send(
      status < 500 ? err.message || "Request failed" : "Internal Server Error",
    );
});
