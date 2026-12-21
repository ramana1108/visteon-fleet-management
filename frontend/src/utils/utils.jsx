import dayjs from 'dayjs';

export const generateDate = (month = dayjs().month(), year = dayjs().year()) => {
  const firstDateOfMonth = dayjs().year(year).month(month).startOf("month");
  const lastDateOfMonth = dayjs().year(year).month(month).endOf("month");

  const arrayOfDate = [];

  for (let i = 0; i < firstDateOfMonth.day(); i++) {
    const date = firstDateOfMonth.day(i);
    arrayOfDate.push({
      currentMonth: false,
      date,
    });
  }

  for (let i = firstDateOfMonth.date(); i <= lastDateOfMonth.date(); i++) {
    arrayOfDate.push({
      currentMonth: true,
      date: firstDateOfMonth.date(i),
      today:
        firstDateOfMonth.date(i).toDate().toDateString() ===
        dayjs().toDate().toDateString(),
    });
  }

  const remaining = 42 - arrayOfDate.length;

  for (
    let i = lastDateOfMonth.date() + 1;
    i <= lastDateOfMonth.date() + remaining;
    i++
  ) {
    arrayOfDate.push({
      currentMonth: false,
      date: lastDateOfMonth.date(i),
    });
  }
  return arrayOfDate;
};

export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Extracts enabled documents belonging to a specific enabled warehouse.
 */
export const getDocumentsForWarehouse = (warehouses, warehouseName) => {
  if (!Array.isArray(warehouses) || !warehouseName) return [];
  const matched = warehouses.find(
    (wh) => wh && wh.isEnable && wh.name === warehouseName
  );
  if (!matched || !Array.isArray(matched.documents)) return [];
  return matched.documents.filter(
    (doc) => doc && doc.isEnable && typeof doc.name === "string"
  );
};

/**
 * Validates /api/get/configuration responses and extracts warehouses and enabled dock/document types.
 */
export const parseConfigurationResponse = (response) => {
  if (!response || typeof response.data !== "object" || response.data === null || Array.isArray(response.data)) {
    return {
      ok: false,
      configData: null,
      warehouses: [],
      enabledWarehouses: [],
      docTypes: [],
      errorMessage: "Unexpected server response while loading document types.",
    };
  }

  if (response.data.status === "error" || !response.data.data || typeof response.data.data !== "object") {
    return {
      ok: false,
      configData: null,
      warehouses: [],
      enabledWarehouses: [],
      docTypes: [],
      errorMessage: response.data.message || "Configuration data not found.",
    };
  }

  const configData = response.data.data;
  const rawWarehouses = configData.warehouses;
  const rawDocs = configData.document;
  if (rawDocs !== undefined && rawDocs !== null && !Array.isArray(rawDocs)) {
    return {
      ok: false,
      configData,
      warehouses: [],
      enabledWarehouses: [],
      docTypes: [],
      errorMessage: "Invalid document types format in configuration.",
    };
  }

  const warehouses = Array.isArray(rawWarehouses)
    ? rawWarehouses.map((wh) => ({
        name: typeof wh?.name === "string" ? wh.name : "",
        isEnable: wh?.isEnable ?? true,
        documents: Array.isArray(wh?.documents)
          ? wh.documents.map((doc) => ({
              name: typeof doc?.name === "string" ? doc.name : "",
              isEnable: doc?.isEnable ?? true,
              startTime: doc?.startTime ?? "7",
              endTime: doc?.endTime ?? "20",
              error: Boolean(doc?.error),
            }))
          : [],
      }))
    : [];

  const enabledWarehouses = warehouses.filter(
    (wh) => wh && wh.isEnable && wh.name !== ""
  );

  const docTypes =
    warehouses.length > 0
      ? enabledWarehouses.flatMap((wh) =>
          wh.documents
            .filter((doc) => doc && doc.isEnable && doc.name !== "")
            .map((doc) => ({ ...doc, warehouse: wh.name }))
        )
      : Array.isArray(rawDocs)
      ? rawDocs.filter((doc) => doc && doc.isEnable && typeof doc.name === "string")
      : [];

  return {
    ok: true,
    configData,
    warehouses,
    enabledWarehouses,
    docTypes,
    errorMessage: "",
  };
};

export const FIXED_BREAK_DEFAULTS = [
  { startTime: "1:30 PM", endTime: "2:00 PM", reason: "Lunch Break" },
  { startTime: "2:00 PM", endTime: "2:30 PM", reason: "Lunch Break" },
  { startTime: "5:30 PM", endTime: "6:00 PM", reason: "Tea Break" },
];

export const BLOCK_REASONS = [
  "Maintenance",
  "Equipment Error / Equipment Failure",
  "Machine Breakdown",
  "Dock Unavailable",
  "Technical Issue",
  "Electrical Failure",
  "Safety Inspection",
  "Cleaning / Housekeeping",
  "Non-operational Hours",
  "Other",
];

/**
 * Parses a "h:mm AM/PM" or 24-hour "HH:mm" time label into minutes since midnight.
 */
