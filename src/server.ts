import http from "http";
import { app } from "./app.js";
import * as helper from "./modules/helper.js";

(async () => {
  const { loadEnvFile } = await import('node:process');
  try {
    loadEnvFile('.env');
  } catch {
    // .env is optional, use environment variables or defaults
  }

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
