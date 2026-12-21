import moment from "moment-timezone";

export const APP_TIMEZONE = "Asia/Kolkata";
export const MINIMUM_ADVANCE_MINUTES = 120;

export const DEFAULT_FIXED_BREAKS = [
  { startTime: "1:30 PM", endTime: "2:00 PM", reason: "Lunch Break" },
  { startTime: "2:00 PM", endTime: "2:30 PM", reason: "Lunch Break" },
  { startTime: "5:30 PM", endTime: "6:00 PM", reason: "Tea Break" },
];

export const ALLOWED_BLOCK_REASONS = [
  "Maintenance",
  "Holiday",
  "Emergency",
  "Operational Issue",
  "Equipment Error / Equipment Failure",
  "Equipment Failure",
  "Equipment Error",
  "Machine Breakdown",
  "Machine Failure",
  "Dock Unavailable",
  "Technical Issue",
  "Electrical Failure",
  "Safety Inspection",
  "Cleaning / Housekeeping",
  "Non-operational Hours",
  "Lunch Break",
  "Tea Break",
  "Other",
];

/**
 * Parses a 12-hour ("1:30 PM") or 24-hour ("13:30") time string into minutes since midnight.
 * Returns null if invalid.
 */
export const parseTimeToMinutes = (timeStr) => {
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
 * Formats minutes since midnight into canonical "h:mm AM/PM" format.
 */
export const formatMinutesTo12Hour = (totalMinutes) => {
  if (totalMinutes === 1440) return "12:00 AM";
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute.toString().padStart(2, "0")} ${period}`;
};

/**
 * Checks whether two [start, end) minute intervals overlap.
 */
export const intervalsOverlap = (startA, endA, startB, endB) =>
  startA < endB && endA > startB;

/**
 * Resolves fixed breaks from configuration or falls back to system defaults.
 */
export const getActiveFixedBreaks = (configDoc) => {
  if (Array.isArray(configDoc?.fixedBreaks) && configDoc.fixedBreaks.length > 0) {
    return configDoc.fixedBreaks;
  }
  return DEFAULT_FIXED_BREAKS;
};

/**
 * Validates that a booking date/time (in IST) is valid and at least 120 minutes ahead of `nowMs`.
 */
export const validateMinimumAdvanceBooking = (
  startDate,
  startTime,
  nowMs = Date.now(),
  minimumAdvanceMinutes = MINIMUM_ADVANCE_MINUTES
) => {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(startDate).trim())) {
    return { valid: false, reason: "Invalid booking date format. Expected YYYY-MM-DD." };
  }
  if (!startTime || typeof startTime !== "string") {
    return { valid: false, reason: "Invalid booking time format." };
  }

  const startDateTime = moment.tz(
    `${String(startDate).trim()} ${startTime.trim()}`,
    ["YYYY-MM-DD h:mm A", "YYYY-MM-DD hh:mm A"],
    true,
    APP_TIMEZONE
  );

  if (!startDateTime.isValid()) {
    return { valid: false, reason: "Invalid booking date or time." };
  }

  const bookingTime = startDateTime.valueOf();
  const minimumAdvanceMilliseconds = minimumAdvanceMinutes * 60 * 1000;
  const timeDifference = bookingTime - nowMs;

  if (!Number.isFinite(bookingTime) || timeDifference < minimumAdvanceMilliseconds) {
    return {
      valid: false,
      bookingTime,
      timeDifference,
      startDateTime,
      reason: "Booking must be made at least 2 hours in advance. Please select a later time slot.",
    };
  }

  return {
    valid: true,
    bookingTime,
    timeDifference,
    startDateTime,
  };
};
