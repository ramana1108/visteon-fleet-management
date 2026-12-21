import mongoose from "mongoose";
import BlockedSlot from "../../models/blockedSlot.js";
import Configuration from "../../models/configuration.js";
import SupplierModel from "../../models/supplier.js";
import SupplierAllocation from "../../models/supplierAllocation.js";
import SlotModel from "../../models/appointment.js";
import { resolveActivePlantAdmin } from "../../middleware/authMiddleware.js";
import {
  ALLOWED_BLOCK_REASONS,
  formatMinutesTo12Hour,
  getActiveFixedBreaks,
  intervalsOverlap,
  parseTimeToMinutes,
} from "../../utils/timeSlots.js";

const buildBlockError = (statusCode, message, extra = {}) => ({
  error: { statusCode, message, extra },
});

const getEffectiveEndMinutes = (startMinutes, endMinutes) =>
  endMinutes === 0 && startMinutes >= 0 ? 1440 : endMinutes;

const scopesIntersect = (a, b) =>
  a.scope === "global" ||
  b.scope === "global" ||
  (a.supplierId && b.supplierId && String(a.supplierId) === String(b.supplierId));

const dimensionsIntersect = (a, b) => {
  const warehouseMatch = !a.warehouse || !b.warehouse || a.warehouse === b.warehouse;
  const docMatch = !a.doc_type || !b.doc_type || a.doc_type === b.doc_type;
  return warehouseMatch && docMatch;
};

const getActivePlantAdminScope = async (plantAdminId) => {
  const activeAllocs = await SupplierAllocation.find({
    admin_id: plantAdminId,
    allocation_status: "Active",
  })
    .populate("supplier_id", "email is_deleted")
    .lean();

  const valid = activeAllocs.filter((a) => a.supplier_id && !a.supplier_id.is_deleted);
  const supplierIds = valid.map((a) => a.supplier_id._id);
  const supplierIdStrings = new Set(supplierIds.map((id) => String(id)));
  const supplierEmails = valid.map((a) => a.supplier_id.email.toLowerCase());
  return { supplierIds, supplierIdStrings, supplierEmails };
};

const normalizeDockText = (str) =>
  String(str || "")
    .toLowerCase()
    .replace(/\bdock\b/g, "doc")
    .replace(/\s+/g, " ")
    .trim();

const dockMatchesPlantAdmin = (blk, plantDockName) => {
  if (!blk.warehouse && !blk.doc_type) return true;
  const normPlant = normalizeDockText(plantDockName);
  if (!normPlant) return true;
  const whNorm = normalizeDockText(blk.warehouse);
  const docNorm = normalizeDockText(blk.doc_type);
  if (docNorm) {
    return normPlant.includes(docNorm);
  }
  if (whNorm) {
    return normPlant.includes(whNorm);
  }
  return true;
};

const isBlockRelevantToPlantAdmin = (blk, plantAdmin, scopeData) => {
  if (blk.plantAdminId) {
    return String(blk.plantAdminId) === String(plantAdmin._id);
  }
  if (blk.scope === "supplier") {
    return Boolean(blk.supplierId && scopeData.supplierIdStrings.has(String(blk.supplierId)));
  }
  return dockMatchesPlantAdmin(blk, plantAdmin.plant_dock_name);
};

