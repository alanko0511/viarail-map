/**
 * Decides whether the committed GTFS snapshot has expired.
 *
 * The zip's retrieval date is informational. A feed passes when its
 * `feed_end_date` is today or later, however long ago it was downloaded.
 * An end date before today fails. "Today" is the calendar date in the feed's
 * `agency_timezone`, so a feed stays valid through the whole of its last day.
 *
 * Both `gtfs:check-freshness` and `gtfs:build` use this, so neither fails
 * before the feed has actually expired. Inside the last
 * `EXPIRY_WARNING_DAYS` the result carries a warning but still passes.
 */
const FEED_DATE = /^(\d{4})(\d{2})(\d{2})$/

/**
 * Reads a GTFS date (YYYYMMDD) as YYYY-MM-DD.
 *
 * Throws on anything that is not a real calendar date. `Date.parse` and
 * `Date.UTC` both roll 2026-02-31 over to March 3rd, which would quietly
 * extend a feed's validity, so the parts are checked against each other.
 */
export function parseFeedDate(value: string): string {
  const match = FEED_DATE.exec(value)
  if (!match) {
    throw new Error(`${value} is not a GTFS date (expected YYYYMMDD)`)
  }
  const [, year, month, day] = match.map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`${value} is not a real calendar date`)
  }
  return `${match[1]}-${match[2]}-${match[3]}`
}

/** VIA's own zone, used when a feed does not state `agency_timezone`. */
export const DEFAULT_TIME_ZONE = "America/Toronto"

/** The calendar date at `now` in `timeZone`, as YYYY-MM-DD. */
export function dateIn(now: Date, timeZone: string): string {
  // Assembled from parts: the order and separators of a formatted date are
  // locale data, which differs between ICU builds.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value
  return `${part("year")}-${part("month")}-${part("day")}`
}

/** Warn, without failing, when fewer than this many days are left. */
export const EXPIRY_WARNING_DAYS = 30

const DAY_MS = 86_400_000

/** Whole days from one YYYY-MM-DD date to another. */
function daysBetween(from: string, to: string): number {
  return (
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS
  )
}

export type FeedClock = {
  now: Date
  /** The feed's `agency_timezone`. Missing or empty means Toronto. */
  timeZone?: string
}

export type FeedDates = {
  /** `feed_end_date` as YYYYMMDD, as in feed_info.txt and feed-info.json. */
  end?: string
  /** Retrieval date, YYYY-MM-DD. Recorded for display; not a gate. */
  builtAt?: string
}

export type FreshnessResult =
  | {
      ok: true
      validThrough: string
      /** Days after today the feed is still valid; 0 on its last day. */
      daysLeft: number
      /** Set when fewer than EXPIRY_WARNING_DAYS are left. */
      warning?: string
      retrievedAt?: string
    }
  | { ok: false; message: string }

export function checkFeedFreshness(
  feed: FeedDates,
  clock: FeedClock
): FreshnessResult {
  const timeZone = clock.timeZone || DEFAULT_TIME_ZONE
  let today: string
  try {
    today = dateIn(clock.now, timeZone)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return {
      ok: false,
      message: `The GTFS feed's agency_timezone "${timeZone}" is not a timezone this runtime recognises.`,
    }
  }
  const { end } = feed
  if (!end) {
    return {
      ok: false,
      message: "The GTFS feed has no feed_end_date.",
    }
  }

  let validThrough: string
  try {
    validThrough = parseFeedDate(end)
  } catch (error) {
    return {
      ok: false,
      message: `The GTFS feed's feed_end_date is unreadable: ${(error as Error).message}.`,
    }
  }

  if (validThrough < today) {
    return {
      ok: false,
      message: `The GTFS feed expired on ${validThrough} (feed_end_date ${end}).`,
    }
  }

  const daysLeft = daysBetween(today, validThrough)
  let warning: string | undefined
  if (daysLeft === 0) {
    warning = `Today is the GTFS feed's last day (${validThrough}).`
  } else if (daysLeft < EXPIRY_WARNING_DAYS) {
    warning = `The GTFS feed expires in ${daysLeft} days (${validThrough}).`
  }

  return {
    ok: true,
    validThrough,
    daysLeft,
    warning,
    retrievedAt: feed.builtAt || undefined,
  }
}
