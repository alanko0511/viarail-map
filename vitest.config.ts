import { existsSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import type { Plugin } from "vite"
import { defineConfig } from "vitest/config"

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const GTFS_BARREL = fromRoot("./src/data/gtfs.ts")
const LIVE_TABLES = fromRoot("./src/data/gtfs/")
const PINNED_TABLES = fromRoot("./src/server/__tests__/fixtures/gtfs/")

/**
 * Feeds the schedule tables pinned alongside the tracker captures to
 * src/data/gtfs.ts in place of the live generated ones.
 *
 * The captures under src/server/__tests__/fixtures/ are moments in time, and
 * their expected stop times only hold against the schedule VIA was running
 * then. Without this, every refresh of data/gtfs/viarail.zip would break them.
 *
 * Only the barrel's own imports are redirected, so the barrel's types and
 * lookup maps stay under test, production builds never see this, and a test
 * that means to inspect the live feed can still import a table by path.
 */
function pinTestSchedule(): Plugin {
  return {
    name: "pin-test-schedule",
    enforce: "pre",
    resolveId(source, importer) {
      if (importer !== GTFS_BARREL) return null
      const live = resolve(dirname(importer), source)
      if (!live.startsWith(LIVE_TABLES)) return null
      const pinned = resolve(PINNED_TABLES, relative(LIVE_TABLES, live))
      if (!existsSync(pinned)) {
        throw new Error(
          `src/data/gtfs.ts imports ${source}, which has no pinned test copy ` +
            `in ${relative(fromRoot("./"), PINNED_TABLES)}. Copy it from ` +
            `the commit the tracker captures were taken against.`
        )
      }
      return pinned
    },
  }
}

export default defineConfig({
  plugins: [pinTestSchedule()],
  resolve: {
    alias: [
      {
        find: /^@\//,
        replacement: fileURLToPath(new URL("./src/", import.meta.url)),
      },
    ],
  },
  test: {
    // Node by default: every pipeline test is pure logic and pays nothing for
    // a DOM. Component tests opt into jsdom with a per-file docblock.
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.ts"],
  },
})
