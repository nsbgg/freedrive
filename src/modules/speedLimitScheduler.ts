import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import * as database from "./database.js";
import { importSpeedLimitsFromPbf } from "./speedLimitImport.js";

const defaultUrls = {
  development: "https://download.geofabrik.de/europe/germany/rheinland-pfalz-latest.osm.pbf",
  production: "https://download.geofabrik.de/europe/germany-latest.osm.pbf",
};
const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
let running = false;

function enabled(): boolean {
  return process.env.SPEEDLIMIT_AUTO_UPDATE === "true";
}

function intervalMs(): number {
  const hours = Number(process.env.SPEEDLIMIT_UPDATE_INTERVAL_HOURS || 24);
  return Math.max(1, Number.isFinite(hours) ? hours : 24) * 60 * 60 * 1000;
}

function sourceUrl(): string {
  return process.env.SPEEDLIMIT_PBF_URL || defaultUrls[process.env.NODE_ENV === "production" ? "production" : "development"];
}

function statePath(): string {
  return path.join(projectRoot, "data", "speedlimits-update.json");
}

function shouldUpdate(): boolean {
  try {
    const state = JSON.parse(fs.readFileSync(statePath(), "utf8")) as { updatedAt?: number; url?: string };
    return state.url !== sourceUrl() || !state.updatedAt || Date.now() - state.updatedAt >= intervalMs();
  } catch {
    return true;
  }
}

async function updateSpeedLimits(): Promise<void> {
  if (running || !enabled() || !shouldUpdate()) return;
  running = true;
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "freedrive-speedlimits-download-"));
  const temporaryFile = path.join(temporaryDirectory, "region.osm.pbf");
  const url = sourceUrl();
  try {
    console.log(`Downloading speed-limit data from ${url}`);
    const response = await fetch(url, { signal: AbortSignal.timeout(30 * 60 * 1000) });
    if (!response.ok || !response.body) throw new Error(`Geofabrik download failed with HTTP ${response.status}`);
    await pipeline(Readable.fromWeb(response.body as any), fs.createWriteStream(temporaryFile));
    const imported = await importSpeedLimitsFromPbf(temporaryFile, database);
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify({ updatedAt: Date.now(), url, imported }) + "\n");
    console.log(`Daily speed-limit update completed: ${imported} ways imported.`);
  } catch (error) {
    console.error("Daily speed-limit update failed; existing data was kept:", error);
  } finally {
    running = false;
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

export function startSpeedLimitScheduler(): void {
  if (!enabled()) {
    console.log("Automatic speed-limit updates are disabled (set SPEEDLIMIT_AUTO_UPDATE=true to enable).");
    return;
  }
  void updateSpeedLimits();
  const timer = setInterval(() => void updateSpeedLimits(), intervalMs());
  timer.unref();
}
