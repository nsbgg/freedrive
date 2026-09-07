import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createOSMStream } from "osm-pbf-parser-node";

type SpeedLimitDatabase = {
  replaceSpeedLimits(records: Iterable<{
    id: string;
    highway?: string;
    maxspeed: string;
    geometry: Array<{ lat: number; lon: number }>;
  }>): number;
};

export async function importSpeedLimitsFromPbf(file: string, database: SpeedLimitDatabase): Promise<number> {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "freedrive-speedlimits-"));
  const temporaryDatabase = new DatabaseSync(path.join(temporaryDirectory, "nodes.sqlite"));

  try {
    temporaryDatabase.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;");
    temporaryDatabase.exec("CREATE TABLE nodes (id INTEGER PRIMARY KEY, lat REAL NOT NULL, lon REAL NOT NULL); CREATE TABLE records (id TEXT PRIMARY KEY, highway TEXT, maxspeed TEXT NOT NULL, geometry TEXT NOT NULL);");
    const insertNode = temporaryDatabase.prepare("INSERT OR REPLACE INTO nodes (id, lat, lon) VALUES (?, ?, ?)");
    const insertNodes = (items: Array<{ id: number; lat: number; lon: number }>) => {
      for (const item of items) insertNode.run(item.id, item.lat, item.lon);
    };
    const batch: Array<{ id: number; lat: number; lon: number }> = [];

    for await (const item of createOSMStream(file, { withTags: { node: false, way: false, relation: false }, withInfo: false })) {
      const osmItem = item as any;
      if (osmItem.type !== "node") continue;
      batch.push(osmItem as { id: number; lat: number; lon: number });
      if (batch.length >= 10000) insertNodes(batch.splice(0));
    }
    if (batch.length) insertNodes(batch);

    const findNode = temporaryDatabase.prepare("SELECT lat, lon FROM nodes WHERE id = ?");
    const insertRecord = temporaryDatabase.prepare("INSERT OR REPLACE INTO records (id, highway, maxspeed, geometry) VALUES (?, ?, ?, ?)");
    let wayCount = 0;
    for await (const item of createOSMStream(file, {
      withTags: { node: false, way: ["highway", "maxspeed", "maxspeed:forward", "maxspeed:backward"], relation: false },
      withInfo: false,
    })) {
      const osmItem = item as any;
      if (osmItem.type !== "way") continue;
      wayCount += 1;
      const tags = osmItem.tags || {};
      const maxspeed = String(tags.maxspeed || tags["maxspeed:forward"] || tags["maxspeed:backward"] || "").trim();
      if (!maxspeed || !Array.isArray(osmItem.refs)) continue;
      const geometry = osmItem.refs.map((ref: number) => findNode.get(ref)).filter(Boolean) as Array<{ lat: number; lon: number }>;
      if (geometry.length < 2) continue;
      insertRecord.run(`way-${osmItem.id}`, tags.highway || null, maxspeed, JSON.stringify(geometry));
    }

    const selected = temporaryDatabase.prepare("SELECT COUNT(*) AS count FROM records").get() as { count: number };
    console.log(`Parsed ${wayCount} OSM ways and selected ${selected.count} speed-limit ways.`);
    function* records(): Generator<{ id: string; highway?: string; maxspeed: string; geometry: Array<{ lat: number; lon: number }> }> {
      for (const row of temporaryDatabase.prepare("SELECT id, highway, maxspeed, geometry FROM records").iterate() as Iterable<any>) {
        yield { ...row, geometry: JSON.parse(row.geometry) };
      }
    }
    return database.replaceSpeedLimits(records());
  } finally {
    temporaryDatabase.close();
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}