export const parseTimeLabelToMinutes = (timeStr) => {
  if (!timeStr || typeof timeStr !== "string") return null;
  const trimmed = timeStr.trim();

  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    let hour = parseInt(match12[1], 10);
    const minute = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    if (period === "PM" && hour !== 12) hour += 12;
    if (period === "AM" && hour === 12) hour = 0;
    return hour * 60 + minute;
  }

  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (match24) {
    const hour = parseInt(match24[1], 10);
    const minute = parseInt(match24[2], 10);
    if (hour < 0 || hour > 24 || minute < 0 || minute > 59) return null;
    if (hour === 24 && minute !== 0) return null;
    return hour * 60 + minute;
  }

  return null;
};

/**
 * Converts a "h:mm AM/PM" or "HH:mm" string to "HH:mm" for <input type="time">.
 */
export const to24HourInputString = (timeStr) => {
  const mins = parseTimeLabelToMinutes(timeStr);
  if (mins === null) return "";
  const normalized = mins === 1440 ? 0 : mins;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

/**
 * Formats minutes since midnight into "h:mm AM/PM".
 */
export const formatMinutesToLabel = (totalMinutes) => {
  if (totalMinutes === 1440) return "12:00 AM";
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute.toString().padStart(2, "0")} ${period}`;
};

/**
 * Generates 30-minute time slot labels between startMinutes and endMinutes.
 */
export const generateHalfHourTimeOptions = (startMinutes = 0, endMinutes = 23 * 60 + 30) => {
  const options = [];
  for (let m = startMinutes; m <= endMinutes; m += 30) {
    options.push(formatMinutesToLabel(m));
  }
  return options;
};

/**
 * Finds whether a slot starting at `slotTimeStr` overlaps any fixed break or active manual block.
 */
export const findBlockForSlot = (
  slotTimeStr,
  intervalMinutes = 30,
  fixedBreaks = FIXED_BREAK_DEFAULTS,
  manualBlocks = []
) => {
  const slotStart = parseTimeLabelToMinutes(slotTimeStr);
  if (slotStart === null) return null;
  const slotEnd = slotStart + (Number(intervalMinutes) > 0 ? Number(intervalMinutes) : 30);

  if (Array.isArray(fixedBreaks)) {
    for (const brk of fixedBreaks) {
      const brkStart = parseTimeLabelToMinutes(brk?.startTime);
      const brkEnd = parseTimeLabelToMinutes(brk?.endTime);
      if (brkStart !== null && brkEnd !== null && slotStart < brkEnd && slotEnd > brkStart) {
        return {
          blocked: true,
          source: "fixed",
          reason: brk.reason || "Break Time",
          description: `Scheduled ${brk.reason || "Break Time"}`,
          startTime: brk.startTime,
          endTime: brk.endTime,
        };
      }
    }
  }

  if (Array.isArray(manualBlocks)) {
    for (const blk of manualBlocks) {
      if (blk?.status === "Inactive") continue;
      const blkStart = parseTimeLabelToMinutes(blk?.startTime);
      const blkRawEnd = parseTimeLabelToMinutes(blk?.endTime);
      if (blkStart === null || blkRawEnd === null) continue;
      const blkEnd = blkRawEnd === 0 && blkStart >= 0 ? 1440 : blkRawEnd;
      if (slotStart < blkEnd && slotEnd > blkStart) {
        return {
          blocked: true,
          source: "manual",
          reason: blk.reason || "Blocked",
          description: blk.description || "",
          startTime: blk.startTime,
          endTime: blk.endTime,
        };
      }
    }
  }

  return null;
};

export const MINIMUM_ADVANCE_MINUTES = 120;

/**
 * Parses a YYYY-MM-DD date string and h:mm AM/PM (or HH:mm) slot time in IST (+05:30)
 * and checks whether it is at least `minMinutes` ahead of `nowMs`.
 */
export const isSlotAtLeastAdvanceMinutes = (
  dateStr,
  slotTimeStr,
  nowMs = Date.now(),
  minMinutes = MINIMUM_ADVANCE_MINUTES
) => {
  if (!dateStr || typeof dateStr !== "string" || !Number.isFinite(nowMs)) {
    return false;
  }

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!dateMatch) return false;

  const year = parseInt(dateMatch[1], 10);
  const month = parseInt(dateMatch[2], 10);
  const day = parseInt(dateMatch[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  // Reject impossible calendar dates like 2026-02-30 that JS Date would roll forward
  const utcCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    return false;
  }

  const totalMinutes = parseTimeLabelToMinutes(slotTimeStr);
  if (totalMinutes === null || totalMinutes < 0 || totalMinutes >= 1440) {
    return false;
  }

  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  const bookingMs = new Date(`${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}T${hours}:${minutes}:00+05:30`).getTime();

  if (!Number.isFinite(bookingMs)) return false;

  return bookingMs - nowMs >= minMinutes * 60 * 1000;
};

/**
 * Fetches a role-protected DC Completion Report PDF via Authorization header and opens or downloads it.
 */
export const openOrDownloadDCReportPdf = async (
  slotId,
  apiBaseUrl,
  token,
  { download = false, fileName = null } = {}
) => {
  const response = await fetch(
    `${apiBaseUrl}/api/dc-reports/${encodeURIComponent(slotId)}/download${
      download ? "?download=true" : ""
    }`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    let errMsg = "Failed to load DC Completion Report PDF.";
    try {
      const errData = await response.json();
      if (errData?.message) errMsg = errData.message;
    } catch {
      // keep fallback message
    }
    throw new Error(errMsg);
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);

  if (download) {
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fileName || `DC_Report_${slotId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  } else {
    window.open(blobUrl, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
  }
};
