import http from "http";
import * as helper from "./modules/helper.js";

(async () => {
  const { loadEnvFile } = await import('node:process');
  try {
    loadEnvFile('.env');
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

  const port = process.env.PORT || 2001;
  http.createServer(app).listen(port);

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
  console.error('Failed to start server:', err);
  process.exit(1);
});
