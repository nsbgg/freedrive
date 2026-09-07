/** SQLite persistence for accounts, settings, OAuth tokens and passkeys. */

import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import crypto from "crypto";
import bcrypt from "bcrypt";
import { DatabaseSync } from "node:sqlite";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dataDir = path.join(root, "data");
const databasePath = path.join(dataDir, "freedrive.sqlite");
const plaintextDatabaseBackupPath = path.join(dataDir, "freedrive.sqlite.unencrypted-backup");
const legacyFiles = {
  users: path.join(dataDir, "users.json"),
  settings: path.join(dataDir, "settings.json"),
  tokens: path.join(dataDir, "tokens.json"),
  passkeys: path.join(dataDir, "passkeys.json"),
};

const encryptionKey = process.env.DB_ENCRYPTION_KEY;
if (!encryptionKey || encryptionKey.length < 32) {
  throw new Error("DB_ENCRYPTION_KEY must be configured with at least 32 characters");
}
const secretKey = crypto.createHash("sha256").update(encryptionKey).digest();
let database: DatabaseSync | null = null;

function encryptSecret(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secretKey, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `enc:v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${encrypted.toString("base64url")}`;
}

function decryptSecret(value: string): string {
  if (!value.startsWith("enc:v1:")) return value;
  const [, , iv, tag, encrypted] = value.split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}

function tryDecryptSecret(value: string): string | null {
  try {
    return decryptSecret(value);
  } catch {
    return null;
  }
}

function getDatabase(): any {
  if (!database) throw new Error("Database has not been initialized");
  return database;
}

function withTransaction<T>(callback: () => T): T {
  const db = getDatabase();
  db.exec("BEGIN");
  try {
    const result = callback();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch { /* preserve the original error */ }
    throw error;
  }
}

function readLegacy<T>(file: string): T | null {
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, "utf8").trim();
  if (!raw) return {} as T;
  return JSON.parse(raw.startsWith("enc:v1:") ? decryptSecret(raw) : raw) as T;
}

