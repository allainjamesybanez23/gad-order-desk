const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

function resolveDataDir() {
  if (process.env.GAD_DATA_DIR && process.env.GAD_DATA_DIR.trim()) {
    return path.resolve(process.env.GAD_DATA_DIR.trim());
  }
  const appData =
    process.env.APPDATA ||
    path.join(os.homedir(), "AppData", "Roaming");
  return path.join(appData, "GAD-Order-Desk");
}

function getDbFilePath(dataDir = resolveDataDir()) {
  return path.join(dataDir, "orders-db.json");
}

function readRawDB(dataDir = resolveDataDir()) {
  const dbPath = getDbFilePath(dataDir);
  const bakPath = `${dbPath}.bak`;

  for (const candidate of [dbPath, bakPath]) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const raw = fs.readFileSync(candidate, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch {
      // Fall through to backup file if primary JSON was corrupted
    }
  }
  return null;
}

function validateDbShape(db) {
  if (!db || typeof db !== "object") {
    throw new Error("Database payload must be an object.");
  }
  if (!Array.isArray(db.designs) || !Array.isArray(db.batches) || !Array.isArray(db.orders)) {
    throw new Error("Database payload is missing required collections.");
  }
}

/** Atomically write JSON to disk with backup so crashes never corrupt order history. */
function writeRawDB(db, dataDir = resolveDataDir()) {
  validateDbShape(db);
  fs.mkdirSync(dataDir, { recursive: true });

  const dbPath = getDbFilePath(dataDir);
  const tmpPath = `${dbPath}.tmp`;
  const bakPath = `${dbPath}.bak`;
  const serialized = JSON.stringify(db, null, 2);

  fs.writeFileSync(tmpPath, serialized, "utf8");
  if (fs.existsSync(dbPath)) {
    fs.copyFileSync(dbPath, bakPath);
  }
  fs.renameSync(tmpPath, dbPath);

  return {
    ok: true,
    savedAt: new Date().toISOString(),
    dbPath,
  };
}

module.exports = {
  resolveDataDir,
  getDbFilePath,
  readRawDB,
  writeRawDB,
};
