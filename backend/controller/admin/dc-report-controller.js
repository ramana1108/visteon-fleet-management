import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import moment from "moment-timezone";
import DCReport from "../../models/dcReport.js";
import SlotModel from "../../models/appointment.js";
import SupplierModel from "../../models/supplier.js";
import SupplierAllocation from "../../models/supplierAllocation.js";
import PlantAdmin from "../../models/plantAdmin.js";
import { resolveActivePlantAdmin } from "../../middleware/authMiddleware.js";
import { sendEmail } from "../../utils/emailService.js";
import {
  buildDCCompletionEmailHtml,
  generateDCReportPdfBuffer,
} from "../../utils/dcPdfGenerator.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DC_REPORTS_DIR = path.join(__dirname, "../../uploads/dc-reports");

const normalizeDockText = (str) =>
  String(str || "")
    .toLowerCase()
    .replace(/\bdock\b/g, "doc")
    .replace(/\s+/g, " ")
    .trim();

const normalizeDeliveryStatus = (val) => {
  const lower = String(val || "").toLowerCase();
  if (lower === "sent") return "Sent";
  if (lower === "failed") return "Failed";
  if (lower === "skipped") return "Skipped";
  return "Pending";
};

export const verifyPdfFileOnDisk = (pdfFileName) => {
  if (!pdfFileName) return { valid: false, fullPath: null, size: 0 };
  const fullPath = path.join(DC_REPORTS_DIR, path.basename(pdfFileName));
  if (!fs.existsSync(fullPath)) {
    return { valid: false, fullPath, size: 0 };
  }
  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || stat.size < 100) {
      return { valid: false, fullPath, size: stat.size };
    }
    const fd = fs.openSync(fullPath, "r");
    const headerBuf = Buffer.alloc(5);
    fs.readSync(fd, headerBuf, 0, 5, 0);
    fs.closeSync(fd);
    if (headerBuf.toString("ascii") !== "%PDF-") {
      return { valid: false, fullPath, size: stat.size };
    }
    return { valid: true, fullPath, size: stat.size };
  } catch {
    return { valid: false, fullPath, size: 0 };
  }
};

const resolvePlantAdminForSlot = async (supplierDoc, slotDoc) => {
  if (supplierDoc) {
    const activeAlloc = await SupplierAllocation.findOne({
      supplier_id: supplierDoc._id,
      allocation_status: "Active",
    })
      .populate("admin_id", "admin_id admin_name email plant_dock_name status")
      .lean();

    if (activeAlloc?.admin_id) {
      return activeAlloc.admin_id;
    }
  }

  const whNorm = normalizeDockText(slotDoc.warehouse);
  const docNorm = normalizeDockText(slotDoc.doc_type);
  if (!whNorm && !docNorm) return null;

  const activeAdmins = await PlantAdmin.find({ status: "Active" }).lean();
  if (whNorm && docNorm) {
    const exactMatch = activeAdmins.find((adm) => {
      const pNorm = normalizeDockText(adm.plant_dock_name);
      return pNorm.includes(whNorm) && pNorm.includes(docNorm);
    });
    if (exactMatch) return exactMatch;
  }

  return (
    activeAdmins.find((adm) => {
      const pNorm = normalizeDockText(adm.plant_dock_name);
      return whNorm ? pNorm.includes(whNorm) : docNorm ? pNorm.includes(docNorm) : false;
    }) || null
  );
};

