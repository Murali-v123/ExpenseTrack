/**
 * Standardized Date & Timezone Utilities
 * Default timezone: Asia/Kolkata (UTC+05:30)
 */

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

// IST offset in milliseconds: +5 hours and 30 minutes = 19,800,000 ms
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInMonth(year, month) {
  const daysMap = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return daysMap[month - 1];
}

/**
 * Extract calendar parts (year, month 1-12, day, hour, minute, second, ms)
 * in the target timezone using Intl (independent of server OS timezone).
 */
function getZonedDateParts(date, timezone = DEFAULT_TIMEZONE) {
  const d = new Date(date);
  if (isNaN(d.getTime())) {
    throw new Error('Invalid date provided to getZonedDateParts');
  }

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  });

  const parts = {};
  for (const p of fmt.formatToParts(d)) {
    if (p.type !== 'literal') parts[p.type] = parseInt(p.value, 10);
  }

  return {
    year: parts.year,
    month: parts.month, // 1-12
    day: parts.day,
    hour: parts.hour === 24 ? 0 : parts.hour,
    minute: parts.minute,
    second: parts.second,
    ms: d.getMilliseconds(),
  };
}

/**
 * Construct a Date representing the target calendar components in the given timezone.
 */
function zonedPartsToDate({ year, month, day, hour = 0, minute = 0, second = 0, ms = 0 }, timezone = DEFAULT_TIMEZONE) {
  const utcGuessMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  if (timezone === 'Asia/Kolkata') {
    return new Date(utcGuessMs - IST_OFFSET_MS);
  }
  // General offset calculation via Intl
  const probe = new Date(utcGuessMs);
  const zoned = getZonedDateParts(probe, timezone);
  const zonedAsUtc = Date.UTC(zoned.year, zoned.month - 1, zoned.day, zoned.hour, zoned.minute, zoned.second, ms);
  const offsetMs = zonedAsUtc - utcGuessMs;
  return new Date(utcGuessMs - offsetMs);
}

/**
 * Returns UTC Date objects for start and end of a given month in a specific timezone.
 * month: 1 - 12
 */
function getMonthBoundaries(year, month, timezone = DEFAULT_TIMEZONE) {
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);

  if (isNaN(m) || m < 1 || m > 12) {
    throw new Error(`Invalid month: ${month}`);
  }

  const daysInMonth = getDaysInMonth(y, m);

  if (timezone === 'Asia/Kolkata') {
    const startUtcMs = Date.UTC(y, m - 1, 1, 0, 0, 0, 0) - IST_OFFSET_MS;
    const endUtcMs = Date.UTC(y, m - 1, daysInMonth, 23, 59, 59, 999) - IST_OFFSET_MS;

    return {
      startOfMonth: new Date(startUtcMs),
      endOfMonth: new Date(endUtcMs),
      daysInMonth,
    };
  }

  return {
    startOfMonth: zonedPartsToDate({ year: y, month: m, day: 1, hour: 0, minute: 0, second: 0, ms: 0 }, timezone),
    endOfMonth: zonedPartsToDate({ year: y, month: m, day: daysInMonth, hour: 23, minute: 59, second: 59, ms: 999 }, timezone),
    daysInMonth,
  };
}

/**
 * Returns 'YYYY-MM-DD' formatted string in a specific timezone
 */
function getZonedDateString(date, timezone = DEFAULT_TIMEZONE) {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return formatter.format(d);
}

/**
 * Computes next due date for recurring schedules with timezone-safe
 * anchor-day preservation (e.g., Jan 31 -> Feb 28/29 -> Mar 31).
 */
function calculateNextRecurringDate(fromDate, frequency, anchorDay = null, timezone = DEFAULT_TIMEZONE) {
  const base = new Date(fromDate);
  const parts = getZonedDateParts(base, timezone);
  const anchor = anchorDay || parts.day;

  switch (frequency) {
    case 'daily': {
      return new Date(base.getTime() + 24 * 60 * 60 * 1000);
    }

    case 'weekly': {
      return new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000);
    }

    case 'monthly': {
      let targetYear = parts.year;
      let targetMonth = parts.month + 1; // 1-indexed

      if (targetMonth > 12) {
        targetYear += 1;
        targetMonth = 1;
      }

      const daysInTargetMonth = getDaysInMonth(targetYear, targetMonth);
      const actualDay = Math.min(anchor, daysInTargetMonth);

      return zonedPartsToDate(
        {
          year: targetYear,
          month: targetMonth,
          day: actualDay,
          hour: parts.hour,
          minute: parts.minute,
          second: parts.second,
          ms: parts.ms,
        },
        timezone
      );
    }

    case 'yearly': {
      const targetYear = parts.year + 1;
      const targetMonth = parts.month;
      const daysInTarget = getDaysInMonth(targetYear, targetMonth);
      const actualDay = Math.min(anchor, daysInTarget);

      return zonedPartsToDate(
        {
          year: targetYear,
          month: targetMonth,
          day: actualDay,
          hour: parts.hour,
          minute: parts.minute,
          second: parts.second,
          ms: parts.ms,
        },
        timezone
      );
    }

    default:
      return new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000);
  }
}

module.exports = {
  DEFAULT_TIMEZONE,
  isLeapYear,
  getDaysInMonth,
  getZonedDateParts,
  zonedPartsToDate,
  getMonthBoundaries,
  getZonedDateString,
  calculateNextRecurringDate,
};
