import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { EJSON } from "bson";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(backendDir, ".env") });

const getArgValue = (prefix) => {
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : "";
};

const extractUriDbName = (uri) => {
  const withoutQuery = String(uri || "").split("?")[0];
  const schemeEnd = withoutQuery.indexOf("://");
  const slashIdx = schemeEnd >= 0 ? withoutQuery.indexOf("/", schemeEnd + 3) : -1;
  return slashIdx >= 0 ? withoutQuery.slice(slashIdx + 1).trim() : "";
};

const sanitizeHost = (uri) => {
  try {
    const u = new URL(uri);
    return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ""}`;
  } catch {
    return "target-cluster";
  }
};

const targetUri = (
  getArgValue("--target=") ||
  process.env.TARGET_MONGODB_URI ||
  process.env.ATLAS_MONGODB_URI ||
  ""
).trim();

const backupDirArg = getArgValue("--backup-dir=");
const sourceUri = (process.env.SOURCE_MONGO_URI || process.env.MONGO_URI || "").trim();
const targetDbName =
  extractUriDbName(targetUri) || (process.env.MONGO_DB_NAME || "").trim() || "visteon";

if (!targetUri) {
  console.error(
    "Missing target Atlas URI. Pass TARGET_MONGODB_URI env var or --target=<atlas_uri>."
  );
  process.exit(1);
}

if (!backupDirArg && !sourceUri) {
  console.error("Neither --backup-dir nor local MONGO_URI was provided.");
  process.exit(1);
}

if (!backupDirArg && sourceUri === targetUri) {
  console.error("Refusing migration: source URI and target URI are identical.");
  process.exit(1);
}

const { MongoClient } = mongoose.mongo;
let srcClient = null;
let dstClient = null;

try {
  console.log(`[Migrate] Connecting to target (${sanitizeHost(targetUri)}, db=${targetDbName})...`);
  dstClient = new MongoClient(targetUri, { serverSelectionTimeoutMS: 15000 });
  await dstClient.connect();
  const dstDb = dstClient.db(targetDbName);

  const collectionPayloads = [];

  if (backupDirArg) {
    const resolvedDir = path.resolve(backupDirArg);
    const files = fs
      .readdirSync(resolvedDir)
      .filter((f) => f.endsWith(".ejson"));
    for (const file of files) {
      const colName = path.basename(file, ".ejson");
      const raw = fs.readFileSync(path.join(resolvedDir, file), "utf8");
      const docs = EJSON.parse(raw, { relaxed: false });
      collectionPayloads.push({ colName, docs: Array.isArray(docs) ? docs : [] });
    }
  } else {
    srcClient = new MongoClient(sourceUri, { serverSelectionTimeoutMS: 15000 });
    await srcClient.connect();
    const srcDbName = extractUriDbName(sourceUri) || "visteon";
    const srcDb = srcClient.db(srcDbName);
    const cols = await srcDb.listCollections().toArray();
    for (const c of cols) {
      if (c.name.startsWith("system.")) continue;
      const docs = await srcDb.collection(c.name).find({}).toArray();
      collectionPayloads.push({ colName: c.name, docs });
    }
  }

  // Non-destructive upsert by _id ($setOnInsert) preserves existing ObjectIds and password hashes
  for (const { colName, docs } of collectionPayloads) {
    const dstCol = dstDb.collection(colName);
    if (docs.length === 0) {
      await dstDb.createCollection(colName).catch(() => {});
      console.log(`[Migrate] ${colName}: 0 docs (collection ensured)`);
      continue;
    }

    const ops = docs.map((doc) => ({
      updateOne: {
        filter: { _id: doc._id },
        update: { $setOnInsert: doc },
        upsert: true,
      },
    }));

    const result = await dstCol.bulkWrite(ops, { ordered: false });
    const targetCount = await dstCol.countDocuments();
    console.log(
      `[Migrate] ${colName}: source=${docs.length}, inserted=${result.upsertedCount}, existingMatched=${result.matchedCount}, targetTotal=${targetCount}`
    );
  }

  // Ensure Mongoose schema indexes exist on the migrated Atlas collections
  const connectUriWithDb = extractUriDbName(targetUri) ? targetUri : targetUri;
  await mongoose.connect(connectUriWithDb, {
    dbName: targetDbName,
    serverSelectionTimeoutMS: 15000,
  });

  await Promise.all([
    import("../models/User.js").then((m) => m.default.syncIndexes()),
    import("../models/plantAdmin.js").then((m) => m.default.syncIndexes()),
    import("../models/supplier.js").then((m) => m.default.syncIndexes()),
    import("../models/supplierAllocation.js").then((m) => m.default.syncIndexes()),
    import("../models/appointment.js").then((m) => m.default.syncIndexes()),
    import("../models/blockedSlot.js").then((m) => m.default.syncIndexes()),
    import("../models/configuration.js").then((m) => m.default.syncIndexes()),
    import("../models/dcReport.js").then((m) => m.default.syncIndexes()),
    import("../models/slotLock.js").then((m) => m.default.syncIndexes()),
  ]);

  console.log(`\nMigration and index verification complete on database "${targetDbName}".`);
} catch (err) {
  console.error("[Migrate] Failed:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
  if (srcClient) await srcClient.close().catch(() => {});
  if (dstClient) await dstClient.close().catch(() => {});
}
