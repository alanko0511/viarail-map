import { describe, expect, it } from "vitest"

import { checkFeedFreshness } from "../feed-freshness"

const TODAY = "2026-12-15"

describe("checkFeedFreshness", () => {
  it("passes a feed retrieved long ago when it has not expired", () => {
    const result = checkFeedFreshness(
      { end: "20270303", builtAt: "2024-01-01" },
      TODAY
    )

    expect(result.ok).toBe(true)
  })

  it("fails a feed whose end date is before today", () => {
    const result = checkFeedFreshness(
      { end: "20261214", builtAt: TODAY },
      TODAY
    )

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/expired/i)
  })

  it("passes a feed whose end date is today", () => {
    const result = checkFeedFreshness(
      { end: "20261215", builtAt: "2020-06-01" },
      TODAY
    )

    expect(result.ok).toBe(true)
  })

  it("passes a feed that is still valid today even when it expires within 30 days", () => {
    const result = checkFeedFreshness(
      { end: "20261220", builtAt: "2026-01-01" },
      TODAY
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
    const result = checkFeedFreshness({ end }, TODAY)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/not a real calendar date/i)
  })

  it("accepts February 29th in a leap year", () => {
    expect(checkFeedFreshness({ end: "20280229" }, TODAY).ok).toBe(true)
  })
})
