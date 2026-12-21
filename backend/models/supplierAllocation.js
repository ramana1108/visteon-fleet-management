import mongoose from "mongoose";

const SupplierAllocationSchema = new mongoose.Schema(
  {
    allocation_id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    supplier_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "supplier",
      required: true,
    },
    admin_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlantAdmin",
      required: true,
    },
    assigned_at: {
      type: Date,
      default: Date.now,
    },
    assigned_by: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    allocation_status: {
      type: String,
      enum: ["Active", "Transferred", "Unassigned"],
      default: "Active",
    },
    unassigned_at: {
      type: Date,
      default: null,
    },
    unassigned_by: {
      type: String,
      default: null,
      lowercase: true,
      trim: true,
    },
  },
  { timestamps: true }
);

// Guarantees a supplier can only have one active Plant Admin allocation at a time
SupplierAllocationSchema.index(
  { supplier_id: 1 },
  { unique: true, partialFilterExpression: { allocation_status: "Active" } }
);

const SupplierAllocation = mongoose.model(
  "SupplierAllocation",
  SupplierAllocationSchema,
  "supplier_allocations"
);

export default SupplierAllocation;