const generateSequentialCodes = async () => {
  const dateCompact = moment().tz("Asia/Kolkata").format("YYYYMMDD");
  const existing = await DCReport.find({}, "reportId grnNumber").lean();
  let maxSeq = 0;
  for (const row of existing) {
    const m = /(\d+)$/.exec(row.reportId || "");
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  const suffix = String(maxSeq + 1).padStart(4, "0");
  return {
    reportId: `DC-${dateCompact}-${suffix}`,
    grnNumber: `GRN-${dateCompact}-${suffix}`,
  };
};

const computeAggregatedFailureReason = (supDeliv, paDeliv) => {
  const parts = [];
  if (normalizeDeliveryStatus(supDeliv?.status) === "Failed" && supDeliv?.error) {
    parts.push(`Supplier: ${supDeliv.error}`);
  }
  if (normalizeDeliveryStatus(paDeliv?.status) === "Failed" && paDeliv?.error) {
    parts.push(`Plant Admin: ${paDeliv.error}`);
  }
  return parts.join(" | ");
};

export const sanitizeDCReportForRole = (reportDoc, role = "supplier") => {
  if (!reportDoc) return null;
  const plain = reportDoc.toObject ? reportDoc.toObject() : reportDoc;
  const normalizedRole = String(role || "").toLowerCase();
  const fileCheck = verifyPdfFileOnDisk(plain.pdfFileName);
  const resolvedPdfStatus = fileCheck.valid
    ? "PDF Ready"
    : plain.pdfStatus === "Generating"
    ? "Generating"
    : "PDF Generation Failed";

  const supDeliv = plain.supplierDelivery
    ? {
        ...plain.supplierDelivery,
        status: normalizeDeliveryStatus(plain.supplierDelivery.status),
      }
    : { status: "Pending", error: "", attempts: 0 };

  const paDeliv = plain.plantAdminDelivery
    ? {
        ...plain.plantAdminDelivery,
        status: normalizeDeliveryStatus(plain.plantAdminDelivery.status),
      }
    : { status: "Pending", error: "", attempts: 0 };

  if (normalizedRole === "supplier") {
    return {
      reportId: plain.reportId,
      grnNumber: plain.grnNumber,
      slotId: plain.slotId,
      supplierName: plain.supplierName,
      plantName: plain.plantName,
      docType: plain.docType,
      appointmentDate: plain.appointmentDate,
      appointmentTime: plain.appointmentTime,
      itemType: plain.itemType,
      itemCount: plain.itemCount,
      vehicleNumber: plain.vehicleNumber,
      vehicleType: plain.vehicleType,
      vehicleMode: plain.vehicleMode,
      completionDate: plain.completionDate,
      pdfFileName: plain.pdfFileName,
      pdfStatus: resolvedPdfStatus,
      pdfGeneratedAt: plain.pdfGeneratedAt,
      supplierDelivery: {
        status: supDeliv.status,
        sentAt: supDeliv.sentAt || null,
      },
    };
  }

  return {
    _id: plain._id,
    reportId: plain.reportId,
    grnNumber: plain.grnNumber,
    slotId: plain.slotId,
    supplierName: plain.supplierName,
    supplierEmail: plain.supplierEmail,
    plantAdminName: plain.plantAdminName,
    plantAdminEmail: plain.plantAdminEmail,
    plantName: plain.plantName,
    docType: plain.docType,
    appointmentDate: plain.appointmentDate,
    appointmentTime: plain.appointmentTime,
    itemType: plain.itemType,
    itemCount: plain.itemCount,
    vehicleNumber: plain.vehicleNumber,
    vehicleType: plain.vehicleType,
    vehicleMode: plain.vehicleMode,
    completionDate: plain.completionDate,
    pdfFileName: plain.pdfFileName,
    pdfRelativePath: plain.pdfRelativePath,
    pdfStatus: resolvedPdfStatus,
    pdfError: plain.pdfError || "",
    pdfGeneratedAt: plain.pdfGeneratedAt,
    supplierDelivery: supDeliv,
    plantAdminDelivery: paDeliv,
    emailFailureReason:
      plain.emailFailureReason || computeAggregatedFailureReason(supDeliv, paDeliv),
    lastRetryAt: plain.lastRetryAt || null,
    createdAt: plain.createdAt,
  };
};

const ensureReportPdfBuffer = async (reportDoc) => {
  const check = verifyPdfFileOnDisk(reportDoc.pdfFileName);
  if (check.valid) {
    if (reportDoc.pdfStatus !== "PDF Ready" && typeof reportDoc.save === "function") {
      reportDoc.pdfStatus = "PDF Ready";
      reportDoc.pdfError = "";
      await reportDoc.save();
    }
    return fs.readFileSync(check.fullPath);
  }

  const targetPath = path.join(DC_REPORTS_DIR, path.basename(reportDoc.pdfFileName));
  try {
    const buffer = await generateDCReportPdfBuffer(reportDoc, targetPath);
    const verifyAfter = verifyPdfFileOnDisk(reportDoc.pdfFileName);
    if (!verifyAfter.valid) {
      throw new Error("Generated PDF file failed disk verification.");
    }
    if (typeof reportDoc.save === "function") {
      reportDoc.pdfStatus = "PDF Ready";
      reportDoc.pdfError = "";
      reportDoc.pdfGeneratedAt = new Date();
      await reportDoc.save();
    }
    return buffer;
  } catch (genErr) {
    console.error("[DCReport] PDF generation failed:", genErr.message);
    if (typeof reportDoc.save === "function") {
      reportDoc.pdfStatus = "PDF Generation Failed";
      reportDoc.pdfError = genErr.message;
      await reportDoc.save();
    }
    throw genErr;
  }
};

export const dispatchDCReportEmails = async (
  reportDoc,
  pdfBuffer,
  { target = "failed", customTransporter = null, isRetry = false } = {}
) => {
  const subject = `DC Completion Report – ${reportDoc.supplierName} – ${
    reportDoc.plantName || reportDoc.docType || "Plant"
  }`;
  const htmlContent = buildDCCompletionEmailHtml(reportDoc);
  const attachments = [
    {
      filename: reportDoc.pdfFileName,
      content: pdfBuffer,
      contentType: "application/pdf",
    },
  ];

  const supStatusNow = normalizeDeliveryStatus(reportDoc.supplierDelivery?.status);
  const paStatusNow = normalizeDeliveryStatus(reportDoc.plantAdminDelivery?.status);

  const shouldSendSupplier =
    target === "all" ||
    target === "supplier" ||
    (target === "failed" && supStatusNow !== "Sent");

  const shouldSendPlantAdmin =
    target === "all" ||
    target === "plant_admin" ||
    (target === "failed" && paStatusNow !== "Sent");

  if (shouldSendSupplier) {
    const supEmail = reportDoc.supplierEmail;
    if (supEmail) {
      const supRes = await sendEmail(supEmail, subject, htmlContent, {
        attachments,
        skipGlobalCc: true,
        customTransporter,
      });
      reportDoc.supplierDelivery.recipientEmail = supEmail;
      reportDoc.supplierDelivery.attempts = (reportDoc.supplierDelivery.attempts || 0) + 1;
      if (supRes?.status === "success") {
        reportDoc.supplierDelivery.status = "Sent";
        reportDoc.supplierDelivery.error = "";
        reportDoc.supplierDelivery.sentAt = new Date();
      } else {
        reportDoc.supplierDelivery.status = "Failed";
        reportDoc.supplierDelivery.error = supRes?.message || "SMTP delivery failed.";
        console.error(`[DCReport] Supplier email FAILED (${supEmail}):`, reportDoc.supplierDelivery.error);
      }
    } else {
      reportDoc.supplierDelivery.status = "Failed";
      reportDoc.supplierDelivery.error = "No registered supplier email address found.";
    }
  }

  if (shouldSendPlantAdmin) {
    const paEmail = reportDoc.plantAdminEmail;
    if (paEmail) {
      const paRes = await sendEmail(paEmail, subject, htmlContent, {
        attachments,
        skipGlobalCc: true,
        customTransporter,
      });
      reportDoc.plantAdminDelivery.recipientEmail = paEmail;
      reportDoc.plantAdminDelivery.attempts = (reportDoc.plantAdminDelivery.attempts || 0) + 1;
      if (paRes?.status === "success") {
        reportDoc.plantAdminDelivery.status = "Sent";
        reportDoc.plantAdminDelivery.error = "";
        reportDoc.plantAdminDelivery.sentAt = new Date();
      } else {
        reportDoc.plantAdminDelivery.status = "Failed";
        reportDoc.plantAdminDelivery.error = paRes?.message || "SMTP delivery failed.";
        console.error(`[DCReport] Plant Admin email FAILED (${paEmail}):`, reportDoc.plantAdminDelivery.error);
      }
    } else {
      reportDoc.plantAdminDelivery.status = "Skipped";
      reportDoc.plantAdminDelivery.error = "No active Plant Admin allocated for this supplier/plant.";
    }
  }

  reportDoc.emailFailureReason = computeAggregatedFailureReason(
    reportDoc.supplierDelivery,
    reportDoc.plantAdminDelivery
  );
  if (isRetry) {
    reportDoc.lastRetryAt = new Date();
  }

  await reportDoc.save();
  return reportDoc;
};

/**
 * Generates (idempotently) the DC Completion Report PDF, verifies it on disk, and sends email notifications.
 */
export const generateAndDistributeDCReport = async (
  slotDoc,
  triggeredBy = "",
  options = {}
) => {
  let reportDoc = await DCReport.findOne({ slotId: slotDoc.slotId });
  if (reportDoc && !options.forceRegenerate) {
    // Verify PDF exists on disk; recover if deleted or failed previously
    if (!verifyPdfFileOnDisk(reportDoc.pdfFileName).valid) {
      await ensureReportPdfBuffer(reportDoc);
    }
    return { report: reportDoc, alreadyExisted: true };
  }

  const supplierEmail = String(slotDoc.email || "").trim().toLowerCase();
  const supplierDoc = supplierEmail
    ? await SupplierModel.findOne({ email: supplierEmail, is_deleted: false }).lean()
    : null;

  const plantAdminDoc = await resolvePlantAdminForSlot(supplierDoc, slotDoc);
  const activePlantAdmin =
    plantAdminDoc && plantAdminDoc.status === "Active" ? plantAdminDoc : null;

  const { reportId, grnNumber } = await generateSequentialCodes();
  const pdfFileName = `${reportId}.pdf`;
  const pdfFullPath = path.join(DC_REPORTS_DIR, pdfFileName);

  const isBin = Number(slotDoc.bin) > 0;
  const itemType = isBin ? "bin" : "pallet";
  const itemCount = isBin ? Number(slotDoc.bin) : Number(slotDoc.pallet) || 0;
  const appointmentDate = moment(slotDoc.startDate).utc().format("YYYY-MM-DD");
  const appointmentTime = `${slotDoc.startTime} - ${slotDoc.endTime}`;
  const completionDate = slotDoc.updatedAt || new Date();

  reportDoc = await DCReport.create({
    reportId,
    grnNumber,
    slotId: slotDoc.slotId,
    appointmentRef: slotDoc._id,
    supplierId: supplierDoc?._id || null,
    supplierName: supplierDoc?.name || slotDoc.supplierName || "Supplier",
    supplierEmail: supplierDoc?.email || supplierEmail,
    plantAdminId: activePlantAdmin?._id || null,
    plantAdminName: activePlantAdmin?.admin_name || "",
    plantAdminEmail: activePlantAdmin?.email || "",
    plantName: slotDoc.warehouse || activePlantAdmin?.plant_dock_name || "",
    docType: slotDoc.doc_type || "",
    appointmentDate,
    appointmentTime,
    itemType,
    itemCount,
    vehicleNumber: slotDoc.vehicleNumber || "",
    vehicleType: slotDoc.vehicleType || "",
    vehicleMode: slotDoc.vehicleMode || "",
    actualStartTime: slotDoc.actualStartTime || "",
    actualEndTime: slotDoc.actualEndTime || "",
    completionDate,
    pdfFileName,
    pdfRelativePath: `uploads/dc-reports/${pdfFileName}`,
    pdfStatus: "Generating",
    pdfError: "",
    pdfGeneratedAt: null,
    supplierDelivery: {
      recipientEmail: supplierDoc?.email || supplierEmail,
      status: "Pending",
      error: "",
      sentAt: null,
      attempts: 0,
    },
    plantAdminDelivery: {
      recipientEmail: activePlantAdmin?.email || "",
      status: activePlantAdmin?.email ? "Pending" : "Skipped",
      error: activePlantAdmin?.email
        ? ""
        : "No active Plant Admin allocated for this supplier/plant.",
      sentAt: null,
      attempts: 0,
    },
    emailFailureReason: "",
    lastRetryAt: null,
    generatedBy: triggeredBy,
  });

  let pdfBuffer;
  try {
    pdfBuffer = await generateDCReportPdfBuffer(reportDoc.toObject(), pdfFullPath);
    const verified = verifyPdfFileOnDisk(pdfFileName);
    if (!verified.valid) {
      throw new Error("Generated PDF file missing or invalid after write.");
    }
    reportDoc.pdfStatus = "PDF Ready";
    reportDoc.pdfError = "";
    reportDoc.pdfGeneratedAt = new Date();
    await reportDoc.save();
  } catch (pdfErr) {
    reportDoc.pdfStatus = "PDF Generation Failed";
    reportDoc.pdfError = pdfErr.message || "Failed to generate PDF file.";
    await reportDoc.save();
    throw pdfErr;
  }

  if (!options.skipEmailDispatch) {
    await dispatchDCReportEmails(reportDoc, pdfBuffer, {
      target: "all",
      customTransporter: options.customTransporter || null,
      isRetry: false,
    });
  }

  return { report: reportDoc, alreadyExisted: false };
};

const verifyReportAuthorization = async (req, reportOrSlotEmail, plantAdminId = null) => {
  const role = req.user?.userType?.toLowerCase();
  if (role === "admin") {
    return { allowed: true };
  }

  if (role === "plant_admin") {
    const plantAdmin = await resolveActivePlantAdmin(req.user);
    if (!plantAdmin) {
      return {
        allowed: false,
        status: 403,
        message: "Forbidden: Plant Admin account is inactive or unavailable.",
      };
    }

    const ownsByReport =
      plantAdminId && String(plantAdminId) === String(plantAdmin._id);

    let ownsByAlloc = false;
    const sup = await SupplierModel.findOne(
      { email: String(reportOrSlotEmail || "").toLowerCase(), is_deleted: false },
      "_id"
    ).lean();
    if (sup) {
      const alloc = await SupplierAllocation.findOne({
        supplier_id: sup._id,
        admin_id: plantAdmin._id,
        allocation_status: "Active",
      }).lean();
      ownsByAlloc = Boolean(alloc);
    }

    if (!ownsByReport && !ownsByAlloc) {
      return {
        allowed: false,
        status: 403,
        message: "Forbidden: You can only access DC reports for your allocated plant.",
      };
    }
    return { allowed: true, plantAdmin };
  }

  if (role === "supplier") {
    if (
      String(reportOrSlotEmail || "").toLowerCase() !==
      String(req.user.userId || "").toLowerCase()
    ) {
      return {
        allowed: false,
        status: 403,
        message: "Forbidden: You can only access your own DC Completion Reports.",
      };
    }
    return { allowed: true };
  }

  return { allowed: false, status: 403, message: "Forbidden: Unauthorized role." };
};

const getOrRecoverReportForSlot = async (slotId, actorEmail = "") => {
  let report = await DCReport.findOne({ slotId });
  if (report) {
    return { report };
  }

  const slot = await SlotModel.findOne({ slotId }).lean();
  if (!slot) {
    return { errorStatus: 404, errorMessage: "Appointment not found." };
  }
  if (slot.status !== "GRN Completed") {
    return {
      errorStatus: 400,
      errorMessage: "DC Completion Report is available only after GRN Completed status.",
    };
  }

  const result = await generateAndDistributeDCReport(slot, actorEmail);
  return { report: result.report };
};

export const getDCReportBySlotId = async (req, res) => {
  try {
    const { slotId } = req.params;
    const { report, errorStatus, errorMessage } = await getOrRecoverReportForSlot(
      slotId,
      req.user?.userId || ""
    );
    if (!report) {
      return res.status(errorStatus).json({
        status: "error",
        code: errorStatus,
        message: errorMessage,
      });
    }

    const authz = await verifyReportAuthorization(
      req,
      report.supplierEmail,
      report.plantAdminId
    );
    if (!authz.allowed) {
      return res.status(authz.status).json({
        status: "error",
        code: authz.status,
        message: authz.message,
      });
    }

    if (!verifyPdfFileOnDisk(report.pdfFileName).valid) {
      await ensureReportPdfBuffer(report);
    }

    return res.status(200).json({
      status: "success",
      code: 200,
      dcReport: sanitizeDCReportForRole(report, req.user?.userType),
    });
  } catch (error) {
    console.error("Error fetching DC report:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch DC Completion Report",
      error: error.message,
    });
  }
};

