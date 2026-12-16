/**
 * Fails when the committed GTFS feed has expired.
 *
 * VIA's schedule stays valid for months, so a zip retrieved long ago is
 * fine. This turns expiry into a CI failure: once `end` in the generated
 * feed-info.json (the feed's `feed_end_date`) is before today in the feed's
 * `timeZone` (its `agency_timezone`), the check goes red until someone
 * downloads a new zip and reruns `bun run gtfs:build`. The feed is valid
 * through the whole of its last day. `builtAt` is when that zip was
 * retrieved and is only logged.
 *
 * Run with: bun run gtfs:check-freshness
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { checkFeedFreshness } from "./feed-freshness"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const FEED_INFO = join(ROOT, "src/data/gtfs/feed-info.json")

const feed = JSON.parse(readFileSync(FEED_INFO, "utf8")) as {
  end?: string
  builtAt?: string
  timeZone?: string
}

const result = checkFeedFreshness(feed, {
  now: new Date(),
  timeZone: feed.timeZone,
})

if (!result.ok) {
  console.error(
    `\n  ${result.message}\n` +
      `  Download a newer feed from https://www.viarail.ca/en/developer-resources\n` +
      `  to data/gtfs/viarail.zip, then run: bun run gtfs:build\n`
  )
  process.exit(1)
}

if (result.warning) console.warn(`gtfs-freshness: ${result.warning}`)

const retrieved = result.retrievedAt ? `, retrieved ${result.retrievedAt}` : ""
console.log(
  `gtfs-freshness: feed valid through ${result.validThrough}${retrieved}`
)
