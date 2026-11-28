/**
 * Standardized Date & Timezone Utilities (Phase 5 & Addendum 4)
 * Default timezone: Asia/Kolkata (UTC+05:30)
 */

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

// IST offset in milliseconds: +5 hours and 30 minutes = 19,800,000 ms
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * Returns whether a year is a leap year
 */
function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns number of days in a given month of a given year
 * month: 1 - 12
 */
function getDaysInMonth(year, month) {
  const daysMap = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return daysMap[month - 1];
}

/**
 * Returns UTC Date objects for start and end of a given month in a specific timezone.
 * month: 1 - 12
 * Handles Asia/Kolkata exact timezone boundaries.
 */
function getMonthBoundaries(year, month, timezone = DEFAULT_TIMEZONE) {
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);

  if (isNaN(m) || m < 1 || m > 12) {
    throw new Error(`Invalid month: ${month}`);
  }

  const daysInMonth = getDaysInMonth(y, m);

  if (timezone === 'Asia/Kolkata') {
    // 00:00:00.000 IST on 1st of month
    // UTC time is IST - 5h30m
    const startUtcMs = Date.UTC(y, m - 1, 1, 0, 0, 0, 0) - IST_OFFSET_MS;
    // 23:59:59.999 IST on last day of month
    const endUtcMs = Date.UTC(y, m - 1, daysInMonth, 23, 59, 59, 999) - IST_OFFSET_MS;

    return {
      startOfMonth: new Date(startUtcMs),
      endOfMonth: new Date(endUtcMs),
      daysInMonth,
    };
  }

  // Fallback for general UTC
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m - 1, daysInMonth, 23, 59, 59, 999));
  return { startOfMonth: start, endOfMonth: end, daysInMonth };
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

  return formatter.format(d); // Returns 'YYYY-MM-DD'
}

/**
 * Computes next due date for recurring schedules with anchor-day preservation (Phase 5.4)
 * If scheduled on Jan 31:
 * - Feb -> Feb 28 (or 29 in leap year)
 * - March -> March 31 (retains anchorDay = 31!)
 */
function calculateNextRecurringDate(fromDate, frequency, anchorDay = null) {
  const base = new Date(fromDate);
  const anchor = anchorDay || base.getDate();

  switch (frequency) {
    case 'daily': {
      const next = new Date(base);
      next.setDate(next.getDate() + 1);
      return next;
    }

    case 'weekly': {
      const next = new Date(base);
      next.setDate(next.getDate() + 7);
      return next;
    }

    case 'monthly': {
      let targetYear = base.getFullYear();
      let targetMonth = base.getMonth() + 1; // 0-indexed month + 1

      if (targetMonth > 11) {
        targetYear += 1;
        targetMonth = 0;
      }

      const daysInTargetMonth = getDaysInMonth(targetYear, targetMonth + 1);
      const actualDay = Math.min(anchor, daysInTargetMonth);

      const next = new Date(base);
      next.setFullYear(targetYear, targetMonth, actualDay);
      return next;
    }

    case 'yearly': {
      const targetYear = base.getFullYear() + 1;
      const targetMonth = base.getMonth();
      const daysInTarget = getDaysInMonth(targetYear, targetMonth + 1);
      const actualDay = Math.min(anchor, daysInTarget);

      const next = new Date(base);
      next.setFullYear(targetYear, targetMonth, actualDay);
      return next;
    }

    default:
      return new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000);
  }
}

module.exports = {
  DEFAULT_TIMEZONE,
  isLeapYear,
  getDaysInMonth,
  getMonthBoundaries,
  getZonedDateString,
  calculateNextRecurringDate,
};
