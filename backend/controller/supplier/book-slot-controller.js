import mongoose from "mongoose";
import SlotModel from "../../models/appointment.js";

import Configuration from "../../models/configuration.js";
import BlockedSlot from "../../models/blockedSlot.js";
import SupplierModel from "../../models/supplier.js";
import SupplierAllocation from "../../models/supplierAllocation.js";
import PlantAdmin from "../../models/plantAdmin.js";
import DCReport from "../../models/dcReport.js";
import {
  attachDCReportsToSlots,
  generateAndDistributeDCReport,
  sanitizeDCReportForRole,
} from "../admin/dc-report-controller.js";
import { resolveActivePlantAdmin } from "../../middleware/authMiddleware.js";
import moment from "moment-timezone"; // Import moment-timezone
import { isValidTimeFormat } from "../../utils/helper.js";
import {
  APP_TIMEZONE,
  formatMinutesTo12Hour,
  getActiveFixedBreaks,
  intervalsOverlap,
  parseTimeToMinutes,
  validateMinimumAdvanceBooking,
} from "../../utils/timeSlots.js";
import {
  buildSlotLockKey,
  withSlotBookingTransaction,
} from "../../utils/slotTransaction.js";

// export const bookSlot = async (req, res) => {
//   const { supplier_type, number, startDate, startTime, supplierName, supplierDescription, doc_type } = req.body;
//   const email = req.user.userId; // Get user email

//   // Validate required fields
//   if (!email || !startDate || !startTime || !supplierName || !supplierDescription || number === undefined) {
//     return res.status(400).json({ message: "All fields are required" });
//   }

//   try {
//     // Check if the slot is already booked for the given startDate and startTime
//     const existingSlot = await SlotModel.findOne({ startDate, startTime, doc_type });
//     if (existingSlot) {
//       return res.status(400).json({ message: "This slot is already booked by another supplier" });
//     }

//     const user = await Configuration.findOne({});
//     if (!user) {
//       return res.status(404).json({ status: "error", code: 404, message: "Admin not found" });
//     }

//     const timeSlot = user.time_slot;
//     let configuration;
//     if (supplier_type === "bin") {
//       configuration = user.bin;
//     } else if (supplier_type === "pallet") {
//       configuration = user.pallet;
//     } else {
//       return res.status(400).json({ message: "Invalid supplier type" });
//     }

//     // Calculate the duration in minutes
//     let duration = number * configuration;
//     if (duration % timeSlot !== 0) {
//       duration = Math.ceil(duration / timeSlot) * timeSlot;
//     }

//     // Parse start time and calculate end time
//     const startDateTime = moment(`${startDate} ${startTime}`, "YYYY-MM-DD hh:mm A");
//     const endDateTime = startDateTime.clone().add(duration, "minutes");

//     // If the slot goes past midnight, split into two slots
//     if (endDateTime.format("YYYY-MM-DD") !== startDate) {
//       const firstSlotEnd = moment(`${startDate} 11:59 PM`, "YYYY-MM-DD hh:mm A");
//       const secondSlotStart = firstSlotEnd.clone().add(1, "minute");
//       const secondSlotEnd = endDateTime;

//       // First slot (same date)
//       const firstSlot = new SlotModel({
//         email,
//         startDate,
//         startTime,
//         endTime: firstSlotEnd.format("hh:mm A"),
//         supplierName,
//         supplierDescription,
//         status: "Shipment In Transit",
//         doc_type,
//         slotId: new mongoose.Types.ObjectId().toString(),
//         [supplier_type]: number,
//       });

//       // Second slot (next day)
//       const secondSlot = new SlotModel({
//         email,
//         startDate: secondSlotStart.format("YYYY-MM-DD"),
//         startTime: secondSlotStart.format("hh:mm A"),
//         endTime: secondSlotEnd.format("hh:mm A"),
//         supplierName,
//         supplierDescription,
//         status: "Shipment In Transit",
//         doc_type,
//         slotId: new mongoose.Types.ObjectId().toString(),
//         [supplier_type]: number,
//       });

//       // Save both slots
//       await firstSlot.save();
//       await secondSlot.save();

//       return res.status(200).json({
//         status:"success",
//         code:200,
//         message: "Slot booked successfully across two days",
//         slots: [firstSlot, secondSlot],
//       });
//     }

//     // Single slot booking if within the same day
//     const newSlot = new SlotModel({
//       email,
//       startDate,
//       startTime,
//       endTime: endDateTime.format("hh:mm A"),
//       supplierName,
//       supplierDescription,
//       status: "Shipment In Transit",
//       doc_type,
//       slotId: new mongoose.Types.ObjectId().toString(),
//       [supplier_type]: number,
//     });

//     const savedSlot = await newSlot.save();

//     return res.status(200).json({
//       status:"success",
//       code:200,
//       message: "Slot booked successfully",
//       slot: savedSlot,
//     });
//   } catch (error) {
//     console.error("Error booking slot:", error.message);
//     return res.status(500).json({ message: "Error booking slot", error: error.message });
//   }
// };

const buildDayUtcRange = (dateStr) => ({
  $gte: new Date(`${dateStr}T00:00:00.000Z`),
  $lte: new Date(`${dateStr}T23:59:59.999Z`),
});

const parseSlotDateKey = (rawDate) => {
  if (!rawDate) return "";
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return rawDate.toISOString().split("T")[0];
  }
  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().split("T")[0];
};

const findOverlappingActiveBooking = (slots, startMin, endMin, excludeSlotId = null) =>
  slots.find((slot) => {
    if (excludeSlotId && slot.slotId === excludeSlotId) return false;
    if (slot.status === "Cancelled" || slot.isActiveBooking === false) return false;
    const slotStartMin = parseTimeToMinutes(slot.startTime);
    const slotEndMin = parseTimeToMinutes(slot.endTime);
    if (slotStartMin === null || slotEndMin === null) return false;

    const slotCrossesMidnight = slotEndMin < slotStartMin;
    const requestedCrossesMidnight = endMin < startMin;

    if (slotCrossesMidnight && requestedCrossesMidnight) {
      return !(endMin < slotStartMin && startMin > slotEndMin);
    }
    if (slotCrossesMidnight) {
      return startMin < slotEndMin || endMin > slotStartMin;
    }
    if (requestedCrossesMidnight) {
      return slotStartMin < endMin || slotEndMin > startMin;
    }
    return intervalsOverlap(startMin, endMin, slotStartMin, slotEndMin);
  });

const validateBookingRequestRules = async ({
  supplierEmail,
  supplier_type,
  number,
  startDate,
  startTime,
  warehouse,
  doc_type,
}) => {
  const cleanDate = startDate ? String(startDate).trim() : "";
  const cleanWarehouse = warehouse ? String(warehouse).trim() : "";
  const cleanDocType = doc_type ? String(doc_type).trim() : "";
  const parsedNumber = Number(number);

  if (!Number.isFinite(parsedNumber) || parsedNumber <= 0) {
    return { ok: false, httpStatus: 400, message: "Bin/Pallet count must be a positive number." };
  }

  const configDoc = await Configuration.findOne({}).lean();
  if (!configDoc) {
    return { ok: false, httpStatus: 404, message: "Admin configuration not found" };
  }

  const supplierRecord = supplierEmail
    ? await SupplierModel.findOne({
        email: supplierEmail.toLowerCase(),
        is_deleted: false,
      }).lean()
    : null;

  const bookingWindow = supplierRecord?.bookingWindow;
  if (bookingWindow && bookingWindow.isEnabled === false) {
    return {
      ok: false,
      httpStatus: 403,
      message: "Booking permission has been disabled for your account.",
    };
  }

  let matchedDoc = null;
  if (Array.isArray(configDoc.warehouses) && configDoc.warehouses.length > 0) {
    if (!cleanWarehouse) {
      return { ok: false, httpStatus: 400, message: "Please select a warehouse." };
    }
    const matchedWarehouse = configDoc.warehouses.find(
      (w) => w.name === cleanWarehouse && w.isEnable
    );
    if (!matchedWarehouse) {
      return { ok: false, httpStatus: 400, message: "Selected warehouse is invalid or disabled" };
    }
    if (!cleanDocType) {
      return { ok: false, httpStatus: 400, message: "Please select a valid document type." };
    }
    matchedDoc = matchedWarehouse.documents?.find((d) => d.name === cleanDocType && d.isEnable);
    if (!matchedDoc) {
      return {
        ok: false,
        httpStatus: 400,
        message: "Selected document type does not belong to the selected warehouse or is disabled",
      };
    }
  } else if (cleanDocType) {
    matchedDoc = configDoc.document?.find((d) => d.name === cleanDocType && d.isEnable) || null;
  }

  const customDuration = Number(bookingWindow?.slotDuration);
  const timeSlot =
    customDuration >= 5 && customDuration <= 60 ? customDuration : configDoc.time_slot;

  let configuration;
  if (supplier_type === "bin") {
    configuration = configDoc.bin;
  } else if (supplier_type === "pallet") {
    configuration = configDoc.pallet;
  } else {
    return { ok: false, httpStatus: 400, message: "Invalid supplier type" };
  }

  let duration = parsedNumber * configuration;
  if (duration % timeSlot !== 0) {
    duration = Math.ceil(duration / timeSlot) * timeSlot;
  }

  const advanceCheck = validateMinimumAdvanceBooking(cleanDate, startTime, Date.now());
  if (!advanceCheck.valid) {
    return { ok: false, httpStatus: 400, message: advanceCheck.reason };
  }

  const startDateTime = advanceCheck.startDateTime;
  const endDateTime = startDateTime.clone().add(duration, "minutes");
  const requestedStartMinutes = startDateTime.hours() * 60 + startDateTime.minutes();
  const requestedEndMinutes = endDateTime.hours() * 60 + endDateTime.minutes();
  const crossesMidnight = endDateTime.format("YYYY-MM-DD") !== cleanDate;
  const endTimeFormatted24Zero = endDateTime.format("hh:mm A") === "12:00 AM";
  const sameDayEffectiveEnd =
    crossesMidnight || endTimeFormatted24Zero ? 1440 : requestedEndMinutes;

  // Enforce dock operating hours when configured cleanly (skip if crossing 24h midnight boundary intentionally)
  if (matchedDoc && !crossesMidnight) {
    const dockStartMin = parseDockHourBound(matchedDoc.startTime, false);
    const dockEndMin = parseDockHourBound(matchedDoc.endTime, true);
    if (
      dockStartMin !== null &&
      dockEndMin !== null &&
      !(dockStartMin === 0 && dockEndMin === 1440) &&
      (requestedStartMinutes < dockStartMin || sameDayEffectiveEnd > dockEndMin)
    ) {
      return {
        ok: false,
        httpStatus: 400,
        message: `Selected time is outside dock operating hours (${formatMinutesTo12Hour(dockStartMin)} - ${formatMinutesTo12Hour(dockEndMin)}).`,
      };
    }
  }

  // Enforce supplier-specific permitted booking days & window hours
  if (bookingWindow) {
    const bookingDayName = moment(cleanDate, "YYYY-MM-DD").format("dddd");
    if (
      Array.isArray(bookingWindow.allowedDays) &&
      !bookingWindow.allowedDays.includes(bookingDayName)
    ) {
      return {
        ok: false,
        httpStatus: 400,
        message: `Bookings are not permitted on ${bookingDayName} for your account.`,
      };
    }

    if (bookingWindow.startTime && bookingWindow.endTime) {
      const winStart = parseTimeToMinutes(bookingWindow.startTime);
      const winEnd = parseTimeToMinutes(bookingWindow.endTime);
      if (
        winStart !== null &&
        winEnd !== null &&
        (crossesMidnight || requestedStartMinutes < winStart || sameDayEffectiveEnd > winEnd)
      ) {
        return {
          ok: false,
          httpStatus: 400,
          message: `Selected time is outside your permitted booking window (${bookingWindow.startTime} - ${bookingWindow.endTime}).`,
        };
      }
    }
  }

  // Enforce fixed break times (Lunch Break, Tea Break)
  const fixedBreaks = getActiveFixedBreaks(configDoc);
  const conflictingBreak = fixedBreaks.find((brk) => {
    const brkStart = parseTimeToMinutes(brk.startTime);
    const brkEnd = parseTimeToMinutes(brk.endTime);
    if (brkStart === null || brkEnd === null) return false;
    if (intervalsOverlap(requestedStartMinutes, sameDayEffectiveEnd, brkStart, brkEnd)) {
      return true;
    }
    if (crossesMidnight && !endTimeFormatted24Zero && requestedEndMinutes > 0) {
      return intervalsOverlap(0, requestedEndMinutes, brkStart, brkEnd);
    }
    return false;
  });

  if (conflictingBreak) {
    return {
      ok: false,
      httpStatus: 400,
      message: `Selected time slot is unavailable (${conflictingBreak.reason}: ${conflictingBreak.startTime} - ${conflictingBreak.endTime}).`,
    };
  }

  // Enforce Admin manual blocked slots (active only; global or supplier-specific)
  const nextDayStr = moment(cleanDate).add(1, "day").format("YYYY-MM-DD");
  const blockDatesToCheck =
    crossesMidnight && !endTimeFormatted24Zero ? [cleanDate, nextDayStr] : [cleanDate];
  const blockScopeOr = supplierEmail
    ? [{ scope: "global" }, { scope: "supplier", supplierEmail: supplierEmail.toLowerCase() }]
    : [{ scope: "global" }];
  const manualBlocks = await BlockedSlot.find({
    blockDate: { $in: blockDatesToCheck },
    status: { $ne: "Inactive" },
    $or: blockScopeOr,
  }).lean();

  const activeAlloc = supplierRecord
    ? await SupplierAllocation.findOne({
        supplier_id: supplierRecord._id,
        allocation_status: "Active",
      })
        .populate("admin_id", "status")
        .lean()
    : null;
  const activeAssignedAdminId =
    activeAlloc?.admin_id?.status === "Active" ? String(activeAlloc.admin_id._id) : null;

  const conflictingManualBlock = manualBlocks.find((blk) => {
    if (blk.plantAdminId) {
      if (!activeAssignedAdminId || String(blk.plantAdminId) !== activeAssignedAdminId) {
        return false;
      }
    }
    const whMatch = !blk.warehouse || (cleanWarehouse && blk.warehouse === cleanWarehouse);
    const docMatch = !blk.doc_type || (cleanDocType && blk.doc_type === cleanDocType);
    if (!whMatch || !docMatch) return false;

    const blkStart = parseTimeToMinutes(blk.startTime);
    const blkRawEnd = parseTimeToMinutes(blk.endTime);
    if (blkStart === null || blkRawEnd === null) return false;
    const blkEnd = blkRawEnd === 0 && blkStart >= 0 ? 1440 : blkRawEnd;

    if (blk.blockDate === cleanDate) {
      return intervalsOverlap(requestedStartMinutes, sameDayEffectiveEnd, blkStart, blkEnd);
    }
    if (
      crossesMidnight &&
      !endTimeFormatted24Zero &&
      blk.blockDate === nextDayStr &&
      requestedEndMinutes > 0
    ) {
      return intervalsOverlap(0, requestedEndMinutes, blkStart, blkEnd);
    }
    return false;
  });

  if (conflictingManualBlock) {
    return {
      ok: false,
      httpStatus: 400,
      message: `Selected time slot is blocked (${conflictingManualBlock.reason}: ${conflictingManualBlock.startTime} - ${conflictingManualBlock.endTime}).`,
    };
  }

  return {
    ok: true,
    cleanDate,
    cleanWarehouse,
    cleanDocType,
    parsedNumber,
    duration,
    startDateTime,
    endDateTime,
    requestedStartMinutes,
    requestedEndMinutes,
    sameDayEffectiveEnd,
    crossesMidnight,
    endTimeFormatted24Zero,
    nextDayStr,
    canonicalStartTime: formatMinutesTo12Hour(requestedStartMinutes),
    canonicalEndTime: endTimeFormatted24Zero
      ? "11:59 PM"
      : formatMinutesTo12Hour(requestedEndMinutes),
  };
};

