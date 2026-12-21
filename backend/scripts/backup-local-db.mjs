import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { EJSON } from "bson";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(backendDir, ".env") });

const sourceUri = (process.env.MONGODB_URI || process.env.MONGO_URI || "").trim();
if (!sourceUri) {
  console.error("Backup failed: MONGODB_URI / MONGO_URI is not configured in backend/.env.");
  process.exit(1);
}

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupDir = path.join(backendDir, "backups", `visteon-backup-${timestamp}`);
fs.mkdirSync(backupDir, { recursive: true });

try {
  await mongoose.connect(sourceUri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();

  const summary = {
    createdAt: new Date().toISOString(),
    databaseName: db.databaseName,
    collections: {},
  };

  for (const colInfo of collections) {
    const colName = colInfo.name;
    if (colName.startsWith("system.")) continue;

    const docs = await db.collection(colName).find({}).toArray();
    const outPath = path.join(backupDir, `${colName}.ejson`);
    fs.writeFileSync(outPath, EJSON.stringify(docs, null, 2, { relaxed: false }), "utf8");
    summary.collections[colName] = docs.length;
    console.log(`[Backup] ${colName}: ${docs.length} document(s) saved`);
  }

  fs.writeFileSync(path.join(backupDir, "metadata.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log(`\nBackup completed cleanly -> ${backupDir}`);
} catch (err) {
  console.error("[Backup] Failed:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}
