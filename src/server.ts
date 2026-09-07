import http from "http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as helper from "./modules/helper.js";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const startupLogPath = path.join(projectRoot, "log", "startup.log");

function writeStartupError(error: unknown): void {
  try {
    fs.mkdirSync(path.dirname(startupLogPath), { recursive: true });
    fs.appendFileSync(
      startupLogPath,
      `[${new Date().toISOString()}] Node ${process.version} (${process.execPath})\n${String(error)}\n${error instanceof Error ? error.stack || "" : ""}\n`,
      "utf8",
    );
  } catch {
    // The process manager's stderr remains the fallback when the log directory
    // is not writable.
  }
}

(async () => {
  const { loadEnvFile } = await import('node:process');
  try {
    loadEnvFile(path.join(projectRoot, ".env"));
  } catch {
    // .env is optional, use environment variables or defaults
  }

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }
  if (!process.env.DB_ENCRYPTION_KEY || process.env.DB_ENCRYPTION_KEY.length < 32) {
    throw new Error('DB_ENCRYPTION_KEY must be configured with at least 32 characters');
  }

  // Load env before importing routes so OAuth configuration is available.
  const [{ app }, { initializeDatabase }] = await Promise.all([
    import("./app.js"),
    import("./modules/database.js"),
  ]);
  await initializeDatabase();
  const { startSpeedLimitScheduler } = await import("./modules/speedLimitScheduler.js");

  const port = process.env.PORT || 2001;
  http.createServer(app).listen(port);
  startSpeedLimitScheduler();

  // MARK: Log
  helper.nodeLog(
    `Website live on Port ${port}\n`,
    helper.colors.fg.cyan + helper.colors.bright,
  );

  // print log and end line when process ends
  process.on("SIGINT", function () {
    helper.nodeLog("Website stopped", helper.colors.fg.red);
    process.exit(); // exit process or else it keeps running and exiting is not possible
  });
})().catch((err) => {
  writeStartupError(err);
  console.error('Failed to start server:', err);
  process.exit(1);
});