const handleSlotConflictError = (res, err) => {
  if (err?.statusCode === 409 || err?.code === 11000) {
    return res.status(409).json({
      success: false,
      status: "error",
      code: 409,
      errorCode: err.errorCode || "SLOT_ALREADY_BOOKED",
      message:
        err.statusCode === 409
          ? err.message
          : "This time slot is already booked by another supplier. Please choose a different time.",
    });
  }
  return null;
};

export const bookSlot = async (req, res) => {
  const {
    supplier_type,
    number,
    startDate,
    startTime,
    supplierName,
    supplierDescription,
    warehouse,
    doc_type,
    vehicleNumber,
    vehicleType,
    vehicleMode,
  } = req.body;
  const email = req.user.userId;

  if (
    !email ||
    !startDate ||
    !startTime ||
    !supplierName ||
    !supplierDescription ||
    number === undefined
  ) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    const validation = await validateBookingRequestRules({
      supplierEmail: email,
      supplier_type,
      number,
      startDate,
      startTime,
      warehouse,
      doc_type,
    });

    if (!validation.ok) {
      return res.status(validation.httpStatus).json({
        success: false,
        status: "error",
        code: validation.httpStatus,
        message: validation.message,
      });
    }

    const {
      cleanDate,
      cleanWarehouse,
      cleanDocType,
      parsedNumber,
      duration,
      startDateTime,
      endDateTime,
      requestedStartMinutes,
      requestedEndMinutes,
      sameDayEffectiveEnd,
      crossesMidnight,
      endTimeFormatted24Zero,
      nextDayStr,
      canonicalStartTime,
      canonicalEndTime,
    } = validation;

    const lockKeys = [buildSlotLockKey(cleanWarehouse, cleanDocType, cleanDate)];
    if (crossesMidnight && !endTimeFormatted24Zero) {
      lockKeys.push(buildSlotLockKey(cleanWarehouse, cleanDocType, nextDayStr));
    }

    const bookingResult = await withSlotBookingTransaction(lockKeys, async (session) => {
      const overlapQuery = {
        startDate: buildDayUtcRange(cleanDate),
        doc_type: cleanDocType,
        status: { $ne: "Cancelled" },
      };
      if (cleanWarehouse) overlapQuery.warehouse = cleanWarehouse;

      const existingSlots = await SlotModel.find(overlapQuery).session(session);
      const day1Conflict = findOverlappingActiveBooking(
        existingSlots,
        requestedStartMinutes,
        sameDayEffectiveEnd
      );

      if (day1Conflict) {
        const conflictErr = new Error(
          `Time slot conflicts with existing booking from ${day1Conflict.startTime} to ${day1Conflict.endTime}. Please choose a different time.`
        );
        conflictErr.statusCode = 409;
        conflictErr.errorCode = "SLOT_ALREADY_BOOKED";
        throw conflictErr;
      }

      if (crossesMidnight && !endTimeFormatted24Zero) {
        const nextDayQuery = {
          startDate: buildDayUtcRange(nextDayStr),
          doc_type: cleanDocType,
          status: { $ne: "Cancelled" },
        };
        if (cleanWarehouse) nextDayQuery.warehouse = cleanWarehouse;

        const nextDaySlots = await SlotModel.find(nextDayQuery).session(session);
        const day2Conflict = findOverlappingActiveBooking(
          nextDaySlots,
          0,
          requestedEndMinutes
        );
        if (day2Conflict) {
          const conflictErr = new Error(
            `Time slot conflicts with existing booking on next day from ${day2Conflict.startTime} to ${day2Conflict.endTime}. Please choose a different time.`
          );
          conflictErr.statusCode = 409;
          conflictErr.errorCode = "SLOT_ALREADY_BOOKED";
          throw conflictErr;
        }

        const firstSlotEnd = moment(`${cleanDate} 11:59 PM`, "YYYY-MM-DD hh:mm A");
        const firstSlotDuration = firstSlotEnd.diff(startDateTime, "minutes") + 1;
        const firstSlotCount = Math.round((firstSlotDuration / duration) * parsedNumber);
        const secondSlotCount = parsedNumber - firstSlotCount;

        const firstSlot = new SlotModel({
          email: email.toLowerCase(),
          startDate: new Date(`${cleanDate}T00:00:00.000Z`),
          startTime: canonicalStartTime,
          endTime: "11:59 PM",
          supplierName,
          supplierDescription,
          status: "Shipment In Transit",
          isActiveBooking: true,
          warehouse: cleanWarehouse || null,
          doc_type: cleanDocType,
          slotId: new mongoose.Types.ObjectId().toString(),
          [supplier_type]: firstSlotCount,
          vehicleNumber,
          vehicleMode,
          vehicleType,
        });

        const secondSlot = new SlotModel({
          email: email.toLowerCase(),
          startDate: new Date(`${nextDayStr}T00:00:00.000Z`),
          startTime: "12:00 AM",
          endTime: canonicalEndTime,
          supplierName,
          supplierDescription,
          status: "Shipment In Transit",
          isActiveBooking: true,
          warehouse: cleanWarehouse || null,
          doc_type: cleanDocType,
          slotId: new mongoose.Types.ObjectId().toString(),
          [supplier_type]: secondSlotCount,
          vehicleNumber,
          vehicleMode,
          vehicleType,
        });

        await firstSlot.save({ session });
        try {
          await secondSlot.save({ session });
        } catch (err) {
          if (!session) {
            await SlotModel.deleteOne({ _id: firstSlot._id }).catch(() => {});
          }
          throw err;
        }

        return {
          status: "success",
          code: 200,
          message: "Slot booked successfully across two days",
          slots: [firstSlot, secondSlot],
        };
      }

      const newSlot = new SlotModel({
        email: email.toLowerCase(),
        startDate: new Date(`${cleanDate}T00:00:00.000Z`),
        startTime: canonicalStartTime,
        endTime: canonicalEndTime,
        supplierName,
        supplierDescription,
        status: "Shipment In Transit",
        isActiveBooking: true,
        warehouse: cleanWarehouse || null,
        doc_type: cleanDocType,
        slotId: new mongoose.Types.ObjectId().toString(),
        [supplier_type]: parsedNumber,
        vehicleNumber,
        vehicleMode,
        vehicleType,
      });

      const savedSlot = await newSlot.save({ session });

      return {
        status: "success",
        code: 200,
        message: "Slot booked successfully",
        slot: savedSlot,
      };
    });

    return res.status(200).json(bookingResult);
  } catch (error) {
    console.error("Error booking slot:", error.message);
    const conflictResponse = handleSlotConflictError(res, error);
    if (conflictResponse) return conflictResponse;
    return res.status(500).json({ message: "Error booking slot", error: error.message });
  }
};

const parseDockHourBound = (rawVal, isEnd = false) => {
  if (rawVal === undefined || rawVal === null) return null;
  const str = String(rawVal).trim();
  if (/^\d{1,2}$/.test(str)) {
    const h = Number(str);
    return (isEnd ? h + 1 : h) * 60;
  }
  const mins = parseTimeToMinutes(str);
  if (mins === null) return null;
  return mins === 0 && isEnd ? 1440 : mins;
};

export const getAvailableSlots = async (req, res) => {
  try {
    const {
      date = moment().tz(APP_TIMEZONE).format("YYYY-MM-DD"),
      warehouse = "",
      doc_type = "",
    } = req.query;

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date).trim())) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Valid date (YYYY-MM-DD) is required.",
      });
    }

    const cleanWarehouse = warehouse ? String(warehouse).trim() : "";
    const cleanDocType = doc_type ? String(doc_type).trim() : "";
    if (!cleanDocType) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please select a DOC type to view available slots.",
      });
    }

    const configDoc = await Configuration.findOne({}).lean();
    if (!configDoc) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Warehouse and slot configuration not found.",
      });
    }

    const configuredWarehouses = Array.isArray(configDoc.warehouses)
      ? configDoc.warehouses
      : [];
    let matchedDoc = null;

    if (configuredWarehouses.length > 0) {
      if (!cleanWarehouse) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Please select a warehouse first.",
        });
      }
      const matchedWh = configuredWarehouses.find(
        (w) => w.name === cleanWarehouse && w.isEnable
      );
      if (!matchedWh) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Selected warehouse is invalid or disabled.",
        });
      }
      matchedDoc = (matchedWh.documents || []).find(
        (d) => d.name === cleanDocType && d.isEnable
      );
      if (!matchedDoc) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Selected DOC type does not belong to this warehouse or is disabled.",
        });
      }
    } else {
      matchedDoc = (configDoc.document || []).find(
        (d) => d.name === cleanDocType && d.isEnable
      );
      if (!matchedDoc) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Selected DOC type is invalid or disabled.",
        });
      }
    }

    const role = req.user?.userType?.toLowerCase();
    const userEmail = req.user?.userId?.toLowerCase();
    let supplierRecord = null;
    let activeAllocation = null;
    let activeAssignedAdminId = null;

    if (role === "supplier") {
      supplierRecord = await SupplierModel.findOne({
        email: userEmail,
        is_deleted: false,
      }).lean();
      if (!supplierRecord) {
        return res.status(404).json({
          status: "error",
          code: 404,
          message: "Supplier account not found.",
        });
      }
      activeAllocation = await SupplierAllocation.findOne({
        supplier_id: supplierRecord._id,
        allocation_status: "Active",
      })
        .populate("admin_id", "admin_id admin_name plant_dock_name status")
        .lean();
      if (activeAllocation?.admin_id?.status === "Active") {
        activeAssignedAdminId = String(activeAllocation.admin_id._id);
      }
    }

    const bw = supplierRecord?.bookingWindow || {
      isEnabled: true,
      startTime: "",
      endTime: "",
      slotDuration: null,
      allowedDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    };

    const customDuration = Number(bw.slotDuration);
    const slotDuration =
      customDuration >= 5 && customDuration <= 60
        ? customDuration
        : Number(configDoc.time_slot) || 30;

    const dockStartMin = parseDockHourBound(matchedDoc.startTime, false) ?? 420;
    const dockEndMin = parseDockHourBound(matchedDoc.endTime, true) ?? 1260;
    const winStartMin = bw.startTime ? parseTimeToMinutes(bw.startTime) : null;
    const winEndMin = bw.endTime ? parseTimeToMinutes(bw.endTime) : null;
    const effectiveStartMin =
      winStartMin !== null ? Math.max(dockStartMin, winStartMin) : dockStartMin;
    const effectiveEndMin =
      winEndMin !== null ? Math.min(dockEndMin, winEndMin) : dockEndMin;

    const fixedBreaks = getActiveFixedBreaks(configDoc);
    const nowMs = Date.now();
    const todayIst = moment(nowMs).tz(APP_TIMEZONE).format("YYYY-MM-DD");

    const buildSlotsForDate = async (targetDateStr) => {
      if (bw.isEnabled === false) {
        return { slots: [], availableSlots: [], blockedReason: "permission_disabled" };
      }
      const dayName = moment(targetDateStr, "YYYY-MM-DD").format("dddd");
      if (Array.isArray(bw.allowedDays) && !bw.allowedDays.includes(dayName)) {
        return { slots: [], availableSlots: [], blockedReason: "day_not_permitted" };
      }

      const dayStart = new Date(`${targetDateStr}T00:00:00.000Z`);
      const dayEnd = new Date(`${targetDateStr}T23:59:59.999Z`);
      const bookingQuery = {
        startDate: { $gte: dayStart, $lte: dayEnd },
        doc_type: cleanDocType,
        status: { $ne: "Cancelled" },
      };
      if (cleanWarehouse) {
        bookingQuery.warehouse = cleanWarehouse;
      }

      const blockQuery = {
        blockDate: targetDateStr,
        status: { $ne: "Inactive" },
      };
      if (role === "supplier") {
        blockQuery.$or = [
          { scope: "global" },
          { scope: "supplier", supplierEmail: userEmail },
        ];
      }

      const [dayBookings, rawBlocks] = await Promise.all([
        SlotModel.find(
          bookingQuery,
          "slotId startTime endTime status supplierName warehouse doc_type"
        ).lean(),
        BlockedSlot.find(blockQuery).lean(),
      ]);

      const applicableBlocks = rawBlocks.filter((blk) => {
        if (role === "supplier" && blk.plantAdminId) {
          if (!activeAssignedAdminId || String(blk.plantAdminId) !== activeAssignedAdminId) {
            return false;
          }
        }
        const whMatch = !blk.warehouse || !cleanWarehouse || blk.warehouse === cleanWarehouse;
        const docMatch = !blk.doc_type || blk.doc_type === cleanDocType;
        return whMatch && docMatch;
      });

      const bookedIntervals = dayBookings
        .map((b) => {
          const s = parseTimeToMinutes(b.startTime);
          const eRaw = parseTimeToMinutes(b.endTime);
          if (s === null || eRaw === null) return null;
          const e = eRaw <= s ? 1440 : eRaw;
          return {
            start: s,
            end: e,
            slotId: b.slotId,
            shipmentStatus: b.status,
            supplierName: b.supplierName,
          };
        })
        .filter(Boolean);

      const slots = [];
      const availableSlots = [];

      for (let m = effectiveStartMin; m < effectiveEndMin; m += slotDuration) {
        const startLabel = formatMinutesTo12Hour(m);
        const endLabel = formatMinutesTo12Hour(m + slotDuration);
        const rangeLabel = `${startLabel} – ${endLabel}`;
        const slotEndMin = m + slotDuration;

        // On today, skip slots whose start time has already passed
        if (targetDateStr === todayIst) {
          const slotMs = moment.tz(
            `${targetDateStr} ${startLabel}`,
            ["YYYY-MM-DD h:mm A", "YYYY-MM-DD hh:mm A"],
            true,
            APP_TIMEZONE
          ).valueOf();
          if (!Number.isFinite(slotMs) || slotMs < nowMs) {
            continue;
          }
        }

        // 1. Check fixed breaks
        const matchedBreak = fixedBreaks.find((brk) => {
          const bs = parseTimeToMinutes(brk.startTime);
          const be = parseTimeToMinutes(brk.endTime);
          return bs !== null && be !== null && intervalsOverlap(m, slotEndMin, bs, be);
        });
        if (matchedBreak) {
          slots.push({
            time: startLabel,
            endTime: endLabel,
            label: rangeLabel,
            status: "blocked",
            available: false,
            reason: matchedBreak.reason || "Break Time",
            description: `Scheduled ${matchedBreak.reason || "Break Time"}`,
          });
          continue;
        }

        // 2. Check active manual blocks
        const matchedManual = applicableBlocks.find((blk) => {
          const bs = parseTimeToMinutes(blk.startTime);
          const rawBe = parseTimeToMinutes(blk.endTime);
          if (bs === null || rawBe === null) return false;
          const be = rawBe === 0 && bs >= 0 ? 1440 : rawBe;
          return intervalsOverlap(m, slotEndMin, bs, be);
        });
        if (matchedManual) {
          slots.push({
            time: startLabel,
            endTime: endLabel,
            label: rangeLabel,
            status: "blocked",
            available: false,
            reason: matchedManual.reason || "Blocked",
            description: matchedManual.description || "",
          });
          continue;
        }

        // 3. Check minimum 120-minute advance booking rule
        const advanceCheck = validateMinimumAdvanceBooking(targetDateStr, startLabel, nowMs);
        if (!advanceCheck.valid) {
          slots.push({
            time: startLabel,
            endTime: endLabel,
            label: rangeLabel,
            status: "advance_restricted",
            available: false,
            reason: "Min 2h advance",
            description: advanceCheck.reason,
          });
          continue;
        }

        // 4. Check existing confirmed bookings
        const matchedBooking = bookedIntervals.find((iv) =>
          intervalsOverlap(m, slotEndMin, iv.start, iv.end)
        );
        if (matchedBooking) {
          const slotEntry = {
            time: startLabel,
            endTime: endLabel,
            label: rangeLabel,
            status: "booked",
            available: false,
            reason: "Booked",
            description: "Slot already booked",
          };
          if (role === "admin" || role === "plant_admin") {
            slotEntry.bookingDetails = {
              slotId: matchedBooking.slotId,
              supplierName: matchedBooking.supplierName,
              shipmentStatus: matchedBooking.shipmentStatus,
            };
          }
          slots.push(slotEntry);
          continue;
        }

        availableSlots.push(startLabel);
        slots.push({
          time: startLabel,
          endTime: endLabel,
          label: rangeLabel,
          status: "available",
          available: true,
          reason: "",
          description: "",
        });
      }

      return { slots, availableSlots, blockedReason: null };
    };

    const currentDayResult = await buildSlotsForDate(date);

    // If selected date has zero available slots (e.g. today after dock closing hours), find next eligible date within 7 days
    let nextAvailableDate = null;
    if (currentDayResult.availableSlots.length === 0 && bw.isEnabled !== false) {
      for (let offset = 1; offset <= 7; offset++) {
        const probeDate = moment(date, "YYYY-MM-DD").add(offset, "days").format("YYYY-MM-DD");
        const probeResult = await buildSlotsForDate(probeDate);
        if (probeResult.availableSlots.length > 0) {
          nextAvailableDate = probeDate;
          break;
        }
      }
    }

    return res.status(200).json({
      status: "success",
      code: 200,
      date,
      warehouse: cleanWarehouse || null,
      doc_type: cleanDocType,
      slotDuration,
      dockHours: {
        startTime: matchedDoc.startTime,
        endTime: matchedDoc.endTime,
        effectiveStart: formatMinutesTo12Hour(effectiveStartMin),
        effectiveEnd: formatMinutesTo12Hour(effectiveEndMin),
      },
      allocation: activeAllocation?.admin_id
        ? {
            allocation_id: activeAllocation.allocation_id,
            admin_id: activeAllocation.admin_id.admin_id,
            admin_name: activeAllocation.admin_id.admin_name,
            plant_dock_name: activeAllocation.admin_id.plant_dock_name,
            status: activeAllocation.admin_id.status,
          }
        : null,
      bookingWindow: bw,
      slots: currentDayResult.slots,
      availableSlots: currentDayResult.availableSlots,
      nextAvailableDate,
    });
  } catch (error) {
    console.error("Error fetching available slots:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch available slots",
      error: error.message,
    });
  }
};

