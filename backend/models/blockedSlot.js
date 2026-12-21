import mongoose from "mongoose";

const BlockedSlotSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ["global", "supplier"],
      default: "global",
      required: true,
    },
    supplierScope: {
      type: String,
      enum: ["all", "specific"],
      default: "all",
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "supplier",
      default: null,
    },
    supplierEmail: {
      type: String,
      lowercase: true,
      default: null,
    },
    supplierName: {
      type: String,
      default: "All Suppliers",
    },
    warehouseId: {
      type: String,
      default: null,
    },
    warehouse: {
      type: String,
      default: null,
    },
    dockScope: {
      type: String,
      enum: ["all", "specific"],
      default: "all",
    },
    dockId: {
      type: String,
      default: null,
    },
    doc_type: {
      type: String,
      default: null,
    },
    blockDate: {
      type: String,
      required: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    reasonCategory: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: "",
    },
    createdBy: {
      type: String,
      required: true,
    },
    updatedBy: {
      type: String,
      default: null,
    },
    plantAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlantAdmin",
      default: null,
    },
  },
  { timestamps: true }
);

const BlockedSlot = mongoose.model("BlockedSlot", BlockedSlotSchema, "blockedslots");

export default BlockedSlot;
