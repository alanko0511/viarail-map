import { afterEach, describe, expect, it, vi } from "vitest"

import { checkFeedFreshness } from "../feed-freshness"

const TODAY = "2026-12-15"
/** Noon in Toronto on TODAY. */
const NOW = { now: new Date("2026-12-15T17:00:00Z") }

describe("checkFeedFreshness", () => {
  it("passes a feed retrieved long ago when it has not expired", () => {
    const result = checkFeedFreshness(
      { end: "20270303", builtAt: "2024-01-01" },
      NOW
    )

    expect(result.ok).toBe(true)
  })

  it("fails a feed whose end date is before today", () => {
    const result = checkFeedFreshness({ end: "20261214", builtAt: TODAY }, NOW)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/expired/i)
  })

  it("passes a feed whose end date is today", () => {
    const result = checkFeedFreshness(
      { end: "20261215", builtAt: "2020-06-01" },
      NOW
    )

    expect(result.ok).toBe(true)
  })

  it("passes a feed that is still valid today even when it expires within 30 days", () => {
    const result = checkFeedFreshness(
      { end: "20261220", builtAt: "2026-01-01" },
      NOW
    )

    expect(result.ok).toBe(true)
  })
})

describe("impossible feed end dates", () => {
  it.each([
    ["20260231", "February 31st"],
    ["20270231", "a future February 31st"],
    ["20261301", "month 13"],
    ["20260229", "February 29th outside a leap year"],
  ])("rejects %s (%s) instead of rolling it over", (end) => {
    const result = checkFeedFreshness({ end }, NOW)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/not a real calendar date/i)
  })

  it("accepts February 29th in a leap year", () => {
    expect(checkFeedFreshness({ end: "20280229" }, NOW).ok).toBe(true)
  })
})

describe("the feed's last day, in the agency's timezone", () => {
  // 2026-12-16T04:00Z is 23:00 on December 15th in Toronto (UTC-5).
  const lastEvening = new Date("2026-12-16T04:00:00Z")

  it("is still valid at 23:00 Toronto on feed_end_date, when UTC has moved on", () => {
    const result = checkFeedFreshness(
      { end: "20261215" },
      { now: lastEvening, timeZone: "America/Toronto" }
    )

    expect(result.ok).toBe(true)
  })

  it("has expired once the day after feed_end_date begins in Toronto", () => {
    // 00:30 on December 16th in Toronto.
    const result = checkFeedFreshness(
      { end: "20261215" },
      { now: new Date("2026-12-16T05:30:00Z"), timeZone: "America/Toronto" }
    )

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/expired on 2026-12-15/)
  })

  it("falls back to Toronto when the feed has no agency_timezone", () => {
    const result = checkFeedFreshness({ end: "20261215" }, { now: lastEvening })

    expect(result.ok).toBe(true)
  })
})

describe("a feed close to expiry", () => {
  it("passes with a warning when 10 days are left", () => {
    const result = checkFeedFreshness({ end: "20261225" }, NOW)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.daysLeft).toBe(10)
      expect(result.warning).toMatch(/expires in 10 days \(2026-12-25\)/)
    }
  })

  it("warns on the last day, at 23:00 Toronto, while still passing", () => {
    const result = checkFeedFreshness(
      { end: "20261215" },
      { now: new Date("2026-12-16T04:00:00Z"), timeZone: "America/Toronto" }
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.daysLeft).toBe(0)
      expect(result.warning).toMatch(/last day/)
    }
  })

  it("does not warn with 30 days left", () => {
    const result = checkFeedFreshness({ end: "20270114" }, NOW)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.daysLeft).toBe(30)
      expect(result.warning).toBeUndefined()
    }
  })

  it("warns with 29 days left", () => {
    const result = checkFeedFreshness({ end: "20270113" }, NOW)

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.warning).toMatch(/expires in 29 days/)
  })
})

describe("an agency_timezone the runtime does not recognise", () => {
  it("fails with a message naming the zone instead of throwing", () => {
    const result = checkFeedFreshness(
      { end: "20270303" },
      { now: NOW.now, timeZone: "America/Nowhere" }
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toMatch(/agency_timezone/)
      expect(result.message).toContain("America/Nowhere")
    }
  })

  it("falls back to Toronto for an empty agency_timezone", () => {
    const result = checkFeedFreshness(
      { end: "20261215" },
      { now: new Date("2026-12-16T04:00:00Z"), timeZone: "" }
    )

    expect(result.ok).toBe(true)
  })
})

describe("a runtime whose locale data lacks en-CA", () => {
  // Small-ICU builds fall back to en-US, which formats dates as 12/15/2026.
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function stubLocaleFallback() {
    const Real = Intl.DateTimeFormat
    vi.stubGlobal("Intl", {
      ...Intl,
      DateTimeFormat: function (
        _locale?: string | Array<string>,
        options?: Intl.DateTimeFormatOptions
      ) {
        return new Real("en-US", options)
      },
    })
  }

  it("still fails an expired feed", () => {
    stubLocaleFallback()

    const result = checkFeedFreshness({ end: "20261214" }, NOW)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/expired on 2026-12-14/)
  })

  it("still counts the days left", () => {
    stubLocaleFallback()

    const result = checkFeedFreshness({ end: "20261225" }, NOW)

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.daysLeft).toBe(10)
  })
})