export const sortAdminBookSlot = async (req, res) => {
  const {
    sortBy = "startTime",
    sortOrder = "asc",
    page = 1,
    limit = 10,
    date,
    doc_type,
    warehouse,
  } = req.body;

  try {
    // Convert time to 24-hour format
    const convertTo24HourFormat = (time) => {
      if (!time) return "";
      const [hours, minutes] = time.split(/[:\s]/);
      let hour = parseInt(hours, 10);
      const modifier = time.includes("PM") ? "PM" : "AM";

      if (modifier === "PM" && hour !== 12) hour += 12;
      if (modifier === "AM" && hour === 12) hour = 0;

      return `${hour.toString().padStart(2, "0")}:${minutes}`;
    };

    const query = { startDate: date, doc_type };
    if (warehouse) query.warehouse = warehouse;

    // Fetch all booked slots (without pagination)
    let bookedSlots = await SlotModel.find(query);

    // Custom sorting logic
    bookedSlots = bookedSlots.sort((a, b) => {
      if (sortBy === "startTime" || sortBy === "endTime") {
        const timeA = convertTo24HourFormat(a[sortBy]);
        const timeB = convertTo24HourFormat(b[sortBy]);
        return sortOrder === "asc"
          ? timeA.localeCompare(timeB)
          : timeB.localeCompare(timeA);
      } else {
        const valueA =
          a[sortBy] instanceof Date ? new Date(a[sortBy]) : a[sortBy];
        const valueB =
          b[sortBy] instanceof Date ? new Date(b[sortBy]) : b[sortBy];

        return sortOrder === "asc"
          ? valueA > valueB
            ? 1
            : -1
          : valueA < valueB
          ? 1
          : -1;
      }
    });

    // Apply pagination AFTER sorting
    const totalBookedSlots = bookedSlots.length;
    const totalPages = Math.ceil(totalBookedSlots / limit);
    const paginatedSlots = bookedSlots.slice((page - 1) * limit, page * limit);
    const enrichedSlots = await attachDCReportsToSlots(
      paginatedSlots,
      req.user?.userType
    );

    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: enrichedSlots.length,
      totalPages,
      currentPage: parseInt(page),
      bookedSlots: enrichedSlots,
    });
  } catch (error) {
    console.error("Error in sortAdminBookSlot:", error);
    return res
      .status(500)
      .json({
        message: "Error fetching sorted booked slots",
        error: error.message,
      });
  }
};

const ALLOWED_SHIPMENT_STATUSES = [
  "Shipment In Transit",
  "Gate Entry In Progress",
  "GRN Completed",
  "No Show",
  "Cancelled",
];

export const updateSlot = async (req, res) => {
  const { slotId } = req.query; // Slot ID from URL params
  const {
    startDate,
    startTime,
    status,
    endTime,
    actualStartTime,
    actualEndTime,
    bin,
    pallet,
    count,
    supplierType,
    vehicleNumber,
  } = req.body;

  if (!slotId) {
    return res.status(400).json({ message: "slotId is required" });
  }

  // Only Main Admin or Active Plant Admin may modify booked appointment details
  const userRole = req.user?.userType?.toLowerCase();
  if (userRole !== "admin" && userRole !== "plant_admin") {
    return res.status(403).json({
      status: "error",
      code: 403,
      message: "Forbidden: Only authorized admins can modify appointment details.",
    });
  }

  // Function to calculate the difference in minutes
  const calculateDifferenceInMinutes = (start, end) => {
    if (!start || !end) {
      return null;
    }
    const startMoment = moment(start, "hh:mm A");
    const endMoment = moment(end, "hh:mm A");
    return endMoment.diff(startMoment, "minutes");
  };

  try {
    const existingSlot = await SlotModel.findOne({ slotId });
    if (!existingSlot) {
      return res.status(404).json({ message: "Slot not found" });
    }
    const previousStatus = existingSlot.status;

    // Plant Admins may only edit appointments for suppliers allocated to their plant
    if (userRole === "plant_admin") {
      const plantAdmin = await resolveActivePlantAdmin(req.user);
      if (!plantAdmin) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: Plant Admin account is inactive or unavailable.",
        });
      }
      const supplierRecord = await SupplierModel.findOne(
        { email: (existingSlot.email || "").toLowerCase(), is_deleted: false },
        "_id"
      ).lean();
      const activeAlloc = supplierRecord
        ? await SupplierAllocation.findOne({
            supplier_id: supplierRecord._id,
            admin_id: plantAdmin._id,
            allocation_status: "Active",
          }).lean()
        : null;

      if (!activeAlloc) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: You can only edit appointments allocated to your plant.",
        });
      }
    }

    const updateFields = {};

    // Validate & apply status if provided
    if (status !== undefined) {
      const cleanStatus = typeof status === "string" ? status.trim() : "";
      if (!ALLOWED_SHIPMENT_STATUSES.includes(cleanStatus)) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: `Invalid shipment status. Allowed values: ${ALLOWED_SHIPMENT_STATUSES.join(", ")}.`,
        });
      }
      updateFields.status = cleanStatus;
      updateFields.isActiveBooking = cleanStatus !== "Cancelled";
      if (cleanStatus === "Cancelled") {
        updateFields.cancelledAt = new Date();
        updateFields.cancelledBy = req.user?.userId || null;
      } else {
        updateFields.cancelledAt = null;
        updateFields.cancelledBy = null;
      }
    }

    // Validate & apply bin/pallet count if provided
    const hasExplicitCount =
      count !== undefined || bin !== undefined || pallet !== undefined;
    if (hasExplicitCount) {
      let targetType = null;
      let rawCount;
      if (bin !== undefined) {
        targetType = "bin";
        rawCount = bin;
      } else if (pallet !== undefined) {
        targetType = "pallet";
        rawCount = pallet;
      } else {
        targetType =
          supplierType === "bin" || existingSlot.bin > 0 ? "bin" : "pallet";
        rawCount = count;
      }

      const parsedCount = Number(rawCount);
      if (!Number.isInteger(parsedCount) || parsedCount <= 0) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Pallet/Bin count must be a valid positive number.",
        });
      }
      updateFields[targetType] = parsedCount;
    }

    // Validate & apply vehicle registration number if provided
    if (vehicleNumber !== undefined) {
      const cleanVehicle = String(vehicleNumber || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
      if (!/^[A-Z0-9-]{4,15}$/.test(cleanVehicle)) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message:
            "Please enter a valid vehicle registration number (4-15 alphanumeric characters).",
        });
      }
      updateFields.vehicleNumber = cleanVehicle;
    }

    const oldDateKey = parseSlotDateKey(existingSlot.startDate);
    const isDateChanging = startDate !== undefined && parseSlotDateKey(startDate) !== oldDateKey;
    const isTimeChanging =
      startTime !== undefined &&
      parseTimeToMinutes(startTime) !== parseTimeToMinutes(existingSlot.startTime);
    if (isDateChanging || isTimeChanging) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Use the reschedule endpoint to change appointment date or time slot.",
      });
    }

    if (actualStartTime !== undefined) updateFields.actualStartTime = actualStartTime;
    if (actualEndTime !== undefined) updateFields.actualEndTime = actualEndTime;

    const effectiveStartTime = existingSlot.startTime;
    const effectiveEndTime = existingSlot.endTime;

    if (actualStartTime !== undefined) {
      updateFields.startToActualStartDiff = calculateDifferenceInMinutes(
        effectiveStartTime,
        actualStartTime
      );
    }
    if (actualEndTime !== undefined) {
      updateFields.endToActualEndDiff = calculateDifferenceInMinutes(
        effectiveEndTime,
        actualEndTime
      );
    }

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "No valid fields provided for update.",
      });
    }

    const isReactivating = previousStatus === "Cancelled" && updateFields.isActiveBooking === true;
    const updatedSlot = await withSlotBookingTransaction(
      isReactivating ? [buildSlotLockKey(existingSlot.warehouse, existingSlot.doc_type, oldDateKey)] : [],
      async (session) => {
        if (isReactivating) {
          const sMin = parseTimeToMinutes(existingSlot.startTime);
          const eRaw = parseTimeToMinutes(existingSlot.endTime);
          const eMin = eRaw !== null && sMin !== null && eRaw <= sMin ? 1440 : eRaw;
          if (sMin !== null && eMin !== null) {
            const activeSlots = await SlotModel.find({
              startDate: buildDayUtcRange(oldDateKey),
              warehouse: existingSlot.warehouse,
              doc_type: existingSlot.doc_type,
              status: { $ne: "Cancelled" },
            }).session(session);
            const conflict = findOverlappingActiveBooking(activeSlots, sMin, eMin, slotId);
            if (conflict) {
              const conflictErr = new Error(
                `Cannot reactivate appointment: slot conflicts with ${conflict.startTime} - ${conflict.endTime}.`
              );
              conflictErr.statusCode = 409;
              conflictErr.errorCode = "SLOT_ALREADY_BOOKED";
              throw conflictErr;
            }
          }
        }
        return SlotModel.findOneAndUpdate(
          { slotId },
          { $set: updateFields },
          { new: true, session }
        );
      }
    );

    let dcReport = null;
    if (updatedSlot.status === "GRN Completed") {
      const existingReport = await DCReport.findOne({ slotId }).lean();
      if (previousStatus !== "GRN Completed" || !existingReport) {
        try {
          const { report } = await generateAndDistributeDCReport(
            updatedSlot,
            req.user?.userId || ""
          );
          dcReport = sanitizeDCReportForRole(report, userRole);
        } catch (dcErr) {
          console.error("[DCReport] Generation/email failed on GRN Completed:", dcErr.message);
        }
      } else {
        dcReport = sanitizeDCReportForRole(existingReport, userRole);
      }
    }

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Appointment updated successfully",
      updatedSlot,
      dcReport,
    });
  } catch (error) {
    const conflictResponse = handleSlotConflictError(res, error);
    if (conflictResponse) return conflictResponse;
    console.error("Error updating slot:", error.message);
    return res.status(500).json({
      message: "Error updating slot",
      error: error.message,
    });
  }
};

const verifyAppointmentActionAccess = async (req, existingSlot) => {
  const userRole = req.user?.userType?.toLowerCase();
  const userEmail = (req.user?.userId || "").toLowerCase();

  if (userRole === "admin") return { ok: true };

  if (userRole === "supplier") {
    if ((existingSlot.email || "").toLowerCase() !== userEmail) {
      return {
        ok: false,
        httpStatus: 403,
        message: "Forbidden: You can only manage your own booked appointments.",
      };
    }
    return { ok: true };
  }

  if (userRole === "plant_admin") {
    const plantAdmin = await resolveActivePlantAdmin(req.user);
    if (!plantAdmin) {
      return {
        ok: false,
        httpStatus: 403,
        message: "Forbidden: Plant Admin account is inactive or unavailable.",
      };
    }
    const supplierRecord = await SupplierModel.findOne(
      { email: (existingSlot.email || "").toLowerCase(), is_deleted: false },
      "_id"
    ).lean();
    const activeAlloc = supplierRecord
      ? await SupplierAllocation.findOne({
          supplier_id: supplierRecord._id,
          admin_id: plantAdmin._id,
          allocation_status: "Active",
        }).lean()
      : null;

    if (!activeAlloc) {
      return {
        ok: false,
        httpStatus: 403,
        message: "Forbidden: You can only manage appointments allocated to your plant.",
      };
    }
    return { ok: true };
  }

  return {
    ok: false,
    httpStatus: 403,
    message: "Forbidden: Unauthorized role.",
  };
};

