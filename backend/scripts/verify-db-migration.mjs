import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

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
    return "configured-host";
  }
};

const targetUri = (
  getArgValue("--target=") ||
  process.env.TARGET_MONGODB_URI ||
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  ""
).trim();
const apiUrl = getArgValue("--api-url=");

if (!targetUri) {
  console.error("Missing target MongoDB URI.");
  process.exit(1);
}

const targetDbName =
  extractUriDbName(targetUri) || (process.env.MONGO_DB_NAME || "").trim() || "visteon";

try {
  await mongoose.connect(targetUri, {
    dbName: targetDbName,
    serverSelectionTimeoutMS: 15000,
  });

  const db = mongoose.connection.db;
  console.log(`[Verify] Connected -> host=${sanitizeHost(targetUri)}, db=${db.databaseName}`);

  const requiredCollections = [
    "users",
    "plant_admins",
    "suppliers",
    "supplier_allocations",
    "bookedslots",
    "dc_reports",
    "Configuration",
  ];

  const counts = {};
  for (const name of requiredCollections) {
    counts[name] = await db.collection(name).countDocuments();
  }
  console.log("[Verify] Collection counts:", counts);

  const mainAdmin = await db.collection("users").findOne({ email: "admin@gmail.com" });
  const supplier = await db.collection("suppliers").findOne({ email: "ramana@gmail.com", is_deleted: false });
  const plantAdmins = await db.collection("plant_admins").find({ status: "Active" }).toArray();

  const adminOk = Boolean(mainAdmin && (await bcrypt.compare("Admin01#", mainAdmin.password)));
  const supplierOk = Boolean(supplier && (await bcrypt.compare("Ramana01#", supplier.password)));
  const plantAdminHashesValid =
    plantAdmins.length > 0 &&
    plantAdmins.every((pa) => typeof pa.password_hash === "string" && pa.password_hash.startsWith("$2"));

  console.log("[Verify] Main Admin password hash valid:", adminOk);
  console.log("[Verify] Supplier password hash valid:", supplierOk);
  console.log(
    `[Verify] Active Plant Admin records (${plantAdmins.length}) bcrypt hashes valid:`,
    plantAdminHashesValid
  );

  if (!adminOk || !supplierOk || !plantAdminHashesValid) {
    process.exitCode = 1;
  }

  if (apiUrl) {
    const cleanBase = apiUrl.replace(/\/+$/, "");
    const healthRes = await fetch(`${cleanBase}/api/health`);
    const healthJson = await healthRes.json().catch(() => null);
    console.log(`[Verify API] GET ${cleanBase}/api/health -> ${healthRes.status}`, healthJson);

    for (const creds of [
      { label: "Main Admin", email: "admin@gmail.com", password: "Admin01#" },
      { label: "Supplier", email: "ramana@gmail.com", password: "Ramana01#" },
    ]) {
      const loginRes = await fetch(`${cleanBase}/user/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: creds.email, password: creds.password }),
      });
      const loginData = await loginRes.json().catch(() => null);
      console.log(
        `[Verify API] ${creds.label} login -> status=${loginRes.status}, userType=${loginData?.userType || "none"}, message=${loginData?.message || ""}`
      );
      if (loginRes.status !== 200) {
        process.exitCode = 1;
      }
    }
  }
} catch (err) {
  console.error("[Verify] Error:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}
