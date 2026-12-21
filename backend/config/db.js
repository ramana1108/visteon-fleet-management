import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

export const resolveMongoUri = () =>
  (process.env.MONGODB_URI || process.env.MONGO_URI || "").trim();

const extractUriDatabaseName = (uri) => {
  try {
    const withoutQuery = String(uri || "").split("?")[0];
    const schemeEnd = withoutQuery.indexOf("://");
    const afterHosts =
      schemeEnd >= 0 ? withoutQuery.indexOf("/", schemeEnd + 3) : -1;
    if (afterHosts === -1) return "";
    return withoutQuery.slice(afterHosts + 1).trim();
  } catch {
    return "";
  }
};

const getSafeMongoHostSummary = (uri) => {
  try {
    const parsed = new URL(uri);
    const portPart = parsed.port ? `:${parsed.port}` : "";
    return `${parsed.protocol}//${parsed.hostname}${portPart}`;
  } catch {
    return "configured-mongo-host";
  }
};

let listenersAttached = false;

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on("error", (err) => {
    console.error("[MongoDB] Runtime connection error:", err.message);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[MongoDB] Connection disconnected.");
  });
};

const verifyConnectedDatabasePopulated = async (db) => {
  try {
    const [admins, plantAdmins, suppliers, allocations, bookedSlots, configurations] =
      await Promise.all([
        db.collection("users").countDocuments(),
        db.collection("plant_admins").countDocuments(),
        db.collection("suppliers").countDocuments(),
        db.collection("supplier_allocations").countDocuments(),
        db.collection("bookedslots").countDocuments(),
        db.collection("Configuration").countDocuments(),
      ]);

    console.log(
      `[MongoDB] Collection check (db=${db.databaseName}): users=${admins}, plant_admins=${plantAdmins}, suppliers=${suppliers}, supplier_allocations=${allocations}, bookedslots=${bookedSlots}, Configuration=${configurations}`
    );

    if (admins === 0 && plantAdmins === 0 && suppliers === 0) {
      console.warn(
        `[MongoDB] WARNING: Connected database "${db.databaseName}" has 0 user, plant_admin, and supplier records. Check MONGODB_URI / MONGO_URI database name and verify migration data exists.`
      );
    }
  } catch (err) {
    console.warn("[MongoDB] Startup collection count check skipped:", err.message);
  }
};

const connectDb = async () => {
  const mongoUri = resolveMongoUri();
  const envVarUsed = process.env.MONGODB_URI ? "MONGODB_URI" : "MONGO_URI";

  if (!mongoUri) {
    console.error(
      "[MongoDB] Connection failed: Set MONGODB_URI (or MONGO_URI) in environment variables."
    );
    process.exit(1);
  }

  attachConnectionListeners();

  try {
    const uriDbName = extractUriDatabaseName(mongoUri);
    const connectOptions = {
      serverSelectionTimeoutMS: 15000,
    };

    // Never silently fall back to Mongoose's empty "test" database if the URI omits a DB path
    if (!uriDbName) {
      connectOptions.dbName =
        (process.env.MONGO_DB_NAME || "").trim() || "visteon";
    }

    await mongoose.connect(mongoUri, connectOptions);

    const db = mongoose.connection.db;
    const connectedDbName = db?.databaseName || "unknown";
    const safeHost = getSafeMongoHostSummary(mongoUri);
    console.log(
      `database connected successfully (source=${envVarUsed}, host=${safeHost}, db=${connectedDbName})`
    );

    if (db) {
      await verifyConnectedDatabasePopulated(db);
    }
  } catch (error) {
    console.error(
      `[MongoDB] Connection error (source=${envVarUsed}): ${error.message}`
    );
    process.exit(1);
  }
};

export default connectDb;