export const cancelAppointment = async (req, res) => {
  const slotId = req.params.slotId || req.query.slotId;
  if (!slotId) {
    return res.status(400).json({ status: "error", code: 400, message: "slotId is required" });
  }

  try {
    const existingSlot = await SlotModel.findOne({ slotId });
    if (!existingSlot) {
      return res.status(404).json({ status: "error", code: 404, message: "Appointment not found" });
    }

    const access = await verifyAppointmentActionAccess(req, existingSlot);
    if (!access.ok) {
      return res.status(access.httpStatus).json({
        status: "error",
        code: access.httpStatus,
        message: access.message,
      });
    }

    if (existingSlot.status === "Cancelled") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Appointment is already cancelled.",
      });
    }

    if (existingSlot.status === "GRN Completed") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Completed GRN appointments cannot be cancelled.",
      });
    }

    const dateKey = parseSlotDateKey(existingSlot.startDate);
    const lockKey = buildSlotLockKey(existingSlot.warehouse, existingSlot.doc_type, dateKey);

    const cancelledSlot = await withSlotBookingTransaction([lockKey], async (session) =>
      SlotModel.findOneAndUpdate(
        { slotId, status: { $ne: "Cancelled" } },
        {
          $set: {
            status: "Cancelled",
            isActiveBooking: false,
            cancelledAt: new Date(),
            cancelledBy: req.user?.userId || null,
          },
        },
        { new: true, session }
      )
    );

    if (!cancelledSlot) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Appointment could not be cancelled.",
      });
    }

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Appointment cancelled and time slot released.",
      slot: cancelledSlot,
    });
  } catch (error) {
    console.error("Error cancelling appointment:", error.message);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Error cancelling appointment",
      error: error.message,
    });
  }
};

export const rescheduleAppointment = async (req, res) => {
  const slotId = req.params.slotId || req.query.slotId;
  const { startDate, startTime, warehouse, doc_type } = req.body;

  if (!slotId) {
    return res.status(400).json({ status: "error", code: 400, message: "slotId is required" });
  }
  if (!startDate || !startTime) {
    return res.status(400).json({
      status: "error",
      code: 400,
      message: "New startDate and startTime are required to reschedule.",
    });
  }

  try {
    const existingSlot = await SlotModel.findOne({ slotId });
    if (!existingSlot) {
      return res.status(404).json({ status: "error", code: 404, message: "Appointment not found" });
    }

    const access = await verifyAppointmentActionAccess(req, existingSlot);
    if (!access.ok) {
      return res.status(access.httpStatus).json({
        status: "error",
        code: access.httpStatus,
        message: access.message,
      });
    }

    if (existingSlot.status === "Cancelled") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Cancelled appointments cannot be rescheduled.",
      });
    }
    if (existingSlot.status === "GRN Completed") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Completed GRN appointments cannot be rescheduled.",
      });
    }

    const targetWarehouse = warehouse !== undefined ? warehouse : existingSlot.warehouse;
    const targetDocType = doc_type !== undefined ? doc_type : existingSlot.doc_type;
    const supplierType = existingSlot.bin > 0 ? "bin" : "pallet";
    const countVal = supplierType === "bin" ? existingSlot.bin : existingSlot.pallet;

    const validation = await validateBookingRequestRules({
      supplierEmail: existingSlot.email,
      supplier_type: supplierType,
      number: countVal,
      startDate,
      startTime,
      warehouse: targetWarehouse,
      doc_type: targetDocType,
    });

    if (!validation.ok) {
      return res.status(validation.httpStatus).json({
        success: false,
        status: "error",
        code: validation.httpStatus,
        message: validation.message,
      });
    }

    const {
      cleanDate,
      cleanWarehouse,
      cleanDocType,
      parsedNumber,
      requestedStartMinutes,
      requestedEndMinutes,
      sameDayEffectiveEnd,
      crossesMidnight,
      endTimeFormatted24Zero,
      canonicalStartTime,
      canonicalEndTime,
    } = validation;

    if (crossesMidnight && !endTimeFormatted24Zero) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Rescheduled slot must fit within the selected day operating hours.",
      });
    }

    const oldDateKey = parseSlotDateKey(existingSlot.startDate);
    if (
      oldDateKey === cleanDate &&
      (existingSlot.warehouse || "") === (cleanWarehouse || "") &&
      (existingSlot.doc_type || "") === (cleanDocType || "") &&
      parseTimeToMinutes(existingSlot.startTime) === requestedStartMinutes &&
      parseTimeToMinutes(existingSlot.endTime) ===
        (endTimeFormatted24Zero ? 1439 : requestedEndMinutes)
    ) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Appointment is already scheduled for this date and time slot.",
      });
    }

    const lockKeys = [
      buildSlotLockKey(existingSlot.warehouse, existingSlot.doc_type, oldDateKey),
      buildSlotLockKey(cleanWarehouse, cleanDocType, cleanDate),
    ];

    const result = await withSlotBookingTransaction(lockKeys, async (session) => {
      const targetQuery = {
        startDate: buildDayUtcRange(cleanDate),
        doc_type: cleanDocType,
        status: { $ne: "Cancelled" },
      };
      if (cleanWarehouse) targetQuery.warehouse = cleanWarehouse;

      const targetDaySlots = await SlotModel.find(targetQuery).session(session);
      const conflict = findOverlappingActiveBooking(
        targetDaySlots,
        requestedStartMinutes,
        sameDayEffectiveEnd,
        existingSlot.slotId
      );
      if (conflict) {
        const conflictErr = new Error(
          `Target time slot conflicts with existing booking from ${conflict.startTime} to ${conflict.endTime}. Original appointment remains unchanged.`
        );
        conflictErr.statusCode = 409;
        conflictErr.errorCode = "SLOT_ALREADY_BOOKED";
        throw conflictErr;
      }

      const newSlotId = new mongoose.Types.ObjectId().toString();
      const newSlot = new SlotModel({
        email: (existingSlot.email || "").toLowerCase(),
        startDate: new Date(`${cleanDate}T00:00:00.000Z`),
        startTime: canonicalStartTime,
        endTime: canonicalEndTime,
        supplierName: existingSlot.supplierName,
        supplierDescription: existingSlot.supplierDescription,
        status: "Shipment In Transit",
        isActiveBooking: true,
        warehouse: cleanWarehouse || null,
        doc_type: cleanDocType,
        slotId: newSlotId,
        [supplierType]: parsedNumber,
        vehicleNumber: existingSlot.vehicleNumber,
        vehicleMode: existingSlot.vehicleMode,
        vehicleType: existingSlot.vehicleType,
        rescheduledFromSlotId: existingSlot.slotId,
      });

      // Confirm and persist the new booking FIRST before releasing the old slot
      const confirmedNewSlot = await newSlot.save({ session });

      try {
        const releasedOldSlot = await SlotModel.findOneAndUpdate(
          { slotId: existingSlot.slotId },
          {
            $set: {
              status: "Cancelled",
              isActiveBooking: false,
              cancelledAt: new Date(),
              cancelledBy: req.user?.userId || null,
              rescheduledToSlotId: confirmedNewSlot.slotId,
            },
          },
          { new: true, session }
        );
        return { confirmedNewSlot, releasedOldSlot };
      } catch (releaseErr) {
        if (!session) {
          await SlotModel.deleteOne({ _id: confirmedNewSlot._id }).catch(() => {});
        }
        throw releaseErr;
      }
    });

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Appointment rescheduled successfully. Previous slot has been released.",
      slot: result.confirmedNewSlot,
      previousSlot: result.releasedOldSlot,
    });
  } catch (error) {
    console.error("Error rescheduling appointment:", error.message);
    const conflictResponse = handleSlotConflictError(res, error);
    if (conflictResponse) return conflictResponse;
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Error rescheduling appointment",
      error: error.message,
    });
  }
};

export const removeSlot = async (req, res) => {
  const slotId = req.params.slotId || req.query.slotId;

  if (!slotId) {
    return res.status(400).json({ message: "slotId is required" });
  }

  try {
    const existingSlot = await SlotModel.findOne({ slotId });
    if (!existingSlot) {
      return res.status(404).json({ message: "Slot not found" });
    }

    const access = await verifyAppointmentActionAccess(req, existingSlot);
    if (!access.ok) {
      return res.status(access.httpStatus).json({ message: access.message });
    }

    await SlotModel.findOneAndDelete({ slotId });
    return res.status(200).json({ message: "Slot removed successfully" });
  } catch (error) {
    console.error("Error removing slot:", error.message);
    return res
      .status(500)
      .json({ message: "Error removing slot", error: error.message });
  }
};

export const deleteBookedAppointment = async (req, res) => {
  const { slotId } = req.query;

  if (!slotId) {
    return res.status(400).json({
      status: "error",
      code: 400,
      message: "SlotId is required to delete an appointment.",
      data: "None",
    });
  }

  try {
    const existingSlot = await SlotModel.findOne({ slotId });
    if (!existingSlot) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Slot appointment not found.",
        data: "None",
      });
    }

    const access = await verifyAppointmentActionAccess(req, existingSlot);
    if (!access.ok) {
      return res.status(access.httpStatus).json({
        status: "error",
        code: access.httpStatus,
        message: access.message,
        data: "None",
      });
    }

    await SlotModel.findOneAndDelete({ slotId });

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Slot appointment deleted successfully.",
      data: "None",
    });
  } catch (err) {
    console.error("Error deleting slot appointment:", err.message);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "An error occurred while deleting the slot appointment.",
      data: "None",
    });
  }
};

export const getSupplierBookedSlots = async (req, res) => {
  const email = req.user.userId; // Assuming userId is used to get the email
  const { page = 1, limit = 10, date, doc_type, warehouse } = req.query; // Default page is 1 and limit is 10

  try {
    // Calculate the number of documents to skip based on the current page
    const skip = (page - 1) * limit;

    let query = {
      startDate: date,
      email,
      doc_type, // Add doc_type to the query only if it's provided
    };
    if (warehouse) query.warehouse = warehouse;

    // Fetch booked slots from the database for the logged-in user with pagination
    const bookedSlots = await SlotModel.find(query)
      .sort({ startDate: -1 }) // Sort by most recent
      .skip(skip)
      .limit(parseInt(limit));

    // if (!bookedSlots || bookedSlots.length === 0) {
    //   return res.status(404).json({ message: "No booked slots found" });
    // }

    // Get the total count of booked slots for the user
    const totalBookedSlots = await SlotModel.countDocuments({
      email,
      startDate: date,
    });

    // Calculate the total number of pages
    const totalPages = Math.ceil(totalBookedSlots / limit);
    const enrichedSlots = await attachDCReportsToSlots(
      bookedSlots,
      req.user?.userType
    );

    // Include pagination details in the response
    return res.status(200).json({
      message: "Supplier data fetched successfully",
      count: enrichedSlots.length,
      totalPages,
      currentPage: parseInt(page),
      bookedSlots: enrichedSlots,
    });
  } catch (error) {
    console.error("Error fetching booked slots:", error.message);
    return res
      .status(500)
      .json({ message: "Error fetching booked slots", error: error.message });
  }
};

export const sortSupplierBookSlot = async (req, res) => {
  const email = req.user.userId; // Assuming userId is used to get the email
  const {
    sortBy = "startTime",
    sortOrder = "asc",
    page = 1,
    limit = 10,
    date,
    doc_type,
    warehouse,
  } = req.body;

  try {
    // Convert time to 24-hour format
    const convertTo24HourFormat = (time) => {
      if (!time) return "";
      const [hours, minutes] = time.split(/[:\s]/);
      let hour = parseInt(hours, 10);
      const modifier = time.includes("PM") ? "PM" : "AM";

      if (modifier === "PM" && hour !== 12) hour += 12;
      if (modifier === "AM" && hour === 12) hour = 0;

      return `${hour.toString().padStart(2, "0")}:${minutes}`;
    };

    let query = {
      startDate: date,
      email,
      doc_type, // Add doc_type to the query only if it's provided
    };
    if (warehouse) query.warehouse = warehouse;

    // Fetch all booked slots (without pagination)
    let bookedSlots = await SlotModel.find(query);

    // Custom sorting logic
    bookedSlots = bookedSlots.sort((a, b) => {
      if (sortBy === "startTime" || sortBy === "endTime") {
        const timeA = convertTo24HourFormat(a[sortBy]);
        const timeB = convertTo24HourFormat(b[sortBy]);
        return sortOrder === "asc"
          ? timeA.localeCompare(timeB)
          : timeB.localeCompare(timeA);
      } else {
        const valueA =
          a[sortBy] instanceof Date ? new Date(a[sortBy]) : a[sortBy];
        const valueB =
          b[sortBy] instanceof Date ? new Date(b[sortBy]) : b[sortBy];

        return sortOrder === "asc"
          ? valueA > valueB
            ? 1
            : -1
          : valueA < valueB
          ? 1
          : -1;
      }
    });

    // Apply pagination AFTER sorting
    const totalBookedSlots = bookedSlots.length;
    const totalPages = Math.ceil(totalBookedSlots / limit);
    const paginatedSlots = bookedSlots.slice((page - 1) * limit, page * limit);
    const enrichedSlots = await attachDCReportsToSlots(
      paginatedSlots,
      req.user?.userType
    );

    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: enrichedSlots.length,
      totalPages,
      currentPage: parseInt(page),
      bookedSlots: enrichedSlots,
    });
  } catch (error) {
    console.error("Error in sortSupplierBookSlot:", error);
    return res
      .status(500)
      .json({
        message: "Error fetching sorted booked slots",
        error: error.message,
      });
  }
};

export const getAdminBookedSlots = async (req, res) => {
  const { page = 1, limit = 10, date, doc_type, warehouse } = req.query; // Default page is 1 and limit is 10

  try {
    // Calculate the number of documents to skip based on the current page
    const skip = (page - 1) * limit;
    let query = {
      startDate: date,
      doc_type,
    };
    if (warehouse) query.warehouse = warehouse;

    // Fetch booked slots from the database with pagination
    const bookedSlots = await SlotModel.find(query)
      .sort({ startDate: -1 }) // Sort by most recent
      .skip(skip)
      .limit(parseInt(limit));

    // if (!bookedSlots || bookedSlots.length === 0) {
    //   return res.status(404).json({ message: "No booked slots found" });
    // }

    // Get the total count of booked slots
    const totalBookedSlots = await SlotModel.countDocuments(query);

    // Calculate the total number of pages
    const totalPages = Math.ceil(totalBookedSlots / limit);

    // Include pagination details in the response
    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: bookedSlots.length,
      totalPages,
      currentPage: parseInt(page),
      bookedSlots,
    });
  } catch (error) {
    console.error("Error fetching booked slots:", error.message);
    return res
      .status(500)
      .json({ message: "Error fetching booked slots", error: error.message });
  }
};

