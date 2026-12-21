import mongoose from "mongoose";

const slotLockSchema = new mongoose.Schema(
  {
    lockKey: { type: String, required: true, unique: true },
    holderId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Automatically purge stale locks if a process terminates unexpectedly
slotLockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const SlotLock = mongoose.model("slotlocks", slotLockSchema);
export default SlotLock;