export const downloadDCReportPdf = async (req, res) => {
  try {
    const { slotId } = req.params;
    const { download } = req.query;

    const slot = await SlotModel.findOne({ slotId }).lean();
    if (!slot) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Appointment not found.",
      });
    }

    if (slot.status !== "GRN Completed") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "DC Completion Report PDF is only generated after GRN Completed.",
      });
    }

    let report = await DCReport.findOne({ slotId });
    if (!report) {
      // Authorize before generating/recovering
      const preAuth = await verifyReportAuthorization(req, slot.email, null);
      if (!preAuth.allowed) {
        return res.status(preAuth.status).json({
          status: "error",
          code: preAuth.status,
          message: preAuth.message,
        });
      }
      const created = await generateAndDistributeDCReport(slot, req.user?.userId || "", {
        skipEmailDispatch: true,
      });
      report = created.report;
    } else {
      const authz = await verifyReportAuthorization(
        req,
        report.supplierEmail,
        report.plantAdminId
      );
      if (!authz.allowed) {
        return res.status(authz.status).json({
          status: "error",
          code: authz.status,
          message: authz.message,
        });
      }
    }

    const pdfBuffer = await ensureReportPdfBuffer(report);
    const disposition = download === "true" ? "attachment" : "inline";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${report.pdfFileName}"`
    );
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error("Error downloading DC report PDF:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to generate or download DC Completion Report PDF",
      error: error.message,
    });
  }
};

