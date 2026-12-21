import mongoose from "mongoose";
import SlotLock from "../models/slotLock.js";
import SlotModel from "../models/appointment.js";

export const ensureSlotBookingIndexes = async () => {
  try {
    await SlotModel.updateMany(
      { isActiveBooking: { $exists: false } },
      [{ $set: { isActiveBooking: { $ne: ["$status", "Cancelled"] } } }]
    );
    await SlotModel.syncIndexes();
    await SlotLock.syncIndexes();
  } catch (err) {
    console.error("[SlotIndexes] Failed to sync slot booking indexes:", err.message);
  }
};

const LOCK_TTL_MS = 15000;
const MAX_LOCK_WAIT_MS = 2500;

export const buildSlotLockKey = (warehouse, docType, dateStr) => {
  const wh = String(warehouse || "__default_wh__").trim().toLowerCase();
  const doc = String(docType || "__default_doc__").trim().toLowerCase();
  const dt = String(dateStr || "").trim();
  return `${wh}::${doc}::${dt}`;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const acquireSingleLock = async (lockKey, holderId) => {
  const deadline = Date.now() + MAX_LOCK_WAIT_MS;
  while (Date.now() <= deadline) {
    const now = new Date();
    // Clear expired lock if a previous holder crashed
    await SlotLock.deleteOne({ lockKey, expiresAt: { $lte: now } }).catch(() => {});

    try {
      await SlotLock.create({
        lockKey,
        holderId,
        expiresAt: new Date(Date.now() + LOCK_TTL_MS),
      });
      return true;
    } catch (err) {
      if (err?.code === 11000) {
        const jitter = 20 + Math.floor(Math.random() * 40);
        await sleep(jitter);
        continue;
      }
      throw err;
    }
  }
  return false;
};

const isReplicaSetConnected = () => {
  try {
    const topologyType = mongoose.connection?.client?.topology?.description?.type;
    return (
      topologyType === "ReplicaSetWithPrimary" ||
      topologyType === "ReplicaSetNoPrimary" ||
      topologyType === "Sharded"
    );
  } catch {
    return false;
  }
};

/**
 * Serializes access per (Plant/Warehouse, DOC Type, Date) using an atomic MongoDB lock collection,
 * and wraps writes in a native MongoDB session transaction whenever running on a replica set.
 */
export const withSlotBookingTransaction = async (lockKeys, fn) => {
  const uniqueSortedKeys = Array.from(
    new Set((Array.isArray(lockKeys) ? lockKeys : [lockKeys]).filter(Boolean))
  ).sort();
  const holderId = new mongoose.Types.ObjectId().toString();
  const acquired = [];

  try {
    for (const key of uniqueSortedKeys) {
      const ok = await acquireSingleLock(key, holderId);
      if (!ok) {
        const busyErr = new Error(
          "Another booking for this plant and DOC type is currently in progress. Please retry in a moment."
        );
        busyErr.statusCode = 409;
        busyErr.errorCode = "SLOT_LOCK_TIMEOUT";
        throw busyErr;
      }
      acquired.push(key);
    }

    if (isReplicaSetConnected()) {
      const session = await mongoose.startSession();
      try {
        let txResult;
        await session.withTransaction(async () => {
          txResult = await fn(session);
        });
        return txResult;
      } finally {
        await session.endSession().catch(() => {});
      }
    }

    return await fn(null);
  } finally {
    if (acquired.length > 0) {
      await SlotLock.deleteMany({
        lockKey: { $in: acquired },
        holderId,
      }).catch(() => {});
    }
  }
};
