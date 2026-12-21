import mongoose from "mongoose";

const DeliveryTrackSchema = new mongoose.Schema(
  {
    recipientEmail: { type: String, default: "", lowercase: true, trim: true },
    status: {
      type: String,
      enum: ["Pending", "Sent", "Failed", "Skipped", "pending", "sent", "failed", "skipped"],
      default: "Pending",
    },
    error: { type: String, default: "" },
    sentAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
  },
  { _id: false }
);

const DCReportSchema = new mongoose.Schema(
  {
    reportId: { type: String, required: true, unique: true, trim: true },
    grnNumber: { type: String, required: true, unique: true, trim: true },
    slotId: { type: String, required: true, unique: true, trim: true },
    appointmentRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "bookedslots",
      required: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "supplier",
      default: null,
    },
    supplierName: { type: String, required: true, trim: true },
    supplierEmail: { type: String, required: true, lowercase: true, trim: true },
    plantAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlantAdmin",
      default: null,
    },
    plantAdminName: { type: String, default: "", trim: true },
    plantAdminEmail: { type: String, default: "", lowercase: true, trim: true },
    plantName: { type: String, default: "", trim: true },
    docType: { type: String, default: "", trim: true },
    appointmentDate: { type: String, required: true },
    appointmentTime: { type: String, required: true },
    itemType: { type: String, enum: ["bin", "pallet"], required: true },
    itemCount: { type: Number, required: true },
    vehicleNumber: { type: String, default: "" },
    vehicleType: { type: String, default: "" },
    vehicleMode: { type: String, default: "" },
    actualStartTime: { type: String, default: "" },
    actualEndTime: { type: String, default: "" },
    completionDate: { type: Date, required: true },
    pdfFileName: { type: String, required: true },
    pdfRelativePath: { type: String, required: true },
    pdfStatus: {
      type: String,
      enum: ["Generating", "PDF Ready", "PDF Generation Failed"],
      default: "Generating",
    },
    pdfError: { type: String, default: "" },
    pdfGeneratedAt: { type: Date, default: null },
    supplierDelivery: { type: DeliveryTrackSchema, default: () => ({}) },
    plantAdminDelivery: { type: DeliveryTrackSchema, default: () => ({}) },
    emailFailureReason: { type: String, default: "" },
    lastRetryAt: { type: Date, default: null },
    generatedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

const DCReport = mongoose.model("DCReport", DCReportSchema, "dc_reports");

export default DCReport;