export const getAdminMonthSlots = async (req, res) => {
  const { month, year, doc_type, warehouse } = req.query;

  try {
    if (!month || !year) {
      return res
        .status(400)
        .json({ message: "Please provide both month and year." });
    }

    // Calculate the start and end of the month for filtering
    const startOfMonth = new Date(year, month - 1, 1);
    const endOfMonth = new Date(year, month, 0);

    let query = {
      startDate: { $gte: startOfMonth, $lte: endOfMonth },
      doc_type,
      status: { $ne: "Cancelled" },
    };
    if (warehouse) {
      query.warehouse = warehouse;
    }

    // Pagination calculations

    // Fetch booked slots from the database for the specified month
    const bookedSlots = await SlotModel.find(query).sort({ startDate: -1 });

    if (!bookedSlots || bookedSlots.length === 0) {
      return res
        .status(404)
        .json({ message: "No booked slots found for the specified month." });
    }

    // Aggregate the data to the desired response structure
    const dateMap = {};

    bookedSlots.forEach((slot) => {
      const dateKey = slot.startDate.toISOString().split("T")[0]; // Format the date as "YYYY-MM-DD"
      if (!dateMap[dateKey]) {
        dateMap[dateKey] = [];
      }

      let binOrPallet = null;
      if (slot.bin) {
        binOrPallet = { bin: slot.bin };
      } else if (slot.pallet) {
        binOrPallet = { pallet: slot.pallet };
      }
      dateMap[dateKey].push({
        status: slot.status,
        startTime: slot.startTime,
        endTime: slot.endTime,
        supplier_name: slot.supplierName,
        binOrPallet,
      });
    });

    // Convert dateMap to the required format
    const dateArray = Object.entries(dateMap).map(([date, slots]) => ({
      date,
      slots,
    }));

    // Calculate total pages

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Booked slots fetched successfully",
      bookedSlots: dateArray,
    });
  } catch (error) {
    console.error("Error fetching booked slots:", error.message);
    return res
      .status(500)
      .json({ message: "Error fetching booked slots", error: error.message });
  }
};

export const getDailySlotBookingOverview = async (req, res) => {
  const {
    sortBy = "startTime",
    sortOrder = "asc",
    page = 1,
    limit = 10,
    date,
    doc_type,
  } = req.body;

  try {
    const convertTo24HourFormat = (time) => {
      if (!time) return "";
      const [hours, minutes] = time.split(/[:\s]/);
      let hour = parseInt(hours, 10);
      const modifier = time.includes("PM") ? "PM" : "AM";

      if (modifier === "PM" && hour !== 12) hour += 12;
      if (modifier === "AM" && hour === 12) hour = 0;

      return `${hour.toString().padStart(2, "0")}:${minutes}`;
    };

    const timezone = "Asia/Kolkata";
    const now = moment().tz(timezone);
    const minusThreeHours = now.clone().subtract(3, "hours");
    const plusThreeHours = now.clone().add(3, "hours");

    let query = { startDate: date, doc_type };

    // Fetch booked slots from the database
    let bookedSlots = await SlotModel.find(query);

    if (!bookedSlots || bookedSlots.length === 0) {
      return res.status(200).json({ message: "No booked slots found" });
    }

    // Sorting the booked slots based on the specified field
    bookedSlots = bookedSlots.sort((a, b) => {
      if (sortBy === "startTime" || sortBy === "endTime") {
        const timeA = convertTo24HourFormat(a[sortBy]);
        const timeB = convertTo24HourFormat(b[sortBy]);
        return sortOrder === "asc"
          ? timeA.localeCompare(timeB)
          : timeB.localeCompare(timeA);
      } else {
        const valueA =
          a[sortBy] instanceof Date ? new Date(a[sortBy]) : a[sortBy];
        const valueB =
          b[sortBy] instanceof Date ? new Date(b[sortBy]) : b[sortBy];

        return sortOrder === "asc"
          ? valueA > valueB
            ? 1
            : -1
          : valueA < valueB
          ? 1
          : -1;
      }
    });

    // Filter slots based on ±3 hours of the current time
    const filteredSlots = bookedSlots.filter((slot) => {
      const slotStartTime = moment.tz(slot.startTime, "h:mm A", timezone);
      return slotStartTime.isBetween(minusThreeHours, plusThreeHours);
    });

    // Pagination logic
    const totalFilteredSlots = filteredSlots.length;
    const totalBookedSlots = bookedSlots.length;
    const totalPages = Math.ceil(totalFilteredSlots / limit);
    const paginatedSlots = filteredSlots.slice(
      (page - 1) * limit,
      page * limit
    );

    // Initialize counters for status
    let shipmentInTransitCount = 0;
    let gateEntryInProgressCount = 0;
    let grnCompletedCount = 0;
    let totalDelayedSlots = 0;

    bookedSlots.forEach((slot) => {
      if (slot.status === "Shipment In Transit") shipmentInTransitCount++;
      else if (slot.status === "Gate Entry In Progress")
        gateEntryInProgressCount++;
      else if (slot.status === "GRN Completed") grnCompletedCount++;

      if (
        (slot.startToActualStartDiff !== null &&
          slot.startToActualStartDiff > 0) ||
        (slot.endToActualEndDiff !== null && slot.endToActualEndDiff > 0)
      ) {
        totalDelayedSlots++;
      }
    });

    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: totalBookedSlots,
      totalPages,
      currentPage: parseInt(page),
      bookedSlot: paginatedSlots,
      statusCounts: {
        shipmentInTransit: shipmentInTransitCount,
        gateEntryInProgress: gateEntryInProgressCount,
        grnCompleted: grnCompletedCount,
        totalDelayed: totalDelayedSlots,
      },
    });
  } catch (error) {
    console.error("Error fetching booked slots:", error.message);
    return res
      .status(500)
      .json({ message: "Error fetching booked slots", error: error.message });
  }
};

export const getAllBookingSlotsDataOverviewOnTheBasisOfMonthly = async (
  req,
  res
) => {
  const { month, year } = req.query;

  try {
    if (!month || !year) {
      return res
        .status(400)
        .json({ message: "Please provide both month and year." });
    }

    // ============================================
    // PERFORMANCE FIX 1: Calculate dates once
    // ============================================
    const getStartAndEndDates = (year, month) => {
      const startOfMonth = new Date(year, month - 1, 1);
      const endOfMonth = new Date(year, month, 0);
      return { startOfMonth, endOfMonth };
    };

    const getYearRange = (year) => {
      const startOfYear = new Date(year, 0, 1);
      const endOfYear = new Date(year, 11, 31, 23, 59, 59, 999);
      return { startOfYear, endOfYear };
    };

    const { startOfMonth, endOfMonth } = getStartAndEndDates(year, month);
    const { startOfYear, endOfYear } = getYearRange(year);

    console.log("Start of Year:", startOfYear.toISOString());
    console.log("End of Year:", endOfYear.toISOString());

    // ============================================
    // PERFORMANCE FIX 2: Parallel database queries with lean()
    // ============================================
    const [configurationData, bookedSlots, fullYearBookedSlots] = await Promise.all([
      Configuration.findOne({}).lean(),
      SlotModel.find({
        startDate: { $gte: startOfMonth, $lte: endOfMonth },
      })
        .sort({ startDate: -1 })
        .lean(), // lean() returns plain JS objects, faster
      SlotModel.find({
        startDate: { $gte: startOfYear, $lte: endOfYear },
      })
        .sort({ startDate: -1 })
        .lean(),
    ]);

    // Handle case when no slots are found
    if (!bookedSlots || bookedSlots.length === 0) {
      return res.status(404).json({
        message: "No booked slots found for the specified month and year range.",
      });
    }

    // ============================================
    // PERFORMANCE FIX 3: Extract dock types once
    // ============================================
    const dockArray = configurationData?.document
      ?.filter((dock) => dock.isEnable)
      .map((dock) => dock) || [];

    const dockTypes = dockArray.map((dock) => dock.name);

    // ============================================
    // PERFORMANCE FIX 4: Pre-compile helper functions
    // ============================================
    const convertTo24HourFormat = (time) => {
      if (!time || typeof time !== "string") return "";
      const [hour, minute] = time.split(":");
      const [minuteValue, period] = minute.split(" ");

      let hour24 = parseInt(hour, 10);
      if (period === "PM" && hour24 !== 12) {
        hour24 += 12;
      }
      if (period === "AM" && hour24 === 12) {
        hour24 = 0;
      }

      return `${hour24.toString().padStart(2, "0")}:${minuteValue.padStart(2, "0")}`;
    };

    const getTimeDifferenceInMinutes = (startTime, endTime) => {
      const start24 = convertTo24HourFormat(startTime);
      const end24 = convertTo24HourFormat(endTime);

      const start = new Date(`1970-01-01T${start24}:00`);
      const end = new Date(`1970-01-01T${end24}:00`);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return 0;
      }

      return (end - start) / 60000;
    };

    const getMonthName = (monthNumber) => {
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return months[monthNumber - 1];
    };

    const formatDelay = (totalMinutes) => {
      const totalSeconds = totalMinutes * 60;
      const hours = Math.floor(totalSeconds / 3600);
      const remainingSeconds = totalSeconds % 3600;
      const minutes = Math.floor(remainingSeconds / 60);
      const seconds = Math.floor(remainingSeconds % 60);
      return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    };

    // ============================================
    // PERFORMANCE FIX 5: Create lookup maps for O(1) access
    // ============================================
    const dockMap = new Map();
    dockArray.forEach((dock) => {
      dockMap.set(dock.name.trim().toLowerCase(), dock);
    });

    // ============================================
    // PERFORMANCE FIX 6: Process all calculations in single pass
    // ============================================
    let dockUtilization = [];
    let hitCount = 0;
    let missCount = 0;
    let totalStartDelay = 0;
    let totalEndDelay = 0;
    let totalStartDelayCount = 0;
    let totalEndDelayCount = 0;
    const grnCompletedCountByMonth = {};
    const monthlyTAT = {};

    // Initialize all months
    const allMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    allMonths.forEach((month) => {
      grnCompletedCountByMonth[month] = 0;
      monthlyTAT[month] = { totalTAT: 0, count: 0 };
    });

    // ============================================
    // PERFORMANCE FIX 7: Process full year data once
    // ============================================
    fullYearBookedSlots.forEach((slot) => {
      const slotMonth = new Date(slot.startDate).getMonth();
      const monthName = getMonthName(slotMonth + 1);

      // Count GRN completed
      if (slot.status === "GRN Completed") {
        grnCompletedCountByMonth[monthName]++;
      }

      // Calculate TAT
      if (
        slot.actualStartTime &&
        slot.actualEndTime &&
        typeof slot.actualStartTime === "string" &&
        typeof slot.actualEndTime === "string" &&
        slot.actualStartTime.trim() !== "" &&
        slot.actualEndTime.trim() !== "" &&
        slot.actualStartTime !== "false" &&
        slot.actualEndTime !== "false"
      ) {
        const tat = getTimeDifferenceInMinutes(slot.actualStartTime, slot.actualEndTime);
        monthlyTAT[monthName].totalTAT += tat || 0;
        monthlyTAT[monthName].count++;
      }
    });

    // ============================================
    // PERFORMANCE FIX 8: Group bookings by dock type once
    // ============================================
    const bookingsByDock = new Map();
    dockTypes.forEach((dockType) => {
      bookingsByDock.set(dockType, []);
    });

    bookedSlots.forEach((booking) => {
      const dockKey = booking.doc_type?.trim().toLowerCase();
      
      // Process hit/miss and delays
      const { startToActualStartDiff, endToActualEndDiff } = booking;

      if (startToActualStartDiff !== null || endToActualEndDiff !== null) {
        if (
          (startToActualStartDiff !== null && startToActualStartDiff > 0) ||
          (endToActualEndDiff !== null && endToActualEndDiff > 0)
        ) {
          missCount++;
        } else {
          hitCount++;
        }

        if (startToActualStartDiff !== null && startToActualStartDiff > 0) {
          totalStartDelay += startToActualStartDiff;
          totalStartDelayCount++;
        }

        if (endToActualEndDiff !== null && endToActualEndDiff > 0) {
          totalEndDelay += endToActualEndDiff;
          totalEndDelayCount++;
        }
      }

      // Group by dock type
      for (const dockType of dockTypes) {
        if (dockKey === dockType.trim().toLowerCase()) {
          bookingsByDock.get(dockType).push(booking);
          break;
        }
      }
    });

    // ============================================
    // PERFORMANCE FIX 9: Calculate dock utilization
    // ============================================
    bookingsByDock.forEach((bookingsForDock, dockType) => {
      if (bookingsForDock.length > 0) {
        const workingDaysSet = new Set();
        let totalTAT = 0;

        bookingsForDock.forEach((booking) => {
          const { actualStartTime, actualEndTime, startDate } = booking;

          const startDateObj = new Date(startDate);
          workingDaysSet.add(startDateObj.toISOString().split("T")[0]);

          if (
            actualStartTime &&
            actualEndTime &&
            typeof actualStartTime === "string" &&
            typeof actualEndTime === "string" &&
            actualStartTime.trim() !== "" &&
            actualEndTime.trim() !== "" &&
            actualStartTime !== "false" &&
            actualEndTime !== "false"
          ) {
            const TAT = getTimeDifferenceInMinutes(actualStartTime, actualEndTime);
            totalTAT += TAT;
          }
        });

        const specificDock = dockMap.get(dockType.trim().toLowerCase());
        if (specificDock) {
          const workingHours = Number(specificDock.endTime) - Number(specificDock.startTime);
          
          dockUtilization.push({
            name: dockType,
            workingDays: workingDaysSet.size,
            TAT: workingDaysSet.size > 0 
              ? Math.ceil((totalTAT / (workingDaysSet.size * workingHours * 60)) * 100)
              : 0,
            workingHours: workingHours,
          });
        }
      }
    });

    // ============================================
    // PERFORMANCE FIX 10: Calculate averages
    // ============================================
    const averageStartDelay =
      totalStartDelayCount > 0 && bookedSlots?.length > 0
        ? totalStartDelay / bookedSlots.length
        : 0;
    const averageEndDelay =
      totalEndDelayCount > 0 && bookedSlots?.length > 0
        ? totalEndDelay / bookedSlots.length
        : 0;
    const averageTotalDelay =
      totalStartDelayCount > 0 || totalEndDelayCount > 0
        ? (averageStartDelay + averageEndDelay) / 2
        : 0;

    const totalRelevantSlots = hitCount + missCount;
    const hitRate = totalRelevantSlots > 0 ? (hitCount / totalRelevantSlots) * 100 : 0;
    const missRate = totalRelevantSlots > 0 ? (missCount / totalRelevantSlots) * 100 : 0;

    // ============================================
    // PERFORMANCE FIX 11: Format results
    // ============================================
    const formatMonthlyAverageTAT = allMonths.map((month) => {
      const totalTAT = monthlyTAT[month].totalTAT;
      const count = monthlyTAT[month].count;
      const avgTAT = count > 0 ? Math.floor(totalTAT / count) : 0;

      return {
        name: month,
        value: avgTAT,
      };
    });

    const formatGrnCompletedCount = allMonths.map((month) => ({
      name: month,
      value: grnCompletedCountByMonth[month],
    }));

    const currentMonth = new Date().getMonth();
    const currentMonthName = allMonths[currentMonth];
    const avgTATForCurrentMonth =
      formatMonthlyAverageTAT.find((month) => month.name === currentMonthName)?.value || 0;

    // ============================================
    // Return response
    // ============================================
    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: bookedSlots.length,
      rates: {
        hit: hitRate.toFixed(2),
        miss: missRate.toFixed(2),
      },
      delays: {
        startDelay: formatDelay(totalStartDelay),
        endDelay: formatDelay(totalEndDelay),
      },
      averages: {
        averageStartDelay: formatDelay(averageStartDelay),
        averageEndDelay: formatDelay(averageEndDelay),
        averageTotalDelay: formatDelay(averageTotalDelay),
      },
      monthlyTAT: formatMonthlyAverageTAT,
      avgTATForCurrentMonth: formatDelay(avgTATForCurrentMonth),
      dockUtilization,
      grnCompletedCountByMonth: formatGrnCompletedCount,
    });
  } catch (error) {
    console.error("Error fetching booked slots overview (Yearly):", error.message);
    return res.status(500).json({
      message: "Error fetching booked slots overview (Yearly)",
      error: error.message,
    });
  }
};