const validateAndPrepareBlock = async (
  body,
  adminEmail,
  excludeId = null,
  isUpdate = false,
  plantAdmin = null
) => {
  const {
    scope,
    supplierScope,
    supplierId = null,
    warehouse = null,
    warehouseId = null,
    dockScope = "all",
    doc_type = null,
    dockId = null,
    blockDate,
    startTime,
    endTime,
    status = "Active",
    reasonCategory,
    reason,
    customReason = "",
    description = "",
    confirmWithExistingBookings = false,
  } = body;

  const resolvedScope =
    scope === "supplier" || supplierScope === "specific" ? "supplier" : "global";
  const resolvedSupplierScope = resolvedScope === "supplier" ? "specific" : "all";

  if (!blockDate || !/^\d{4}-\d{2}-\d{2}$/.test(blockDate)) {
    return buildBlockError(400, "Valid blockDate (YYYY-MM-DD) is required.");
  }

  const parsedDate = new Date(`${blockDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    return buildBlockError(400, "Block date is invalid.");
  }

  const startMinutes = parseTimeToMinutes(startTime);
  const rawEndMinutes = parseTimeToMinutes(endTime);
  if (startMinutes === null || rawEndMinutes === null) {
    return buildBlockError(400, "Valid startTime and endTime are required.");
  }

  const endMinutes = getEffectiveEndMinutes(startMinutes, rawEndMinutes);
  if (startMinutes >= endMinutes) {
    return buildBlockError(400, "Start time must be earlier than end time.");
  }

  const configDoc = await Configuration.findOne({}).lean();

  const chosenCategory = reasonCategory || reason;
  if (!ALLOWED_BLOCK_REASONS.includes(chosenCategory)) {
    return buildBlockError(400, "Please select a valid blocking reason.");
  }

  const trimmedCustom = String(customReason || "").trim();
  const finalReason =
    chosenCategory === "Other"
      ? trimmedCustom || (reason && reason !== "Other" ? String(reason).trim() : "Other")
      : chosenCategory;

  if (status !== "Active" && status !== "Inactive") {
    return buildBlockError(400, "Status must be either 'Active' or 'Inactive'.");
  }

  let resolvedSupplierId = null;
  let resolvedSupplierEmail = null;
  let resolvedSupplierName = "All Suppliers";

  if (resolvedScope === "supplier") {
    if (!supplierId || !mongoose.Types.ObjectId.isValid(supplierId)) {
      return buildBlockError(400, "Please select a valid supplier.");
    }
    const supplierDoc = await SupplierModel.findOne({
      _id: supplierId,
      is_deleted: false,
    }).lean();
    if (!supplierDoc) {
      return buildBlockError(404, "Selected supplier not found.");
    }
    resolvedSupplierId = supplierDoc._id;
    resolvedSupplierEmail = supplierDoc.email.toLowerCase();
    resolvedSupplierName = supplierDoc.name || supplierDoc.email;
  }

  let plantAdminScopeData = null;
  if (plantAdmin) {
    plantAdminScopeData = await getActivePlantAdminScope(plantAdmin._id);
    if (resolvedScope === "supplier") {
      if (!plantAdminScopeData.supplierIdStrings.has(String(resolvedSupplierId))) {
        return buildBlockError(
          403,
          "Forbidden: You can only create blocked periods for suppliers allocated to your account."
        );
      }
    } else if (plantAdminScopeData.supplierIds.length === 0) {
      return buildBlockError(
        400,
        "No suppliers are currently allocated to your Plant Admin account."
      );
    }
  }

  // Validate warehouse and dock scope dynamically against Configuration.warehouses
  const configuredWarehouses = Array.isArray(configDoc?.warehouses) ? configDoc.warehouses : [];
  let cleanWarehouse = warehouse ? String(warehouse).trim() : null;
  let resolvedWarehouseId = warehouseId ? String(warehouseId).trim() : null;

  if (cleanWarehouse && configuredWarehouses.length > 0) {
    const matchedWh = configuredWarehouses.find((w) => w.name === cleanWarehouse);
    if (!matchedWh) {
      return buildBlockError(400, `Warehouse '${cleanWarehouse}' not found in configuration.`);
    }
    resolvedWarehouseId = matchedWh._id ? String(matchedWh._id) : resolvedWarehouseId;
  } else if (resolvedWarehouseId && configuredWarehouses.length > 0) {
    const matchedWh = configuredWarehouses.find((w) => String(w._id) === resolvedWarehouseId);
    if (!matchedWh) {
      return buildBlockError(400, "Selected warehouse not found in configuration.");
    }
    cleanWarehouse = matchedWh.name;
  }

  const resolvedDockScope = dockScope === "specific" || doc_type ? "specific" : "all";
  let cleanDocType = resolvedDockScope === "specific" && doc_type ? String(doc_type).trim() : null;
  let resolvedDockId = resolvedDockScope === "specific" && dockId ? String(dockId).trim() : null;

  if (resolvedDockScope === "specific") {
    if (!cleanDocType && !resolvedDockId) {
      return buildBlockError(400, "Please select a specific dock when Dock Scope is Specific Dock.");
    }
    if (configuredWarehouses.length > 0) {
      const candidateWarehouses = cleanWarehouse
        ? configuredWarehouses.filter((w) => w.name === cleanWarehouse)
        : configuredWarehouses;
      let matchedDoc = null;
      for (const wh of candidateWarehouses) {
        const docs = Array.isArray(wh.documents) ? wh.documents : [];
        matchedDoc = docs.find(
          (d) =>
            (cleanDocType && d.name === cleanDocType) ||
            (resolvedDockId && String(d._id) === resolvedDockId)
        );
        if (matchedDoc) {
          cleanDocType = matchedDoc.name;
          resolvedDockId = matchedDoc._id ? String(matchedDoc._id) : resolvedDockId;
          break;
        }
      }
      if (!matchedDoc) {
        return buildBlockError(
          400,
          cleanWarehouse
            ? `Dock '${cleanDocType || resolvedDockId}' does not belong to '${cleanWarehouse}'.`
            : "Selected dock was not found in configuration."
        );
      }
    }
  }

  const normalizedStart = formatMinutesTo12Hour(startMinutes);
  const normalizedEnd = formatMinutesTo12Hour(endMinutes);

  const candidate = {
    scope: resolvedScope,
    supplierScope: resolvedSupplierScope,
    supplierId: resolvedSupplierId,
    supplierEmail: resolvedSupplierEmail,
    supplierName: resolvedSupplierName,
    warehouseId: resolvedWarehouseId,
    warehouse: cleanWarehouse,
    dockScope: resolvedDockScope,
    dockId: resolvedDockId,
    doc_type: cleanDocType,
    blockDate,
    startTime: normalizedStart,
    endTime: normalizedEnd,
    status,
    reasonCategory: chosenCategory,
    reason: finalReason,
    description: typeof description === "string" ? description.trim() : "",
    ...(plantAdmin
      ? { plantAdminId: plantAdmin._id }
      : isUpdate
      ? {}
      : { plantAdminId: null }),
    ...(isUpdate ? { updatedBy: adminEmail } : { createdBy: adminEmail, updatedBy: adminEmail }),
  };

  if (status === "Active") {
    // Prevent duplicate / overlapping active blocks
    const existingBlocksQuery = { blockDate, status: { $ne: "Inactive" } };
    if (excludeId) {
      existingBlocksQuery._id = { $ne: excludeId };
    }
    if (plantAdmin) {
      existingBlocksQuery.$or = [
        { plantAdminId: plantAdmin._id },
        { plantAdminId: null },
      ];
    } else {
      existingBlocksQuery.plantAdminId = null;
    }
    const existingBlocks = await BlockedSlot.find(existingBlocksQuery).lean();
    const overlappingBlock = existingBlocks.find((blk) => {
      const blkStart = parseTimeToMinutes(blk.startTime);
      const blkRawEnd = parseTimeToMinutes(blk.endTime);
      if (blkStart === null || blkRawEnd === null) return false;
      const blkEnd = getEffectiveEndMinutes(blkStart, blkRawEnd);
      return (
        intervalsOverlap(startMinutes, endMinutes, blkStart, blkEnd) &&
        scopesIntersect(candidate, blk) &&
        dimensionsIntersect(candidate, blk)
      );
    });

    if (overlappingBlock) {
      return buildBlockError(
        409,
        `Overlaps with existing ${overlappingBlock.supplierName || "All Suppliers"} block (${overlappingBlock.startTime} - ${overlappingBlock.endTime}: ${overlappingBlock.reason}).`
      );
    }

    // Warn if existing confirmed bookings overlap and admin has not confirmed resolution
    const dayStart = new Date(`${blockDate}T00:00:00.000Z`);
    const dayEnd = new Date(`${blockDate}T23:59:59.999Z`);
    const bookingQuery = {
      startDate: { $gte: dayStart, $lte: dayEnd },
      status: { $ne: "Cancelled" },
    };
    if (resolvedScope === "supplier" && resolvedSupplierEmail) {
      bookingQuery.email = resolvedSupplierEmail;
    } else if (plantAdmin && plantAdminScopeData) {
      bookingQuery.email = { $in: plantAdminScopeData.supplierEmails };
    }
    if (cleanWarehouse) {
      bookingQuery.warehouse = cleanWarehouse;
    }
    if (cleanDocType) {
      bookingQuery.doc_type = cleanDocType;
    }

    const dayBookings = await SlotModel.find(bookingQuery).lean();
    const conflictingBookings = dayBookings
      .filter((slot) => {
        const slotStart = parseTimeToMinutes(slot.startTime);
        const slotEnd = parseTimeToMinutes(slot.endTime);
        if (slotStart === null || slotEnd === null) return false;
        const effectiveEnd = slotEnd <= slotStart ? 1440 : slotEnd;
        return intervalsOverlap(startMinutes, endMinutes, slotStart, effectiveEnd);
      })
      .map((slot) => ({
        slotId: slot.slotId,
        supplierName: slot.supplierName,
        email: slot.email,
        startTime: slot.startTime,
        endTime: slot.endTime,
        warehouse: slot.warehouse,
        doc_type: slot.doc_type,
        status: slot.status,
      }));

    if (conflictingBookings.length > 0 && !confirmWithExistingBookings) {
      return buildBlockError(
        409,
        `${conflictingBookings.length} existing confirmed booking(s) overlap with ${normalizedStart} - ${normalizedEnd}. Existing bookings will not be deleted; confirm to block new bookings for this slot anyway.`,
        { requiresResolution: true, conflictingBookings }
      );
    }
  }

  return { data: candidate };
};

export const getBlockedSlots = async (req, res) => {
  try {
    const { date, warehouse, doc_type, supplierId, status, search } = req.query;
    const role = req.user?.userType?.toLowerCase();
    const isSupplier = role === "supplier";
    const isPlantAdmin = role === "plant_admin";
    const query = {};

    if (date) {
      query.blockDate = date;
    }

    let plantAdmin = null;
    let plantAdminScopeData = null;
    let supplierActiveAdminId = null;

    if (isSupplier) {
      const supplierDoc = await SupplierModel.findOne(
        { email: req.user.userId.toLowerCase(), is_deleted: false },
        "_id"
      ).lean();
      if (supplierDoc) {
        const activeAlloc = await SupplierAllocation.findOne({
          supplier_id: supplierDoc._id,
          allocation_status: "Active",
        })
          .populate("admin_id", "status")
          .lean();
        if (activeAlloc?.admin_id?.status === "Active") {
          supplierActiveAdminId = String(activeAlloc.admin_id._id);
        }
      }
      query.status = { $ne: "Inactive" };
      query.$or = [
        { scope: "global" },
        { scope: "supplier", supplierEmail: req.user.userId.toLowerCase() },
      ];
    } else {
      if (isPlantAdmin) {
        plantAdmin = await resolveActivePlantAdmin(req.user);
        if (!plantAdmin) {
          return res.status(403).json({
            status: "error",
            code: 403,
            message: "Forbidden: Plant Admin account is inactive or unavailable",
          });
        }
        plantAdminScopeData = await getActivePlantAdminScope(plantAdmin._id);
      }

      if (status === "Active") {
        query.status = { $ne: "Inactive" };
      } else if (status === "Inactive") {
        query.status = "Inactive";
      }
      if (supplierId === "global") {
        query.scope = "global";
      } else if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) {
        query.supplierId = supplierId;
      }
    }

    const [blocks, configDoc] = await Promise.all([
      BlockedSlot.find(query).sort({ blockDate: 1, createdAt: -1 }).lean(),
      Configuration.findOne({}).lean(),
    ]);

    const searchLower = search ? String(search).trim().toLowerCase() : "";
    const filteredBlocks = blocks.filter((blk) => {
      if (isSupplier && blk.plantAdminId) {
        if (!supplierActiveAdminId || String(blk.plantAdminId) !== supplierActiveAdminId) {
          return false;
        }
      }
      if (isPlantAdmin && plantAdmin && plantAdminScopeData) {
        if (!isBlockRelevantToPlantAdmin(blk, plantAdmin, plantAdminScopeData)) {
          return false;
        }
      }
      const whMatch = !warehouse || !blk.warehouse || blk.warehouse === warehouse;
      const docMatch = !doc_type || !blk.doc_type || blk.doc_type === doc_type;
      const searchMatch =
        !searchLower ||
        (blk.reason || "").toLowerCase().includes(searchLower) ||
        (blk.description || "").toLowerCase().includes(searchLower);
      return whMatch && docMatch && searchMatch;
    });

    return res.status(200).json({
      status: "success",
      code: 200,
      blockedSlots: filteredBlocks,
      fixedBreaks: getActiveFixedBreaks(configDoc),
    });
  } catch (error) {
    console.error("Error fetching blocked slots:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch blocked slots",
      error: error.message,
    });
  }
};

export const getSupplierCalendarBlockedSlots = async (req, res) => {
  try {
    const { date, warehouse, doc_type } = req.query;
    const isSupplier = req.user?.userType?.toLowerCase() === "supplier";
    const query = {
      status: { $ne: "Inactive" },
    };
    if (date) {
      query.blockDate = date;
    }

    let supplierActiveAdminId = null;
    if (isSupplier) {
      const supplierDoc = await SupplierModel.findOne(
        { email: req.user.userId.toLowerCase(), is_deleted: false },
        "_id"
      ).lean();
      if (supplierDoc) {
        const activeAlloc = await SupplierAllocation.findOne({
          supplier_id: supplierDoc._id,
          allocation_status: "Active",
        })
          .populate("admin_id", "status")
          .lean();
        if (activeAlloc?.admin_id?.status === "Active") {
          supplierActiveAdminId = String(activeAlloc.admin_id._id);
        }
      }
      query.$or = [
        { scope: "global" },
        { scope: "supplier", supplierEmail: req.user.userId.toLowerCase() },
      ];
    }

    const [blocks, configDoc] = await Promise.all([
      BlockedSlot.find(query).sort({ blockDate: 1, createdAt: -1 }).lean(),
      Configuration.findOne({}).lean(),
    ]);

    const filteredBlocks = blocks.filter((blk) => {
      if (isSupplier && blk.plantAdminId) {
        if (!supplierActiveAdminId || String(blk.plantAdminId) !== supplierActiveAdminId) {
          return false;
        }
      }
      const whMatch = !warehouse || !blk.warehouse || blk.warehouse === warehouse;
      const docMatch = !doc_type || !blk.doc_type || blk.doc_type === doc_type;
      return whMatch && docMatch;
    });

    return res.status(200).json({
      status: "success",
      code: 200,
      blockedSlots: filteredBlocks,
      fixedBreaks: getActiveFixedBreaks(configDoc),
    });
  } catch (error) {
    console.error("Error fetching calendar blocked slots:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch calendar blocked slots",
      error: error.message,
    });
  }
};

export const createBlockedSlot = async (req, res) => {
  try {
    const result = await validateAndPrepareBlock(
      req.body,
      req.user.userId,
      null,
      false,
      req.plantAdmin || null
    );
    if (result.error) {
      return res.status(result.error.statusCode).json({
        status: "error",
        code: result.error.statusCode,
        message: result.error.message,
        ...result.error.extra,
      });
    }

    const created = await BlockedSlot.create(result.data);
    return res.status(201).json({
      status: "success",
      code: 201,
      message: "Blocked time slot created successfully",
      blockedSlot: created,
    });
  } catch (error) {
    console.error("Error creating blocked slot:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to create blocked slot",
      error: error.message,
    });
  }
};

export const updateBlockedSlot = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid block ID" });
    }

    const existing = await BlockedSlot.findById(id);
    if (!existing) {
      return res.status(404).json({ status: "error", code: 404, message: "Blocked slot not found" });
    }

    if (req.plantAdmin) {
      if (!existing.plantAdminId || String(existing.plantAdminId) !== String(req.plantAdmin._id)) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: You can only edit blocked periods created by your Plant Admin account.",
        });
      }
    }

    const result = await validateAndPrepareBlock(
      req.body,
      req.user.userId,
      id,
      true,
      req.plantAdmin || null
    );
    if (result.error) {
      return res.status(result.error.statusCode).json({
        status: "error",
        code: result.error.statusCode,
        message: result.error.message,
        ...result.error.extra,
      });
    }

    Object.assign(existing, result.data);
    const updated = await existing.save();

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Blocked time slot updated successfully",
      blockedSlot: updated,
    });
  } catch (error) {
    console.error("Error updating blocked slot:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to update blocked slot",
      error: error.message,
    });
  }
};

export const toggleBlockedSlotStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid block ID" });
    }

    const existing = await BlockedSlot.findById(id);
    if (!existing) {
      return res.status(404).json({ status: "error", code: 404, message: "Blocked slot not found" });
    }

    if (req.plantAdmin) {
      if (!existing.plantAdminId || String(existing.plantAdminId) !== String(req.plantAdmin._id)) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: You can only update blocked periods created by your Plant Admin account.",
        });
      }
    }

    const nextStatus =
      req.body?.status === "Active" || req.body?.status === "Inactive"
        ? req.body.status
        : existing.status === "Inactive"
        ? "Active"
        : "Inactive";

    if (nextStatus === "Active") {
      const result = await validateAndPrepareBlock(
        {
          scope: existing.scope,
          supplierScope: existing.supplierScope,
          supplierId: existing.supplierId,
          warehouse: existing.warehouse,
          warehouseId: existing.warehouseId,
          dockScope: existing.dockScope,
          doc_type: existing.doc_type,
          dockId: existing.dockId,
          blockDate: existing.blockDate,
          startTime: existing.startTime,
          endTime: existing.endTime,
          status: "Active",
          reasonCategory: existing.reasonCategory,
          reason: existing.reason,
          description: existing.description,
          confirmWithExistingBookings: Boolean(req.body?.confirmWithExistingBookings),
        },
        req.user.userId,
        id,
        true,
        req.plantAdmin || null
      );
      if (result.error) {
        return res.status(result.error.statusCode).json({
          status: "error",
          code: result.error.statusCode,
          message: result.error.message,
          ...result.error.extra,
        });
      }
    }

    existing.status = nextStatus;
    existing.updatedBy = req.user.userId;
    const updated = await existing.save();

    return res.status(200).json({
      status: "success",
      code: 200,
      message: `Blocked period ${nextStatus === "Active" ? "activated" : "deactivated"} successfully`,
      blockedSlot: updated,
    });
  } catch (error) {
    console.error("Error toggling blocked slot status:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to update block status",
      error: error.message,
    });
  }
};

export const deleteBlockedSlot = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid block ID" });
    }

    if (req.plantAdmin) {
      const existing = await BlockedSlot.findById(id).lean();
      if (!existing) {
        return res.status(404).json({ status: "error", code: 404, message: "Blocked slot not found" });
      }
      if (!existing.plantAdminId || String(existing.plantAdminId) !== String(req.plantAdmin._id)) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: You can only delete blocked periods created by your Plant Admin account.",
        });
      }
    }

    const deleted = await BlockedSlot.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ status: "error", code: 404, message: "Blocked slot not found" });
    }

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Blocked time slot deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting blocked slot:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to delete blocked slot",
      error: error.message,
    });
  }
};

const VALID_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const DEFAULT_BOOKING_WINDOW = {
  isEnabled: true,
  startTime: "",
  endTime: "",
  slotDuration: null,
  allowedDays: VALID_DAYS,
};

export const updateSupplierBookingWindow = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid supplier ID" });
    }

    if (req.plantAdmin) {
      const hasAlloc = await SupplierAllocation.findOne({
        supplier_id: id,
        admin_id: req.plantAdmin._id,
        allocation_status: "Active",
      }).lean();
      if (!hasAlloc) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: This supplier is not allocated to your Plant Admin account.",
        });
      }
    }

    const supplier = await SupplierModel.findOne({ _id: id, is_deleted: false });
    if (!supplier) {
      return res.status(404).json({ status: "error", code: 404, message: "Supplier not found" });
    }

    const {
      isEnabled = true,
      startTime = "",
      endTime = "",
      slotDuration = null,
      allowedDays = VALID_DAYS,
    } = req.body;

    const cleanStart = typeof startTime === "string" ? startTime.trim() : "";
    const cleanEnd = typeof endTime === "string" ? endTime.trim() : "";

    if ((cleanStart && !cleanEnd) || (!cleanStart && cleanEnd)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Provide both start time and end time, or leave both blank for full dock hours.",
      });
    }

    if (cleanStart && cleanEnd) {
      const startMin = parseTimeToMinutes(cleanStart);
      const endMin = parseTimeToMinutes(cleanEnd);
      if (startMin === null || endMin === null || startMin >= endMin) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Permitted start time must be earlier than end time.",
        });
      }
    }

    let normalizedSlotDuration = null;
    if (slotDuration !== null && slotDuration !== undefined && String(slotDuration).trim() !== "") {
      const parsedDuration = Number(slotDuration);
      if (Number.isNaN(parsedDuration) || parsedDuration < 5) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Slot duration must be 5–60 minutes (leave blank or > 60 for global grid step).",
        });
      }
      normalizedSlotDuration = parsedDuration > 60 ? null : Math.round(parsedDuration);
    }

    const normalizedDays = Array.isArray(allowedDays)
      ? allowedDays.filter((d) => VALID_DAYS.includes(d))
      : VALID_DAYS;

    supplier.bookingWindow = {
      isEnabled: Boolean(isEnabled),
      startTime: cleanStart,
      endTime: cleanEnd,
      slotDuration: normalizedSlotDuration,
      allowedDays: normalizedDays,
    };

    const updated = await supplier.save();
    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Supplier booking window updated successfully",
      supplier: {
        _id: updated._id,
        name: updated.name,
        email: updated.email,
        phoneNo: updated.phoneNo,
        region: updated.region,
        bookingWindow: updated.bookingWindow,
      },
    });
  } catch (error) {
    console.error("Error updating supplier booking window:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to update supplier booking window",
      error: error.message,
    });
  }
};

export const revokeSupplierBookingWindow = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid supplier ID" });
    }

    if (req.plantAdmin) {
      const hasAlloc = await SupplierAllocation.findOne({
        supplier_id: id,
        admin_id: req.plantAdmin._id,
        allocation_status: "Active",
      }).lean();
      if (!hasAlloc) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: This supplier is not allocated to your Plant Admin account.",
        });
      }
    }

    const supplier = await SupplierModel.findOne({ _id: id, is_deleted: false });
    if (!supplier) {
      return res.status(404).json({ status: "error", code: 404, message: "Supplier not found" });
    }

    const currentWindow = supplier.bookingWindow || DEFAULT_BOOKING_WINDOW;
    supplier.bookingWindow = {
      ...DEFAULT_BOOKING_WINDOW,
      ...(currentWindow.toObject ? currentWindow.toObject() : currentWindow),
      isEnabled: false,
    };

    const updated = await supplier.save();
    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Supplier booking permission revoked successfully",
      supplier: {
        _id: updated._id,
        name: updated.name,
        email: updated.email,
        phoneNo: updated.phoneNo,
        region: updated.region,
        bookingWindow: updated.bookingWindow,
      },
    });
  } catch (error) {
    console.error("Error revoking supplier booking permission:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to revoke supplier booking permission",
      error: error.message,
    });
  }
};

export const getMySupplierBookingWindow = async (req, res) => {
  try {
    const email = req.user?.userId?.toLowerCase();
    const supplier = await SupplierModel.findOne({ email, is_deleted: false }).lean();
    if (!supplier) {
      return res.status(200).json({
        status: "success",
        code: 200,
        bookingWindow: DEFAULT_BOOKING_WINDOW,
      });
    }

    const bw = supplier.bookingWindow || {};
    return res.status(200).json({
      status: "success",
      code: 200,
      bookingWindow: {
        isEnabled: bw.isEnabled ?? true,
        startTime: bw.startTime || "",
        endTime: bw.endTime || "",
        slotDuration: bw.slotDuration ?? null,
        allowedDays: Array.isArray(bw.allowedDays) ? bw.allowedDays : VALID_DAYS,
      },
    });
  } catch (error) {
    console.error("Error fetching supplier booking window:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch booking window",
      error: error.message,
    });
  }
};
