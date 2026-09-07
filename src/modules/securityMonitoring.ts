import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { Request } from "express";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const configuredLogPath = (process.env.SECURITY_LOG_FILE_PATH || "log/security.jsonl")
  .trim()
  .replace(/^[/\\]+/, "");
const logPath = path.join(root, configuredLogPath);

export type SecurityEvent =
  | "auth.login.success"
  | "auth.login.failure"
  | "auth.register.success"
  | "auth.logout"
  | "auth.refresh.failure"
  | "auth.refresh.success"
  | "auth.oauth.failure"
  | "security.csrf.denied"
  | "security.rate_limit.denied";

export function recordSecurityEvent(
  event: SecurityEvent,
  req?: Request,
  details: Record<string, string | number | boolean | undefined> = {},
): void {
  try {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    const entry = {
      timestamp: new Date().toISOString(),
      event,
      ip: req?.ip || req?.socket.remoteAddress || "unknown",
      method: req?.method,
      path: req?.path,
      ...details,
    };
    fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, "utf8");
  } catch (error) {
    // Monitoring must never break authentication or API requests.
    console.error("Failed to write security audit event:", error);
  }
}