export const getAllBookingSlotsDataOverviewOnTheBasisOfWeekly = async (
  req,
  res
) => {
  const { month, year } = req.query;

  try {
    // Validate input
    if (!month || !year) {
      return res
        .status(400)
        .json({ message: "Please provide both month and year." });
    }

    // Get today's date
    const today = new Date();

    // Get the day of the week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
    const dayOfWeek = today.getDay();

    // Calculate the start of the previous week (the Thursday before today
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - dayOfWeek); /// Start of the current week (Sunday)
    startOfWeek.setHours(0, 0, 0, 0); // Set to start of the day
    // Calculate the end of the week (today)
    const endOfWeek = new Date(startOfWeek);

    endOfWeek.setDate(startOfWeek.getDate() + 6); // End of the current week (Saturday)
    endOfWeek.setHours(23, 59, 59, 999); // Set to end of the day

    // Create a dynamic date range from startOfWeek to endOfWeek
    let query = {
      startDate: { $gte: startOfWeek, $lte: endOfWeek },
    };

    const getStartAndEndDates = (year, month) => {
      const startOfMonth = new Date(year, month - 1, 1); // Start of the month
      const endOfMonth = new Date(
        year,
        month - 1,
        new Date(year, month, 0).getDate()
      ); // Proper end of the month
      return { startOfMonth, endOfMonth };
    };

    const { startOfMonth, endOfMonth } = getStartAndEndDates(year, month);

    let queryForCurrentMonthSlotBookedData = {
      startDate: { $gte: startOfMonth, $lte: endOfMonth },
    };

    const configurationData = await Configuration.findOne({});
    // console.log("Fetched Configuration Data:", configurationData);

    const dockArray = configurationData?.document
      ?.filter((dock) => dock.isEnable)
      .map((dock) => dock);
    // console.log("Fetched Configuration Data:", dockArray);

    const dockTypes = dockArray.map((dock) => dock.name);

    // Fetch data from the database
    const bookedSlots = await SlotModel.find(query).sort({ startDate: -1 });
    const fullCurrentMonthBookedSlots = await SlotModel.find(
      queryForCurrentMonthSlotBookedData
    ).sort({ startDate: -1 });
    // Handle case when no slots are found
    if (!bookedSlots || bookedSlots.length === 0) {
      return res.status(404).json({
        message:
          "No booked slots found for the specified month and year range.",
      });
    }

    // Initialize counters for hit and miss
    let hitCount = 0;
    let missCount = 0;
    let totalStartDelay = 0; // in minutes
    let totalEndDelay = 0; // in minutes
    let totalStartDelayCount = 0; // Used to calculate averages for delays
    let totalEndDelayCount = 0;
    // Calculate hit and miss rates
    bookedSlots.forEach((slot) => {
      const { startToActualStartDiff, endToActualEndDiff } = slot;

      if (startToActualStartDiff === null && endToActualEndDiff === null) {
        // Do not include in calculations
        return;
      }

      if (
        (startToActualStartDiff !== null && startToActualStartDiff > 0) ||
        (endToActualEndDiff !== null && endToActualEndDiff > 0)
      ) {
        // Miss if either difference is greater than 0
        missCount++;
      } else {
        // Hit if both are <= 0 or null
        hitCount++;
      }

      if (startToActualStartDiff !== null && startToActualStartDiff > 0) {
        totalStartDelay += startToActualStartDiff;
        totalStartDelayCount++;
      }

      if (endToActualEndDiff !== null && endToActualEndDiff > 0) {
        totalEndDelay += endToActualEndDiff;
        totalEndDelayCount++;
      }
    });

    // Initialize counters and variables for calculating weekly TAT
    let weeklyTAT = [];
    let weeklyCount = []; // This will store the count for each week dynamically
    let weeklyDelay = []; // Sum of delays for each week
    let grnCompletedforWeeklyBookedSlots = [];
    let currentWeekTAT = 0;
    let currentWeekCount = 0;
    let grnCompleted = [];
    // Helper function to convert 12-hour time format (e.g., "1:57 PM") to 24-hour format
    const convertTo24HourFormat = (time) => {
      if (!time || typeof time !== "string") return ""; // Handle null, undefined, or non-string values
      const [hour, minute] = time.split(":");
      const [minuteValue, period] = minute.split(" ");

      let hour24 = parseInt(hour, 10);
      if (period === "PM" && hour24 !== 12) {
        hour24 += 12;
      }
      if (period === "AM" && hour24 === 12) {
        hour24 = 0;
      }

      return `${hour24.toString().padStart(2, "0")}:${minuteValue.padStart(
        2,
        "0"
      )}`;
    };

    // Helper function to calculate the difference between two times in minutes
    const getTimeDifferenceInMinutes = (startTime, endTime) => {
      const start24 = convertTo24HourFormat(startTime);
      const end24 = convertTo24HourFormat(endTime);

      // Parse the converted times into Date objects
      const start = new Date(`1970-01-01T${start24}:00`); // Adding `:00` for seconds
      const end = new Date(`1970-01-01T${end24}:00`); // Adding `:00` for seconds

      // Check if the date objects are valid
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        console.error("Invalid date format");
        return 0;
      }

      return (end - start) / 60000; // Convert milliseconds to minutes
    };

    // Get the number of days in the current month to calculate weeks dynamically
    const currentDate = new Date();
    const daysInMonth = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth() + 1,
      0
    ).getDate();
    const totalWeeks = Math.ceil(daysInMonth / 7); // Calculate the total weeks in the month

    // Initialize weekly counts and delays based on the total number of weeks
    for (let i = 0; i < totalWeeks; i++) {
      weeklyCount.push(0);
      weeklyDelay.push(0);
      grnCompleted.push(0);
    }

    // Calculate weekly TAT for each slot
    fullCurrentMonthBookedSlots.forEach((slot) => {
      const { actualStartTime, actualEndTime, status } = slot;

      const slotDate = new Date(slot.startDate);
      const weekOfMonth = Math.floor((slotDate.getDate() - 1) / 7); // Week 0 to 4

      const today = new Date(); // Current date
      const dayOfWeek = today.getDay();
      const currentWeekStart = new Date(today);
      currentWeekStart.setDate(today.getDate() - dayOfWeek); // Start of the current week (Sunday)
      const currentWeekEnd = new Date(currentWeekStart);
      currentWeekEnd.setDate(currentWeekStart.getDate() + 6); // End of the current week (Saturday)

      // Check if the slot falls in the current week
      const isInCurrentWeek =
        slotDate >= currentWeekStart && slotDate <= currentWeekEnd;

      if (
        actualStartTime &&
        actualEndTime &&
        typeof actualStartTime === "string" &&
        typeof actualEndTime === "string" &&
        actualStartTime.trim() !== "" &&
        actualEndTime.trim() !== "" &&
        actualStartTime !== "false" &&
        actualEndTime !== "false"
      ) {
        // Calculate the TAT for the slot

        const TAT = getTimeDifferenceInMinutes(actualStartTime, actualEndTime);
        //here alo specifically store the today date comes under week TATA
        // console.log(`Slot Date: ${slotDate.toDateString()}, Week of Month: ${weekOfMonth + 1} ${TAT}`);

        // Accumulate current week TAT
        if (isInCurrentWeek) {
          // console.log("current week start",weekOfMonth)
          currentWeekTAT = weekOfMonth;
        }

        // Accumulate weekly TAT and counts for all weeks
        weeklyDelay[weekOfMonth] += TAT;

        if (status === "GRN Completed") {
          grnCompleted[weekOfMonth] += 1;
          // console.log("WEEK OF MONTH",weekOfMonth,grnCompleted[weekOfMonth])
        }
      }
      weeklyCount[weekOfMonth]++;
    });

    let averageCurrentWeekTAT = 0;
    // if (currentWeekCount > 0) {
    //   averageCurrentWeekTAT = currentWeekTAT / currentWeekCount;
    // }

    // Calculate average weekly TAT
    for (let i = 0; i < totalWeeks; i++) {
      if (weeklyCount[i] > 0) {
        const weeklyAverageTAT = weeklyDelay[i] / weeklyCount[i];
        weeklyTAT.push({
          name: `weekly${i + 1}`,
          value: Math.floor(weeklyAverageTAT), // Convert delay to HH:MM:SS format
        });
      } else {
        weeklyTAT.push({
          name: `weekly${i + 1}`,
          value: 0, // Convert delay to HH:MM:SS format
        });
      }
    }

    //format grn completed

    // Calculate average weekly TAT
    for (let i = 0; i < totalWeeks; i++) {
      if (grnCompleted[i] > 0) {
        grnCompletedforWeeklyBookedSlots.push({
          name: `weekly${i + 1}`,
          value: grnCompleted[i], // Convert delay to HH:MM:SS format
        });
      } else {
        grnCompletedforWeeklyBookedSlots.push({
          name: `weekly${i + 1}`,
          value: 0, // Convert delay to HH:MM:SS format
        });
      }
    }

    // Calculate averages for start, end, and total delays
    const averageStartDelay =
      totalStartDelayCount > 0 && bookedSlots?.length > 0
        ? totalStartDelay / bookedSlots.length
        : 0;
    const averageEndDelay =
      totalEndDelayCount > 0 && bookedSlots?.length > 0
        ? totalEndDelay / bookedSlots.length
        : 0;
    const averageTotalDelay =
      totalStartDelayCount > 0 || totalEndDelayCount > 0
        ? (averageStartDelay + averageEndDelay) / 2
        : 0;

    // Convert delay to HH:MM:SS
    const formatDelay = (totalMinutes) => {
      const totalSeconds = totalMinutes * 60;
      const hours = Math.floor(totalSeconds / 3600);
      const remainingSeconds = totalSeconds % 3600;
      const minutes = Math.floor(remainingSeconds / 60);
      const seconds = Math.floor(remainingSeconds % 60);
      return `${hours.toString().padStart(2, "0")}:${minutes
        .toString()
        .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    };

    // Calculate rates
    const totalRelevantSlots = hitCount + missCount;
    const hitRate =
      totalRelevantSlots > 0 ? (hitCount / totalRelevantSlots) * 100 : 0;
    const missRate =
      totalRelevantSlots > 0 ? (missCount / totalRelevantSlots) * 100 : 0;
    averageCurrentWeekTAT =
      weeklyTAT.find((month) => month.name === `weekly${currentWeekTAT + 1}`)
        ?.value || 0;

    let dockUtilization = [];

    dockTypes.forEach((dockType) => {
      const bookingsForDock = bookedSlots.filter((booking) => {
        return (
          booking.doc_type.trim().toLowerCase() ===
          dockType.trim().toLowerCase()
        );
      });

      if (bookingsForDock.length > 0) {
        const workingDaysSet = new Set();
        let totalTAT = 0;
        let TAT = 0;
        bookingsForDock.forEach((booking) => {
          const {
            startTime,
            endTime,
            actualStartTime,
            actualEndTime,
            startDate,
          } = booking;

          const startDateObj = new Date(startDate);

          workingDaysSet.add(startDateObj.toISOString().split("T")[0]);

          // if (actualStartTime && actualEndTime) {
          //   TAT= getTimeDifferenceInMinutes(actualStartTime, actualEndTime)
          //   totalTAT += TAT; // TAT in minutes
          // }
          // Validate and calculate TAT
          if (actualStartTime && actualEndTime) {
            // Check if both values are truthy
            // Ensure both times are valid strings and not empty
            if (
              typeof actualStartTime === "string" &&
              typeof actualEndTime === "string" &&
              actualStartTime.trim() !== "" &&
              actualEndTime.trim() !== ""
            ) {
              // Check if the times are in a valid format (e.g., "HH:MM AM/PM")
              if (
                isValidTimeFormat(actualStartTime) &&
                isValidTimeFormat(actualEndTime)
              ) {
                TAT = getTimeDifferenceInMinutes(
                  actualStartTime,
                  actualEndTime
                );
                totalTAT += TAT; // TAT in minutes
              } else {
                console.log("Invalid time format:", {
                  actualStartTime,
                  actualEndTime,
                });
              }
            } else {
              console.log(
                "actualStartTime or actualEndTime is not a valid string:",
                {
                  actualStartTime,
                  actualEndTime,
                }
              );
            }
          } else {
            console.log(
              "actualStartTime or actualEndTime is undefined or null:",
              {
                actualStartTime,
                actualEndTime,
              }
            );
          }
        });

        const specificDockInfo = dockArray.filter(
          (dock) => dock.name === dockType
        );
        const workingHours =
          Number(specificDockInfo[0].endTime) -
          Number(specificDockInfo[0].startTime);

        dockUtilization.push({
          name: dockType,
          workingDays: workingDaysSet.size,
          TAT: Math.ceil(
            (totalTAT / (workingDaysSet.size * workingHours * 60)) * 100
          ),
          workingHours: workingHours,
        });
      }
    });

    // Return the response with fetched data
    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: bookedSlots.length,
      rates: {
        hit: hitRate.toFixed(2), // Convert to 2 decimal places
        miss: missRate.toFixed(2),
      },
      delays: {
        startDelay: formatDelay(totalStartDelay),
        endDelay: formatDelay(totalEndDelay),
      },

      averages: {
        averageStartDelay: formatDelay(averageStartDelay),
        averageEndDelay: formatDelay(averageEndDelay),
        averageTotalDelay: formatDelay(averageTotalDelay),
      },
      averageCurrentWeekTAT: formatDelay(averageCurrentWeekTAT),
      // averageCurrentWeekTAT,
      weeklyTAT: weeklyTAT,
      grnCompletedforWeeklyBookedSlots,
      dockUtilization: dockUtilization,
      // bookedSlot: bookedSlots,
    });
  } catch (error) {
    console.error(
      "Error fetching booked slots overview (weekly):",
      error.message
    );
    return res.status(500).json({
      message: "Error fetching booked slots overview (weekly)",
      error: error.message,
    });
  }
};

export const getAllBookingSlotsDataOverviewOnTheBasisOfWeeklyNewVersion =
  async (req, res) => {
    const { month, year } = req.query;

    try {
      // Validate input
      if (!month || !year) {
        return res
          .status(400)
          .json({ message: "Please provide both month and year." });
      }

      // Function to convert IST to UTC
      const convertISTtoUTC = (date) => {
        return new Date(date.getTime() - 5.5 * 60 * 60 * 1000); // Subtract 5 hours 30 minutes
      };

      // Get today's date in IST
      const today = new Date();
      today.setHours(today.getHours() + 5, today.getMinutes() + 30); // Convert to IST

      // Get the day of the week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
      const dayOfWeek = today.getDay();

      // Calculate the start of the current week (Sunday) in IST
      const startOfWeekIST = new Date(today);
      startOfWeekIST.setDate(today.getDate() - dayOfWeek);
      startOfWeekIST.setHours(0, 0, 0, 0);

      // Calculate the end of the current week (Saturday) in IST
      const endOfWeekIST = new Date(startOfWeekIST);
      endOfWeekIST.setDate(startOfWeekIST.getDate() + 6);
      endOfWeekIST.setHours(23, 59, 59, 999);

      // Convert IST dates to UTC before using them in a query
      const startOfWeekUTC = convertISTtoUTC(startOfWeekIST);
      const endOfWeekUTC = convertISTtoUTC(endOfWeekIST);

      // Query for the current week in UTC
      let query = {
        startDate: { $gte: startOfWeekUTC, $lte: endOfWeekUTC },
      };

      // Function to get the start and end of a given month in IST and convert to UTC
      const getStartAndEndDatesInUTC = (year, month) => {
        const startOfMonthIST = new Date(year, month - 1, 1);
        startOfMonthIST.setHours(0, 0, 0, 0);

        const endOfMonthIST = new Date(year, month, 0);
        endOfMonthIST.setHours(23, 59, 59, 999);

        return {
          startOfMonth: convertISTtoUTC(startOfMonthIST),
          endOfMonth: convertISTtoUTC(endOfMonthIST),
        };
      };

      // Get month data in UTC
      const { startOfMonth, endOfMonth } = getStartAndEndDatesInUTC(
        year,
        month
      );

      // Query for the current month in UTC
      let queryForCurrentMonthSlotBookedData = {
        startDate: { $gte: startOfMonth, $lte: endOfMonth },
      };

      console.log("Week Query:", query);
      console.log("Month Query:", queryForCurrentMonthSlotBookedData);

      const configurationData = await Configuration.findOne({});
      // console.log("Fetched Configuration Data:", configurationData);

      const dockArray = configurationData?.document
        ?.filter((dock) => dock.isEnable)
        .map((dock) => dock);
      // console.log("Fetched Configuration Data:", dockArray);

      const dockTypes = dockArray.map((dock) => dock.name);

      // Fetch data from the database
      const bookedSlots = await SlotModel.find(query).sort({ startDate: -1 });
      const fullCurrentMonthBookedSlots = await SlotModel.find(
        queryForCurrentMonthSlotBookedData
      ).sort({ startDate: -1 });
      const grnCompletedSlots = fullCurrentMonthBookedSlots.filter(
        (slot) => slot.status === "GRN Completed"
      );

      console.log("Total Booked Slots:", bookedSlots.length);
      console.log(
        "Total Full Month Booked Slots:",
        fullCurrentMonthBookedSlots.length
      );
      console.log("Total GRN Completed Slots:", grnCompletedSlots.length);
      if (!bookedSlots || bookedSlots.length === 0) {
        return res.status(404).json({
          message:
            "No booked slots found for the specified month and year range.",
        });
      }

      // Initialize counters for hit and miss
      let hitCount = 0;
      let missCount = 0;
      let totalStartDelay = 0; // in minutes
      let totalEndDelay = 0; // in minutes
      let totalStartDelayCount = 0; // Used to calculate averages for delays
      let totalEndDelayCount = 0;
      // Calculate hit and miss rates
      bookedSlots.forEach((slot) => {
        const { startToActualStartDiff, endToActualEndDiff } = slot;

        if (startToActualStartDiff === null && endToActualEndDiff === null) {
          // Do not include in calculations
          return;
        }

        if (
          (startToActualStartDiff !== null && startToActualStartDiff > 0) ||
          (endToActualEndDiff !== null && endToActualEndDiff > 0)
        ) {
          // Miss if either difference is greater than 0
          missCount++;
        } else {
          // Hit if both are <= 0 or null
          hitCount++;
        }

        if (startToActualStartDiff !== null && startToActualStartDiff > 0) {
          totalStartDelay += startToActualStartDiff;
          totalStartDelayCount++;
        }

        if (endToActualEndDiff !== null && endToActualEndDiff > 0) {
          totalEndDelay += endToActualEndDiff;
          totalEndDelayCount++;
        }
      });

      // Initialize counters and variables for calculating weekly TAT
      let weeklyTAT = [];
      let weeklyCount = []; // This will store the count for each week dynamically
      let weeklyDelay = []; // Sum of delays for each week
      let grnCompletedforWeeklyBookedSlots = [];
      let currentWeekTAT = 0;
      let currentWeekCount = 0;
      let grnCompleted = [];
      // Helper function to convert 12-hour time format (e.g., "1:57 PM") to 24-hour format
      const convertTo24HourFormat = (time) => {
        if (!time || typeof time !== "string") return ""; // Handle null, undefined, or non-string values
        const [hour, minute] = time.split(":");
        const [minuteValue, period] = minute.split(" ");

        let hour24 = parseInt(hour, 10);
        if (period === "PM" && hour24 !== 12) {
          hour24 += 12;
        }
        if (period === "AM" && hour24 === 12) {
          hour24 = 0;
        }

        return `${hour24.toString().padStart(2, "0")}:${minuteValue.padStart(
          2,
          "0"
        )}`;
      };

      // Helper function to calculate the difference between two times in minutes
      const getTimeDifferenceInMinutes = (startTime, endTime) => {
        const start24 = convertTo24HourFormat(startTime);
        const end24 = convertTo24HourFormat(endTime);

        // Parse the converted times into Date objects
        const start = new Date(`1970-01-01T${start24}:00`); // Adding `:00` for seconds
        const end = new Date(`1970-01-01T${end24}:00`); // Adding `:00` for seconds

        // Check if the date objects are valid
        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
          console.error("Invalid date format");
          return 0;
        }

        return (end - start) / 60000; // Convert milliseconds to minutes
      };

      // Get the number of days in the current month to calculate weeks dynamically
      const currentDate = new Date();
      const daysInMonth = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() + 1,
        0
      ).getDate();
      const totalWeeks = Math.ceil(daysInMonth / 7); // Calculate the total weeks in the month

      // Initialize weekly counts and delays based on the total number of weeks
      for (let i = 0; i < totalWeeks; i++) {
        weeklyCount.push(0);
        weeklyDelay.push(0);
        grnCompleted.push(0);
      }

      // Function to calculate the week of the month (starting from Sunday)
      const getWeekOfMonth = (date) => {
        const firstDay = new Date(date.getFullYear(), date.getMonth(), 1); // First day of the month
        const firstSunday = new Date(firstDay);

        // Find the first Sunday of the month
        firstSunday.setDate(firstDay.getDate() + ((7 - firstDay.getDay()) % 7));

        // If the first Sunday is after the given date, it means the week belongs to the previous month
        if (date < firstSunday) return 0;

        // Calculate week index
        return Math.floor((date.getDate() - firstSunday.getDate()) / 7) + 1;
      };

      const currentWeekStart = new Date(today);
      currentWeekStart.setDate(today.getDate() - dayOfWeek); // Start of the current week (Sunday)
      const currentWeekEnd = new Date(currentWeekStart);
      currentWeekEnd.setDate(currentWeekStart.getDate() + 6); // End of the current week (Saturday)

      // Iterate over all booked slots
      fullCurrentMonthBookedSlots.forEach((slot) => {
        const { actualStartTime, actualEndTime, status } = slot;
        const slotDate = new Date(slot.startDate);

        // Get the correct week of the month based on the first Sunday
        const weekOfMonth = getWeekOfMonth(slotDate);

        // Ensure the week keys exist in the tracking objects
        if (!weeklyDelay[weekOfMonth]) weeklyDelay[weekOfMonth] = 0;
        if (!weeklyCount[weekOfMonth]) weeklyCount[weekOfMonth] = 0;
        if (!grnCompleted[weekOfMonth]) grnCompleted[weekOfMonth] = 0;

        // Check if the slot falls in the current week
        const isInCurrentWeek =
          slotDate >= currentWeekStart && slotDate <= currentWeekEnd;

        // Only process valid slots with actual start and end times
        if (
          actualStartTime &&
          actualEndTime &&
          typeof actualStartTime === "string" &&
          typeof actualEndTime === "string" &&
          actualStartTime.trim() !== "" &&
          actualEndTime.trim() !== "" &&
          actualStartTime !== "false" &&
          actualEndTime !== "false"
        ) {
          // Calculate the TAT for the slot
          const TAT = getTimeDifferenceInMinutes(
            actualStartTime,
            actualEndTime
          );

          // Accumulate current week TAT
          if (isInCurrentWeek) {
            currentWeekTAT = weekOfMonth;
          }

          // Accumulate weekly TAT and counts for all weeks
          weeklyDelay[weekOfMonth] += TAT;
          weeklyCount[weekOfMonth]++;

          // Track GRN Completed status count
          if (status === "GRN Completed") {
            grnCompleted[weekOfMonth]++;
          }
        }
      });

      // Debugging output
      console.log("Weekly TAT Delays:", weeklyDelay);
      console.log("Weekly Slot Counts:", weeklyCount);
      console.log("GRN Completed Counts:", grnCompleted);
      console.log("Current Week TAT:", currentWeekTAT);

      let averageCurrentWeekTAT = 0;
      // if (currentWeekCount > 0) {
      //   averageCurrentWeekTAT = currentWeekTAT / currentWeekCount;
      // }

      // Calculate average weekly TAT
      for (let i = 0; i < totalWeeks; i++) {
        if (weeklyCount[i] > 0) {
          const weeklyAverageTAT = weeklyDelay[i] / weeklyCount[i];
          weeklyTAT.push({
            name: `weekly${i + 1}`,
            value: Math.floor(weeklyAverageTAT), // Convert delay to HH:MM:SS format
          });
        } else {
          weeklyTAT.push({
            name: `weekly${i + 1}`,
            value: 0, // Convert delay to HH:MM:SS format
          });
        }
      }

      //format grn completed

      // Calculate average weekly TAT
      for (let i = 0; i < totalWeeks; i++) {
        if (grnCompleted[i] > 0) {
          grnCompletedforWeeklyBookedSlots.push({
            name: `weekly${i + 1}`,
            value: grnCompleted[i], // Convert delay to HH:MM:SS format
          });
        } else {
          grnCompletedforWeeklyBookedSlots.push({
            name: `weekly${i + 1}`,
            value: 0, // Convert delay to HH:MM:SS format
          });
        }
      }

      // Calculate averages for start, end, and total delays
      const averageStartDelay =
        totalStartDelayCount > 0 && bookedSlots?.length > 0
          ? totalStartDelay / bookedSlots.length
          : 0;
      const averageEndDelay =
        totalEndDelayCount > 0 && bookedSlots?.length > 0
          ? totalEndDelay / bookedSlots.length
          : 0;
      const averageTotalDelay =
        totalStartDelayCount > 0 || totalEndDelayCount > 0
          ? (averageStartDelay + averageEndDelay) / 2
          : 0;

      // Convert delay to HH:MM:SS
      const formatDelay = (totalMinutes) => {
        const totalSeconds = totalMinutes * 60;
        const hours = Math.floor(totalSeconds / 3600);
        const remainingSeconds = totalSeconds % 3600;
        const minutes = Math.floor(remainingSeconds / 60);
        const seconds = Math.floor(remainingSeconds % 60);
        return `${hours.toString().padStart(2, "0")}:${minutes
          .toString()
          .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
      };

      // Calculate rates
      const totalRelevantSlots = hitCount + missCount;
      const hitRate =
        totalRelevantSlots > 0 ? (hitCount / totalRelevantSlots) * 100 : 0;
      const missRate =
        totalRelevantSlots > 0 ? (missCount / totalRelevantSlots) * 100 : 0;
      averageCurrentWeekTAT =
        weeklyTAT.find((month) => month.name === `weekly${currentWeekTAT + 1}`)
          ?.value || 0;

      let dockUtilization = [];

      dockTypes.forEach((dockType) => {
        const bookingsForDock = bookedSlots.filter((booking) => {
          return (
            booking.doc_type.trim().toLowerCase() ===
            dockType.trim().toLowerCase()
          );
        });

        if (bookingsForDock.length > 0) {
          const workingDaysSet = new Set();
          let totalTAT = 0;
          let TAT = 0;
          bookingsForDock.forEach((booking) => {
            const {
              startTime,
              endTime,
              actualStartTime,
              actualEndTime,
              startDate,
            } = booking;

            const startDateObj = new Date(startDate);

            workingDaysSet.add(startDateObj.toISOString().split("T")[0]);

            // if (actualStartTime && actualEndTime) {
            //   TAT= getTimeDifferenceInMinutes(actualStartTime, actualEndTime)
            //   totalTAT += TAT; // TAT in minutes
            // }
            // Validate and calculate TAT
            if (actualStartTime && actualEndTime) {
              // Check if both values are truthy
              // Ensure both times are valid strings and not empty
              if (
                typeof actualStartTime === "string" &&
                typeof actualEndTime === "string" &&
                actualStartTime.trim() !== "" &&
                actualEndTime.trim() !== ""
              ) {
                // Check if the times are in a valid format (e.g., "HH:MM AM/PM")
                if (
                  isValidTimeFormat(actualStartTime) &&
                  isValidTimeFormat(actualEndTime)
                ) {
                  TAT = getTimeDifferenceInMinutes(
                    actualStartTime,
                    actualEndTime
                  );
                  totalTAT += TAT; // TAT in minutes
                } else {
                  console.log("Invalid time format:", {
                    actualStartTime,
                    actualEndTime,
                  });
                }
              } else {
                console.log(
                  "actualStartTime or actualEndTime is not a valid string:",
                  {
                    actualStartTime,
                    actualEndTime,
                  }
                );
              }
            } else {
              console.log(
                "actualStartTime or actualEndTime is undefined or null:",
                {
                  actualStartTime,
                  actualEndTime,
                }
              );
            }
          });

          const specificDockInfo = dockArray.filter(
            (dock) => dock.name === dockType
          );
          const workingHours =
            Number(specificDockInfo[0].endTime) -
            Number(specificDockInfo[0].startTime);

          dockUtilization.push({
            name: dockType,
            workingDays: workingDaysSet.size,
            TAT: Math.ceil(
              (totalTAT / (workingDaysSet.size * workingHours * 60)) * 100
            ),
            workingHours: workingHours,
          });
        }
      });

      // Return the response with fetched data
      return res.status(200).json({
        message: "Booked slots fetched successfully",
        count: bookedSlots.length,
        rates: {
          hit: hitRate.toFixed(2), // Convert to 2 decimal places
          miss: missRate.toFixed(2),
        },
        delays: {
          startDelay: formatDelay(totalStartDelay),
          endDelay: formatDelay(totalEndDelay),
        },

        averages: {
          averageStartDelay: formatDelay(averageStartDelay),
          averageEndDelay: formatDelay(averageEndDelay),
          averageTotalDelay: formatDelay(averageTotalDelay),
        },
        averageCurrentWeekTAT: formatDelay(averageCurrentWeekTAT),
        // averageCurrentWeekTAT,
        weeklyTAT: weeklyTAT,
        grnCompletedforWeeklyBookedSlots,
        dockUtilization: dockUtilization,
        // bookedSlot: bookedSlots,
      });
    } catch (error) {
      console.error(
        "Error fetching booked slots overview (weekly):",
        error.message
      );
      return res.status(500).json({
        message: "Error fetching booked slots overview (weekly)",
        error: error.message,
      });
    }
  };