export const resendDCReportEmails = async (req, res) => {
  try {
    const { slotId } = req.params;
    const { target = "failed" } = req.body || {};

    if (!["failed", "all", "supplier", "plant_admin"].includes(target)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Invalid target. Expected 'failed', 'all', 'supplier', or 'plant_admin'.",
      });
    }

    const slot = await SlotModel.findOne({ slotId }).lean();
    if (!slot) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Appointment not found.",
      });
    }

    if (slot.status !== "GRN Completed") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "DC Completion Report is only available after status is GRN Completed.",
      });
    }

    let report = await DCReport.findOne({ slotId });
    if (!report) {
      const preAuth = await verifyReportAuthorization(req, slot.email, null);
      if (!preAuth.allowed) {
        return res.status(preAuth.status).json({
          status: "error",
          code: preAuth.status,
          message: preAuth.message,
        });
      }
      const created = await generateAndDistributeDCReport(slot, req.user?.userId || "");
      report = created.report;
    } else {
      const authz = await verifyReportAuthorization(
        req,
        report.supplierEmail,
        report.plantAdminId
      );
      if (!authz.allowed) {
        return res.status(authz.status).json({
          status: "error",
          code: authz.status,
          message: authz.message,
        });
      }

      const supplierDoc = await SupplierModel.findOne({
        email: report.supplierEmail,
        is_deleted: false,
      }).lean();
      const latestAdmin = await resolvePlantAdminForSlot(supplierDoc, slot);
      if (latestAdmin && latestAdmin.status === "Active") {
        report.plantAdminId = latestAdmin._id;
        report.plantAdminName = latestAdmin.admin_name;
        report.plantAdminEmail = latestAdmin.email;
      }

      const pdfBuffer = await ensureReportPdfBuffer(report);
      await dispatchDCReportEmails(report, pdfBuffer, { target, isRetry: true });
    }

    const supSt = normalizeDeliveryStatus(report.supplierDelivery?.status);
    const paSt = normalizeDeliveryStatus(report.plantAdminDelivery?.status);
    const allOk = supSt === "Sent" && (paSt === "Sent" || paSt === "Skipped");
    const anyOk = supSt === "Sent" || paSt === "Sent";

    return res.status(200).json({
      status: allOk ? "success" : anyOk ? "partial_failure" : "failed",
      code: 200,
      message: allOk
        ? "DC Completion Report email delivery succeeded."
        : report.emailFailureReason ||
          "Email delivery failed. Please check SMTP configuration in backend/.env.",
      dcReport: sanitizeDCReportForRole(report, req.user?.userType),
    });
  } catch (error) {
    console.error("Error resending DC report emails:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to resend DC Completion Report",
      error: error.message,
    });
  }
};

