/**
 * Fails when the committed GTFS feed has expired.
 *
 * VIA's schedule stays valid for months, so a zip retrieved long ago is
 * fine. This turns expiry into a CI failure: once `end` in the generated
 * feed-info.json (the feed's `feed_end_date`) is before today, the check
 * goes red until someone downloads a new zip and reruns `bun run gtfs:build`.
 * `builtAt` is when that zip was retrieved and is only logged.
 *
 * The build script separately refuses a feed that expires within 30 days.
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
}

const today = new Date().toISOString().slice(0, 10)
const result = checkFeedFreshness(feed, today)

if (!result.ok) {
  console.error(
    `\n  ${result.message}\n` +
      `  Download a newer feed from https://www.viarail.ca/en/developer-resources\n` +
      `  to data/gtfs/viarail.zip, then run: bun run gtfs:build\n`
  )
  process.exit(1)
}

const retrieved = result.retrievedAt ? `, retrieved ${result.retrievedAt}` : ""
console.log(
  `gtfs-freshness: feed valid through ${result.validThrough}${retrieved}`
)