export async function initializeDatabase(): Promise<void> {
  fs.mkdirSync(dataDir, { recursive: true });
  const existingDatabaseIsSqlite = fs.existsSync(databasePath) &&
    fs.readFileSync(databasePath).subarray(0, 16).toString() === "SQLite format 3\0";
  if (fs.existsSync(databasePath) && !existingDatabaseIsSqlite) {
    throw new Error("Existing database is SQLCipher-encrypted and must be exported before switching to node:sqlite");
  }
  database = new DatabaseSync(databasePath);
  /* SQLCipher is not available in node:sqlite. Sensitive values are encrypted
     at the application layer before they are stored in SQLite. */
  database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, displayName TEXT NOT NULL,
      passwordHash TEXT, googleId TEXT UNIQUE, githubId TEXT UNIQUE,
      createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL,
      emailVerified INTEGER NOT NULL DEFAULT 0, profilePicture TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (userId TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      userId TEXT NOT NULL, provider TEXT NOT NULL, accessToken TEXT NOT NULL,
      refreshToken TEXT, expiresAt INTEGER, createdAt INTEGER NOT NULL,
      PRIMARY KEY (userId, provider), FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY, userId TEXT NOT NULL, token TEXT NOT NULL,
      expiresAt INTEGER NOT NULL, createdAt INTEGER NOT NULL,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS passkeys (
      id TEXT PRIMARY KEY, userId TEXT NOT NULL, credentialId TEXT NOT NULL,
      credentialPublicKey TEXT NOT NULL, counter INTEGER NOT NULL,
      createdAt INTEGER NOT NULL, lastUsedAt INTEGER,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS speed_limits (
      id TEXT PRIMARY KEY,
      highway TEXT,
      maxspeed TEXT NOT NULL,
      minLat REAL NOT NULL,
      maxLat REAL NOT NULL,
      minLng REAL NOT NULL,
      maxLng REAL NOT NULL,
      geometry TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS speed_limits_bbox_idx ON speed_limits(minLat, maxLat, minLng, maxLng);
    CREATE INDEX IF NOT EXISTS refresh_tokens_token_idx ON refresh_tokens(token);
    CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);
  `);
  migrateLegacyJsonIfNeeded();
  migrateUnencryptedTokenValues();
  console.log("SQLite database initialized successfully");
}

function migrateUnencryptedTokenValues(): void {
  const db = getDatabase();
  for (const row of db.prepare("SELECT userId, provider, accessToken, refreshToken FROM oauth_tokens").all() as any[]) {
    const accessToken = row.accessToken?.startsWith("enc:v1:") ? row.accessToken : encryptSecret(row.accessToken);
    const refreshToken = row.refreshToken && !row.refreshToken.startsWith("enc:v1:") ? encryptSecret(row.refreshToken) : row.refreshToken;
    if (accessToken !== row.accessToken || refreshToken !== row.refreshToken) {
      db.prepare("UPDATE oauth_tokens SET accessToken = ?, refreshToken = ? WHERE userId = ? AND provider = ?").run(accessToken, refreshToken, row.userId, row.provider);
    }
  }
  for (const row of db.prepare("SELECT id, token FROM refresh_tokens").all() as any[]) {
    if (!row.token?.startsWith("enc:v1:")) {
      db.prepare("UPDATE refresh_tokens SET token = ? WHERE id = ?").run(encryptSecret(row.token), row.id);
    }
  }
}

function migratePlaintextDatabase(): void {
  if (!fs.existsSync(plaintextDatabaseBackupPath)) return;
  const source = new DatabaseSync(plaintextDatabaseBackupPath, { readOnly: true });
  const db = getDatabase();
  withTransaction(() => {
    for (const user of source.prepare("SELECT * FROM users").all() as any[]) {
      db.prepare("INSERT OR IGNORE INTO users (id,email,displayName,passwordHash,googleId,githubId,createdAt,updatedAt,emailVerified,profilePicture) VALUES (@id,@email,@displayName,@passwordHash,@googleId,@githubId,@createdAt,@updatedAt,@emailVerified,@profilePicture)").run(user);
    }
    for (const setting of source.prepare("SELECT * FROM settings").all() as any[]) {
      db.prepare("INSERT OR REPLACE INTO settings (userId,payload) VALUES (?,?)").run(setting.userId, setting.payload);
    }
    for (const token of source.prepare("SELECT * FROM oauth_tokens").all() as any[]) {
      db.prepare("INSERT OR REPLACE INTO oauth_tokens (userId,provider,accessToken,refreshToken,expiresAt,createdAt) VALUES (?,?,?,?,?,?)").run(token.userId, token.provider, token.accessToken, token.refreshToken, token.expiresAt, token.createdAt);
    }
    for (const token of source.prepare("SELECT * FROM refresh_tokens").all() as any[]) {
      db.prepare("INSERT OR IGNORE INTO refresh_tokens (id,userId,token,expiresAt,createdAt) VALUES (?,?,?,?,?)").run(token.id, token.userId, token.token, token.expiresAt, token.createdAt);
    }
    for (const passkey of source.prepare("SELECT * FROM passkeys").all() as any[]) {
      db.prepare("INSERT OR IGNORE INTO passkeys (id,userId,credentialId,credentialPublicKey,counter,createdAt,lastUsedAt) VALUES (?,?,?,?,?,?,?)").run(passkey.id, passkey.userId, passkey.credentialId, passkey.credentialPublicKey, passkey.counter, passkey.createdAt, passkey.lastUsedAt);
    }
  });
  source.close();
  console.log("Migrated plaintext SQLite database to encrypted SQLite");
}

function migrateLegacyJsonIfNeeded(): void {
  const db = getDatabase();
  const existing = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  if (existing.count > 0) return;
  const users = readLegacy<Record<string, any>>(legacyFiles.users);
  const settings = readLegacy<Record<string, any>>(legacyFiles.settings);
  const tokens = readLegacy<Record<string, any>>(legacyFiles.tokens);
  const passkeys = readLegacy<Record<string, any[]>>(legacyFiles.passkeys);
  if (!users && !settings && !tokens && !passkeys) return;
  withTransaction(() => {
    for (const user of Object.values(users || {})) {
      db.prepare(`INSERT OR IGNORE INTO users (id,email,displayName,passwordHash,googleId,githubId,createdAt,updatedAt,emailVerified,profilePicture) VALUES (@id,@email,@displayName,@passwordHash,@googleId,@githubId,@createdAt,@updatedAt,@emailVerified,@profilePicture)`).run({ ...user, passwordHash: user.passwordHash || null, googleId: user.googleId || null, githubId: user.githubId || null, emailVerified: user.emailVerified ? 1 : 0, profilePicture: user.profilePicture || null });
    }
    for (const setting of Object.values(settings || {})) {
      db.prepare("INSERT OR REPLACE INTO settings (userId,payload) VALUES (?,?)").run(setting.userId, encryptSecret(JSON.stringify(setting)));
    }
    for (const token of Object.values(tokens || {})) {
      if (token.provider && token.userId && token.accessToken) db.prepare("INSERT OR REPLACE INTO oauth_tokens (userId,provider,accessToken,refreshToken,expiresAt,createdAt) VALUES (?,?,?,?,?,?)").run(token.userId, token.provider, token.accessToken.startsWith("enc:v1:") ? token.accessToken : encryptSecret(token.accessToken), token.refreshToken ? (token.refreshToken.startsWith("enc:v1:") ? token.refreshToken : encryptSecret(token.refreshToken)) : null, token.expiresAt, token.createdAt || Date.now());
      if (token.refreshToken?.userId && token.refreshToken.token) db.prepare("INSERT OR IGNORE INTO refresh_tokens (id,userId,token,expiresAt,createdAt) VALUES (?,?,?,?,?)").run(token.refreshToken.id, token.refreshToken.userId, token.refreshToken.token.startsWith("enc:v1:") ? token.refreshToken.token : encryptSecret(token.refreshToken.token), token.refreshToken.expiresAt, token.refreshToken.createdAt || Date.now());
    }
    for (const entries of Object.values(passkeys || {})) for (const passkey of entries || []) db.prepare("INSERT OR IGNORE INTO passkeys (id,userId,credentialId,credentialPublicKey,counter,createdAt,lastUsedAt) VALUES (?,?,?,?,?,?,?)").run(passkey.id, passkey.userId, passkey.credentialId, passkey.credentialPublicKey, passkey.counter || 0, passkey.createdAt || Date.now(), passkey.lastUsedAt || null);
  });
  console.log("Migrated legacy account JSON data to SQLite");
}

export async function createUser(id: string, email: string, displayName: string, password?: string): Promise<{ id: string; email: string; displayName: string }> {
  const passwordHash = password ? await bcrypt.hash(password, 12) : null;
  const now = Date.now();
  const db = getDatabase();
  withTransaction(() => {
    db.prepare("INSERT INTO users (id,email,displayName,passwordHash,createdAt,updatedAt,emailVerified) VALUES (?,?,?,?,?,?,0)").run(id, email, displayName, passwordHash, now, now);
    db.prepare("INSERT INTO settings (userId,payload) VALUES (?,?)").run(id, encryptSecret(JSON.stringify({ userId: id, language: "en", appearance: "light", preferredView: "detailed", speedWarningEnabled: true, estimateSpeedLimit: true, terrainEnabled: false, buildingsEnabled: true, speedWarningOffsetKmh: 10, overpassEndpoint: "", overpassAccessClientId: "", overpassAccessClientSecret: "", createdAt: now, updatedAt: now })));
  });
  return { id, email, displayName };
}

export function deleteUser(userId: string): boolean { return Boolean(getDatabase().prepare("DELETE FROM users WHERE id = ?").run(userId).changes); }
function publicUser(user: any): any { return user ? { id: user.id, email: user.email, displayName: user.displayName, emailVerified: Boolean(user.emailVerified), googleId: user.googleId || null, githubId: user.githubId || null, profilePicture: user.profilePicture || null } : null; }
export function getUserById(userId: string): any { return publicUser(getDatabase().prepare("SELECT * FROM users WHERE id = ?").get(userId)); }
export function updateProfilePicture(userId: string, profilePicture: string | null): void { getDatabase().prepare("UPDATE users SET profilePicture = ?, updatedAt = ? WHERE id = ?").run(profilePicture, Date.now(), userId); }
export function getUserByEmail(email: string): any { return publicUser(getDatabase().prepare("SELECT * FROM users WHERE email = ?").get(email)); }
export function getUserByGoogleId(googleId: string): any { return publicUser(getDatabase().prepare("SELECT * FROM users WHERE googleId = ?").get(googleId)); }
export function getUserByGithubId(githubId: string): any { return publicUser(getDatabase().prepare("SELECT * FROM users WHERE githubId = ?").get(githubId)); }
export function linkOAuthProvider(userId: string, provider: "google" | "github", providerId: string): void { const column = provider === "google" ? "googleId" : "githubId"; getDatabase().prepare(`UPDATE users SET ${column} = ?, updatedAt = ? WHERE id = ?`).run(providerId, Date.now(), userId); }
export async function verifyPassword(userId: string, password: string): Promise<boolean> { const user = getDatabase().prepare("SELECT passwordHash FROM users WHERE id = ?").get(userId) as { passwordHash?: string } | undefined; return Boolean(user?.passwordHash && await bcrypt.compare(password, user.passwordHash)); }
function defaultUserSettings(userId: string): any { return { userId, language: "en", appearance: "light", preferredView: "detailed", speedWarningEnabled: true, estimateSpeedLimit: true, terrainEnabled: false, buildingsEnabled: true, speedWarningOffsetKmh: 10, overpassEndpoint: "", overpassAccessClientId: "", overpassAccessClientSecret: "" }; }
export function getUserSettings(userId: string): any { const row = getDatabase().prepare("SELECT payload FROM settings WHERE userId = ?").get(userId) as { payload: string } | undefined; if (!row) return defaultUserSettings(userId); try { return JSON.parse(decryptSecret(row.payload)); } catch { return defaultUserSettings(userId); } }
export function updateUserSettings(userId: string, settings: Record<string, any>): void { const current = getUserSettings(userId) || { userId, language: "en", appearance: "light", preferredView: "detailed" }; const allowed = ["language", "appearance", "preferredView", "speedWarningEnabled", "estimateSpeedLimit", "terrainEnabled", "buildingsEnabled", "speedWarningOffsetKmh", "overpassEndpoint", "overpassAccessClientId", "overpassAccessClientSecret"]; for (const key of allowed) if (key in settings) current[key] = settings[key]; current.updatedAt = Date.now(); getDatabase().prepare("INSERT OR REPLACE INTO settings (userId,payload) VALUES (?,?)").run(userId, encryptSecret(JSON.stringify(current))); }
export function storeOAuthToken(userId: string, provider: string, accessToken: string, refreshToken?: string, expiresIn?: number): void { getDatabase().prepare("INSERT OR REPLACE INTO oauth_tokens (userId,provider,accessToken,refreshToken,expiresAt,createdAt) VALUES (?,?,?,?,?,?)").run(userId, provider, encryptSecret(accessToken), refreshToken ? encryptSecret(refreshToken) : null, expiresIn ? Date.now() + expiresIn * 1000 : null, Date.now()); }
export function getOAuthToken(userId: string, provider: string): any { const row = getDatabase().prepare("SELECT * FROM oauth_tokens WHERE userId = ? AND provider = ?").get(userId, provider) as any; return row ? { accessToken: decryptSecret(row.accessToken), refreshToken: row.refreshToken ? decryptSecret(row.refreshToken) : undefined, expiresAt: row.expiresAt } : null; }
export function storePasskey(id: string, userId: string, credentialId: string, credentialPublicKey: Buffer, counter: number): void { getDatabase().prepare("INSERT OR REPLACE INTO passkeys (id,userId,credentialId,credentialPublicKey,counter,createdAt,lastUsedAt) VALUES (?,?,?,?,?,?,?)").run(id, userId, credentialId, credentialPublicKey.toString("base64"), counter, Date.now(), null); }
export function getUserPasskeys(userId: string): Array<{ id: string; credentialId: string; createdAt: number; lastUsedAt?: number }> { return getDatabase().prepare("SELECT id,credentialId,createdAt,lastUsedAt FROM passkeys WHERE userId = ?").all(userId) as any; }
export function storeRefreshToken(userId: string, token: string, expirationDays = 30): void { getDatabase().prepare("INSERT INTO refresh_tokens (id,userId,token,expiresAt,createdAt) VALUES (?,?,?,?,?)").run(`${userId}-${Date.now()}-${crypto.randomUUID()}`, userId, encryptSecret(token), Date.now() + expirationDays * 86400000, Date.now()); }
export function verifyRefreshToken(token: string): string | null { const rows = getDatabase().prepare("SELECT id,userId,token FROM refresh_tokens WHERE expiresAt > ?").all(Date.now()) as any[]; const row = rows.find((entry) => tryDecryptSecret(entry.token) === token); if (!row) return null; getDatabase().prepare("DELETE FROM refresh_tokens WHERE id = ?").run(row.id); return row.userId; }
export function revokeRefreshToken(token: string): boolean { const rows = getDatabase().prepare("SELECT id,token FROM refresh_tokens").all() as any[]; const row = rows.find((entry) => tryDecryptSecret(entry.token) === token); return row ? Boolean(getDatabase().prepare("DELETE FROM refresh_tokens WHERE id = ?").run(row.id).changes) : false; }
export function closeDatabase(): void { database?.close(); database = null; }

export function getDatabaseDiagnostics(): { connected: boolean; users: number; speedLimits: number } {
  const db = getDatabase();
  const users = (db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }).count;
  const speedLimits = (db.prepare("SELECT COUNT(*) AS count FROM speed_limits").get() as { count: number }).count;
  return { connected: true, users, speedLimits };
}

export interface SpeedLimitImportRecord {
  id: string;
  highway?: string;
  maxspeed: string;
  geometry: Array<{ lat: number; lon: number }>;
}

export function replaceSpeedLimits(records: Iterable<SpeedLimitImportRecord>): number {
  const db = getDatabase();
  const insert = db.prepare("INSERT OR REPLACE INTO speed_limits (id,highway,maxspeed,minLat,maxLat,minLng,maxLng,geometry) VALUES (?,?,?,?,?,?,?,?)");
  const replace = withTransaction(() => {
    db.prepare("DELETE FROM speed_limits").run();
    let imported = 0;
    for (const record of records) {
      if (!record.geometry.length || !record.maxspeed) continue;
      const lats = record.geometry.map((point) => point.lat);
      const lngs = record.geometry.map((point) => point.lon);
      insert.run(record.id, record.highway || null, record.maxspeed, Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs), JSON.stringify(record.geometry));
      imported += 1;
    }
    return imported;
  });
  return replace;
}

export function findSpeedLimits(lng: number, lat: number, radiusMeters: number): Array<{ id: string; tags: { highway?: string; maxspeed: string }; geometry: Array<{ lat: number; lon: number }> }> {
  const latDelta = radiusMeters / 111_320;
  const lngDelta = radiusMeters / (111_320 * Math.max(Math.cos(lat * Math.PI / 180), 0.1));
  const rows = getDatabase().prepare("SELECT id,highway,maxspeed,geometry FROM speed_limits WHERE minLat <= ? AND maxLat >= ? AND minLng <= ? AND maxLng >= ? LIMIT 200").all(lat + latDelta, lat - latDelta, lng + lngDelta, lng - lngDelta) as any[];
  return rows.map((row) => ({ id: row.id, tags: { highway: row.highway || undefined, maxspeed: row.maxspeed }, geometry: JSON.parse(row.geometry) }));
}
