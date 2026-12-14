export const DEFAULT_BUSINESS_TIMEZONE = "Asia/Kolkata";

const formatterCache = new Map();

function getPartsFormatter(timeZone) {
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(
      timeZone,
      new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      })
    );
  }
  return formatterCache.get(timeZone);
}

/**
 * Validate whether a string is a supported IANA timezone identifier.
 * @param {string} timeZone
 * @returns {boolean}
 */
export function isValidIanaTimeZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timeZone.trim() });
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate that (year, month, day) represents an actual Gregorian calendar date
 * (rejecting normalized impossible dates such as Feb 31 or non-leap Feb 29).
 */
export function assertValidCalendarDate({ year, month, day }) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    throw new Error(`Invalid calendar date: ${year}-${month}-${day}`);
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(
      `Invalid calendar date: ${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    );
  }
}

function getDatePartsInTimeZone(date, timeZone) {
  const parts = getPartsFormatter(timeZone).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second
  };
}

function getTimeZoneOffsetMs(utcDate, timeZone) {
  const parts = getDatePartsInTimeZone(utcDate, timeZone);
  const localAsUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0
  );
  const utcTruncatedMs = Math.floor(utcDate.getTime() / 1000) * 1000;
  return localAsUtcMs - utcTruncatedMs;
}

function parseCalendarDate(dateInput, timeZone) {
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    const datePrefixMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(trimmed);
    if (datePrefixMatch) {
      const ymd = {
        year: Number(datePrefixMatch[1]),
        month: Number(datePrefixMatch[2]),
        day: Number(datePrefixMatch[3])
      };
      assertValidCalendarDate(ymd);
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return ymd;
      }
    }
  }

  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date input for business timezone conversion");
  }

  const parts = getDatePartsInTimeZone(parsed, timeZone);
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day
  };
}

/**
 * Convert a business-calendar date (YYYY-MM-DD) to the UTC instant of midnight in `timeZone`.
 *
 * DST boundary policy:
 * - Ambiguous midnight (fall-back at 00:00): resolves to the earlier (first) occurrence.
 * - Nonexistent midnight (spring-forward at 00:00 -> 01:00): resolves to the first valid
 *   instant of that calendar day in `timeZone`.
 * - Skipped calendar date (e.g. a full-day international date line jump where the entire
 *   calendar date does not exist in `timeZone`): throws an explicit error rather than
 *   returning an incorrect adjacent day boundary.
 */
function zonedLocalMidnightToUtc({ year, month, day }, timeZone) {
  if (!isValidIanaTimeZone(timeZone)) {
    throw new Error(`Invalid IANA timezone: ${timeZone}`);
  }
  assertValidCalendarDate({ year, month, day });

  const targetUtcGuess = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const firstOffset = getTimeZoneOffsetMs(new Date(targetUtcGuess), timeZone);
  const firstCandidateMs = targetUtcGuess - firstOffset;

  const refinedOffset = getTimeZoneOffsetMs(new Date(firstCandidateMs), timeZone);
  if (refinedOffset === firstOffset) {
    const firstParts = getDatePartsInTimeZone(new Date(firstCandidateMs), timeZone);
    if (firstParts.year === year && firstParts.month === month && firstParts.day === day) {
      return new Date(firstCandidateMs);
    }
  } else {
    const refinedCandidateMs = targetUtcGuess - refinedOffset;
    const refinedParts = getDatePartsInTimeZone(new Date(refinedCandidateMs), timeZone);
    if (refinedParts.year === year && refinedParts.month === month && refinedParts.day === day) {
      return new Date(refinedCandidateMs);
    }

    const firstParts = getDatePartsInTimeZone(new Date(firstCandidateMs), timeZone);
    if (firstParts.year === year && firstParts.month === month && firstParts.day === day) {
      // Nonexistent midnight (e.g. spring-forward at 00:00): firstCandidateMs is the first valid instant of the target day.
      return new Date(firstCandidateMs);
    }
  }

  throw new Error(
    `Calendar date ${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")} does not exist in timezone ${timeZone}`
  );
}

/**
 * Convert a date/date-string to the inclusive UTC start-of-day (00:00:00.000)
 * in the configured business timezone.
 */
export function getBusinessDayStartUtc(dateInput, timeZone = DEFAULT_BUSINESS_TIMEZONE) {
  const { year, month, day } = parseCalendarDate(dateInput, timeZone);
  return zonedLocalMidnightToUtc({ year, month, day }, timeZone);
}

/**
 * Convert a date/date-string to the exclusive UTC end boundary (00:00:00.000 of the next day)
 * in the configured business timezone.
 */
export function getBusinessDayEndExclusiveUtc(dateInput, timeZone = DEFAULT_BUSINESS_TIMEZONE) {
  const { year, month, day } = parseCalendarDate(dateInput, timeZone);
  const nextDayUtc = new Date(Date.UTC(year, month - 1, day + 1));
  return zonedLocalMidnightToUtc(
    {
      year: nextDayUtc.getUTCFullYear(),
      month: nextDayUtc.getUTCMonth() + 1,
      day: nextDayUtc.getUTCDate()
    },
    timeZone
  );
}

/**
 * Resolve UTC attribution bounds [startInclusive, endExclusive) for a CampaignAccount
 * under ANA-02: [targetedAt, min(archivedAt, campaignEndExclusive)) using the configured
 * business timezone for the campaign end boundary.
 */
export function getCampaignAttributionBoundsUtc(
  { targetedAt, archivedAt = null, endDate },
  timeZone = DEFAULT_BUSINESS_TIMEZONE
) {
  const startInclusive = targetedAt ? new Date(targetedAt) : null;
  const campaignEndExclusive = endDate ? getBusinessDayEndExclusiveUtc(endDate, timeZone) : null;
  const archivedEndExclusive = archivedAt ? new Date(archivedAt) : null;

  let endExclusive = campaignEndExclusive;
  if (campaignEndExclusive && archivedEndExclusive) {
    endExclusive =
      archivedEndExclusive.getTime() < campaignEndExclusive.getTime()
        ? archivedEndExclusive
        : campaignEndExclusive;
  } else if (archivedEndExclusive) {
    endExclusive = archivedEndExclusive;
  }

  return {
    startInclusive,
    endExclusive
  };
}
