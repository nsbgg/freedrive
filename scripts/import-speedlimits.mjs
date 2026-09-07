import fs from "node:fs";
import process from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
try {
  process.loadEnvFile(path.join(projectRoot, ".env"));
} catch {
  // Environment variables may also be supplied by the shell or process manager.
}

const inputArgument = process.argv[2];
const input = inputArgument && path.resolve(process.cwd(), inputArgument);
if (!input) {
  console.error("Usage: npm run import:speedlimits -- <speedlimits.geojson|region.osm.pbf>");
  process.exit(1);
}
if (!fs.existsSync(input)) {
  console.error(`Input file not found: ${input}`);
  console.error("Provide an existing GeoJSON or .osm.pbf file.");
  process.exit(1);
}

async function readGeoJson(file) {
  const collection = JSON.parse(fs.readFileSync(file, "utf8"));
  if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
    throw new Error("Input must be a GeoJSON FeatureCollection");
  }

  return collection.features.flatMap((feature, index) => {
    const properties = feature?.properties || {};
    const coordinates = feature?.geometry?.type === "LineString" ? feature.geometry.coordinates : [];
    const geometry = coordinates
      .filter((point) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]))
      .map(([lon, lat]) => ({ lon, lat }));
    const maxspeed = String(properties.maxspeed || properties["maxspeed:forward"] || properties["maxspeed:backward"] || "").trim();
    if (!maxspeed || geometry.length < 2) return [];
    return [{
      id: String(feature.id ?? properties.osm_id ?? properties.id ?? properties["@id"] ?? `way-${index}`),
      highway: properties.highway ? String(properties.highway) : undefined,
      maxspeed,
      geometry,
    }];
  });
}

const isPbf = input.toLowerCase().endsWith(".pbf");

const database = await import("../dist/modules/database.js");
await database.initializeDatabase();
const imported = isPbf
  ? await (await import("../dist/modules/speedLimitImport.js")).importSpeedLimitsFromPbf(input, database)
  : database.replaceSpeedLimits(await readGeoJson(input));
database.closeDatabase();
console.log(`Imported ${imported} speed-limit ways into the SQLite database.`);
