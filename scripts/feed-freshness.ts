/**
 * Decides whether the committed GTFS snapshot has expired.
 *
 * The zip's retrieval date is informational. A feed passes when its
 * `feed_end_date` is today or later, however long ago it was downloaded.
 * An end date before today fails. The build script's separate 30-day lead
 * time is not applied here.
 */
const END_DATE = /^\d{8}$/

export type FeedDates = {
  /** `feed_end_date` as YYYYMMDD, the form stored on feed-info.json. */
  end?: string
  /** Retrieval date, YYYY-MM-DD. Recorded for display; not a gate. */
  builtAt?: string
}

export type FreshnessResult =
  | { ok: true; validThrough: string; retrievedAt?: string }
  | { ok: false; message: string }

export function checkFeedFreshness(
  feed: FeedDates,
  today: string
): FreshnessResult {
  const { end } = feed
  if (!end) {
    return {
      ok: false,
      message: "feed-info.json has no end date — run bun run gtfs:build",
    }
  }

  if (!END_DATE.test(end)) {
    return {
      ok: false,
      message: `feed-info.json has an unreadable end date: ${end}`,
    }
  }

  const validThrough = `${end.slice(0, 4)}-${end.slice(4, 6)}-${end.slice(6, 8)}`
  if (Number.isNaN(Date.parse(`${validThrough}T00:00:00Z`))) {
    return {
      ok: false,
      message: `feed-info.json has an unreadable end date: ${end}`,
    }
  }

  if (validThrough < today) {
    return {
      ok: false,
      message: `The GTFS feed expired on ${validThrough} (feed_end_date ${end}).`,
    }
  }

  return {
    ok: true,
    validThrough,
    retrievedAt: feed.builtAt || undefined,
  }
}