export const attachDCReportsToSlots = async (slots, userRole) => {
  const list = Array.isArray(slots) ? slots : [];
  const slotIds = list.map((s) => s.slotId).filter(Boolean);
  if (slotIds.length === 0) return list;

  const reports = await DCReport.find({ slotId: { $in: slotIds } }).lean();
  const reportMap = new Map(reports.map((r) => [r.slotId, r]));

  const enriched = await Promise.all(
    list.map(async (s) => {
      const plain = s.toObject ? s.toObject() : s;
      let rep = reportMap.get(plain.slotId) || null;

      // Lazily ensure PDF & DB record exist if an appointment was already GRN Completed
      if (plain.status === "GRN Completed" && !rep) {
        try {
          const created = await generateAndDistributeDCReport(plain, "system", {
            skipEmailDispatch: true,
          });
          rep = created.report;
        } catch (err) {
          console.error("[DCReport] Auto-recover failed for slot:", plain.slotId, err.message);
        }
      } else if (rep && !verifyPdfFileOnDisk(rep.pdfFileName).valid) {
        try {
          const doc = await DCReport.findById(rep._id);
          if (doc) {
            await ensureReportPdfBuffer(doc);
            rep = doc;
          }
        } catch (err) {
          console.error("[DCReport] Disk PDF recover failed:", rep.pdfFileName, err.message);
        }
      }

      return {
        ...plain,
        dcReport: rep ? sanitizeDCReportForRole(rep, userRole) : null,
      };
    })
  );

  return enriched;
};