export const getAllBookingSlotsDataOverviewOnTheBasisOfDaily = async (
  req,
  res
) => {
  const { month, year } = req.query;

  try {
    // Validate input
    if (!month || !year) {
      return res
        .status(400)
        .json({ message: "Please provide both month and year." });
    }

    const formatDateToYYYYMMDD = (date) => {
      const year = date.getFullYear();
      const month = (date.getMonth() + 1).toString().padStart(2, "0");
      const day = date.getDate().toString().padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    const date = new Date();
    console.log(formatDateToYYYYMMDD(date)); // Outputs: "2024-12-18"

    const formatedTodayDate = formatDateToYYYYMMDD(date);

    let query = {
      startDate: formatedTodayDate,
    };

    const today = new Date();

    // Convert current date to IST manually
    const nowIST = new Date(
      today.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
    );

    // Get the day of the week in IST (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
    const dayOfWeek = nowIST.getDay();

    // Calculate the start of the week (Sunday)
    const startOfWeek = new Date(nowIST);
    startOfWeek.setDate(nowIST.getDate() - dayOfWeek);
    startOfWeek.setHours(0, 0, 0, 0); // Set time to midnight (00:00:00) in IST

    // Calculate the end of the week (Saturday)
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999); // Set time to 23:59:59 in IST

    // Convert startOfWeek and endOfWeek to UTC before querying MongoDB
    const startOfWeekUTC = new Date(startOfWeek.toISOString());
    const endOfWeekUTC = new Date(endOfWeek.toISOString());

    console.log(
      "IST Start of Week:",
      startOfWeek.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    );
    console.log(
      "IST End of Week:",
      endOfWeek.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    );
    console.log("UTC Start of Week:", startOfWeekUTC);
    console.log("UTC End of Week:", endOfWeekUTC); // Create a dynamic date range from startOfWeek to endOfWeek
    let queryForFullWeekData = {
      startDate: { $gte: startOfWeekUTC, $lte: endOfWeekUTC },
    };

    const configurationData = await Configuration.findOne({});
    //  console.log("Fetched Configuration Data:", configurationData);

    const dockArray = configurationData?.document
      ?.filter((dock) => dock.isEnable)
      .map((dock) => dock);
    //  console.log("Fetched Configuration Data:", dockArray);

    const dockTypes = dockArray.map((dock) => dock.name);

    // Fetch data from the database
    const bookedSlots = await SlotModel.find(query).sort({ startDate: -1 });
    const fullCurrentWeekBookedSlots = await SlotModel.find(
      queryForFullWeekData
    ).sort({ startDate: -1 });

    // Handle case when no slots are found
    if (!bookedSlots || bookedSlots.length === 0) {
      return res.status(404).json({
        message:
          "No booked slots found for the specified month and year range.",
      });
    }

    // Initialize TAT data structure
    const tatByDay = [
      { name: "Sun", value: 0, count: 0 },
      { name: "Mon", value: 0, count: 0 },
      { name: "Tue", value: 0, count: 0 },
      { name: "Wed", value: 0, count: 0 },
      { name: "Thu", value: 0, count: 0 },
      { name: "Fri", value: 0, count: 0 },
      { name: "Sat", value: 0, count: 0 },
    ];

    const grnCompletedByDay = [
      { name: "Sun", value: 0 },
      { name: "Mon", value: 0 },
      { name: "Tue", value: 0 },
      { name: "Wed", value: 0 },
      { name: "Thu", value: 0 },
      { name: "Fri", value: 0 },
      { name: "Sat", value: 0 },
    ];

    let todayAverageTAT = 0;
    let todayTATValue = 0;

    const convertTo24HourFormat = (time) => {
      console.log("time ,time", time);
      if (!time || typeof time !== "string") return ""; // Handle null, undefined, or non-string values
      const [hour, minute] = time.split(":");
      const [minuteValue, period] = minute.split(" ");

      let hour24 = parseInt(hour, 10);
      if (period === "PM" && hour24 !== 12) {
        hour24 += 12;
      }
      if (period === "AM" && hour24 === 12) {
        hour24 = 0;
      }

      // return `${hour24}:${minuteValue}`;
      return `${hour24.toString().padStart(2, "0")}:${minuteValue.padStart(
        2,
        "0"
      )}`;
    };

    // Helper function to calculate the difference between two times in minutes
    const getTimeDifferenceInMinutes = (startTime, endTime) => {
      // Convert both times to 24-hour format

      const start24 = convertTo24HourFormat(startTime);
      const end24 = convertTo24HourFormat(endTime);

      // Parse the converted times into Date objects
      const start = new Date(`1970-01-01T${start24}:00`); // Adding `:00` for seconds
      const end = new Date(`1970-01-01T${end24}:00`); // Adding `:00` for seconds

      // Check if the date objects are valid
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        console.log("Invalid date format");
        return 0;
      }

      return (end - start) / 60000; // Convert milliseconds to minutes
    };

    // Process each slot
    fullCurrentWeekBookedSlots.forEach((slot) => {
      const { actualStartTime, actualEndTime, startDate, status } = slot;

      const slotDate = new Date(startDate);

      const dayOfWeek = slotDate.getDay(); // 0 = Sunday, ..., 6 = Saturday
      console.log("slotDaye,dayOfWeek", slotDate, dayOfWeek);
      const today = new Date();

      const formattedTodayDate = formatDateToYYYYMMDD(today);
      const formattedSlotDate = formatDateToYYYYMMDD(slotDate);
      // Calculate TAT for the slot
      // console.log("formattedTodayDate",formattedTodayDate===formattedSlotDate)
      if (
        actualStartTime &&
        actualEndTime &&
        typeof actualStartTime === "string" &&
        typeof actualEndTime === "string" &&
        actualStartTime.trim() !== "" &&
        actualEndTime.trim() !== "" &&
        actualStartTime !== "false" &&
        actualEndTime !== "false"
      ) {
        // Get the week number of the slot (based on the startDate)

        // Calculate the TAT for the slot
        const TAT = getTimeDifferenceInMinutes(actualStartTime, actualEndTime);
        tatByDay[dayOfWeek].value += TAT;
        // Check if the slot is for today
        if (formattedSlotDate === formattedTodayDate) {
          todayTATValue += TAT; // Add TAT to today's total
        }
        if (status === "GRN Completed") {
          console.log("dayofweek", dayOfWeek);
          grnCompletedByDay[dayOfWeek].value++;
        }
      }

      // Accumulate TAT and count for the day

      tatByDay[dayOfWeek].count++;
    });

    const tatResult = tatByDay.map((day) => ({
      name: day.name,
      value: day.count > 0 ? Math.floor(day.value / day.count) : 0,
    }));

    todayAverageTAT = Math.floor(todayTATValue / bookedSlots.length);
    // Initialize counters for hit and miss
    let hitCount = 0;
    let missCount = 0;
    let totalStartDelay = 0; // in minutes
    let totalEndDelay = 0; // in minutes
    let totalStartDelayCount = 0; // Used to calculate averages for delays
    let totalEndDelayCount = 0;
    // Calculate hit and miss rates
    bookedSlots.forEach((slot) => {
      const { startToActualStartDiff, endToActualEndDiff } = slot;

      if (startToActualStartDiff === null && endToActualEndDiff === null) {
        // Do not include in calculations
        return;
      }

      if (
        (startToActualStartDiff !== null && startToActualStartDiff > 0) ||
        (endToActualEndDiff !== null && endToActualEndDiff > 0)
      ) {
        // Miss if either difference is greater than 0
        missCount++;
      } else {
        // Hit if both are <= 0 or null
        hitCount++;
      }

      if (startToActualStartDiff !== null && startToActualStartDiff > 0) {
        totalStartDelay += startToActualStartDiff;
        totalStartDelayCount++;
      }

      if (endToActualEndDiff !== null && endToActualEndDiff > 0) {
        totalEndDelay += endToActualEndDiff;
        totalEndDelayCount++;
      }
    });

    // Calculate averages for start, end, and total delays
    const averageStartDelay =
      totalStartDelayCount > 0 && bookedSlots?.length > 0
        ? totalStartDelay / bookedSlots.length
        : 0;
    const averageEndDelay =
      totalEndDelayCount > 0 && bookedSlots?.length > 0
        ? totalEndDelay / bookedSlots.length
        : 0;
    const averageTotalDelay =
      totalStartDelayCount > 0 || totalEndDelayCount > 0
        ? (averageStartDelay + averageEndDelay) / 2
        : 0;

    // Convert delay to HH:MM:SS
    const formatDelay = (totalMinutes) => {
      const totalSeconds = totalMinutes * 60;
      const hours = Math.floor(totalSeconds / 3600);
      const remainingSeconds = totalSeconds % 3600;
      const minutes = Math.floor(remainingSeconds / 60);
      const seconds = Math.floor(remainingSeconds % 60);
      return `${hours.toString().padStart(2, "0")}:${minutes
        .toString()
        .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    };

    // Calculate rates
    const totalRelevantSlots = hitCount + missCount;
    const hitRate =
      totalRelevantSlots > 0 ? (hitCount / totalRelevantSlots) * 100 : 0;
    const missRate =
      totalRelevantSlots > 0 ? (missCount / totalRelevantSlots) * 100 : 0;

    let dockUtilization = [];

    dockTypes.forEach((dockType) => {
      const bookingsForDock = bookedSlots.filter((booking) => {
        return (
          booking.doc_type.trim().toLowerCase() ===
          dockType.trim().toLowerCase()
        );
      });

      // console.log("Filtered Bookings for Dock Type:", dockType, bookingsForDock);

      if (bookingsForDock.length > 0) {
        const workingDaysSet = new Set();
        let totalTAT = 0;
        let TAT = 0;
        bookingsForDock.forEach((booking) => {
          const {
            startTime,
            endTime,
            actualStartTime,
            actualEndTime,
            startDate,
          } = booking;

          const startDateObj = new Date(startDate);

          workingDaysSet.add(startDateObj.toISOString().split("T")[0]);

          if (
            actualStartTime &&
            actualEndTime &&
            typeof actualStartTime === "string" &&
            typeof actualEndTime === "string" &&
            actualStartTime.trim() !== "" &&
            actualEndTime.trim() !== "" &&
            actualStartTime !== "false" &&
            actualEndTime !== "false"
          ) {
            TAT = getTimeDifferenceInMinutes(actualStartTime, actualEndTime);
            totalTAT += TAT; // TAT in minutes
          }
        });

        const specificDockInfo = dockArray.filter(
          (dock) => dock.name === dockType
        );
        const workingHours =
          Number(specificDockInfo[0].endTime) -
          Number(specificDockInfo[0].startTime);

        dockUtilization.push({
          name: dockType,
          workingDays: workingDaysSet.size,
          TAT: Math.ceil(
            (totalTAT / (workingDaysSet.size * workingHours * 60)) * 100
          ),
          workingHours: workingHours,
        });
      }
    });

    // Return the response with fetched data
    return res.status(200).json({
      message: "Booked slots fetched successfully",
      count: bookedSlots.length,
      rates: {
        hit: hitRate.toFixed(2), // Convert to 2 decimal places
        miss: missRate.toFixed(2),
      },
      delays: {
        startDelay: formatDelay(totalStartDelay),
        endDelay: formatDelay(totalEndDelay),
      },
      dockUtilization: dockUtilization,
      averages: {
        averageStartDelay: formatDelay(averageStartDelay),
        averageEndDelay: formatDelay(averageEndDelay),
        averageTotalDelay: formatDelay(averageTotalDelay),
      },
      dailyTAT: tatResult,
      grnCompletedCountByDay: grnCompletedByDay,
      averageTodayTAT: formatDelay(todayAverageTAT),
      // averageTodayTAT:todayAverageTAT,
      // bookedSlot: bookedSlots,
    });
  } catch (error) {
    console.error(
      "Error fetching booked slots overview (daily):",
      error.message
    );
    return res.status(500).json({
      message: "Error fetching booked slots overview (daily)",
      error: error.message,
    });
  }
};


export const fetchSlotsByDateRange =async(req,res)=>{
  const { startDate, endDate, doc_type } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ message: "Both startDate and endDate are required" });
  }

  const start = moment(startDate, "YYYY-MM-DD", true);
  const end = moment(endDate, "YYYY-MM-DD", true);

  if (!start.isValid() || !end.isValid()) {
    return res.status(400).json({ message: "Invalid date format. Use YYYY-MM-DD" });
  }

  if (end.isBefore(start)) {
    return res.status(400).json({ message: "endDate cannot be before startDate" });
  }

  if (end.diff(start, "days") > 30) {
    return res.status(400).json({ message: `Date range exceeds 30 days. You provided ${end.diff(start, "days")} days.` });
  }

  try {
    // Query for the date range
    const query = { startDate: { $gte: startDate, $lte: endDate } };
    if (doc_type) query.doc_type = doc_type;

    // Count statuses
    const completedCount = await SlotModel.countDocuments({ ...query, status: "GRN Completed" });
    const noShowCount = await SlotModel.countDocuments({ ...query, status: "No Show" });
    const totalCount = await SlotModel.countDocuments(query);

    let bookedSlots = await SlotModel.find(query);

    // Convert time to 24-hour format for sorting
    const convertTo24HourFormat = (time) => {
      if (!time) return "";
      const [hours, minutes, period] = time.match(/(\d+):(\d+)\s*(AM|PM)/i).slice(1);
      let hour = parseInt(hours, 10);

      if (period.toUpperCase() === "PM" && hour !== 12) hour += 12;
      if (period.toUpperCase() === "AM" && hour === 12) hour = 0;

      return `${hour.toString().padStart(2, "0")}:${minutes}`;
    };

    // Sort first by startDate, then by startTime (converted to 24-hour format)
    bookedSlots.sort((a, b) => {
      const dateComparison = moment(a.startDate).diff(moment(b.startDate));
      if (dateComparison !== 0) return dateComparison;

      const timeA = convertTo24HourFormat(a.startTime);
      const timeB = convertTo24HourFormat(b.startTime);

      return timeA.localeCompare(timeB);
    });

    res.status(200).json({
      completedCount,
      noShowCount,
      totalCount,
      bookedSlots
    });
  }catch (error) {
    console.error("Error fetching booked slots:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
}
