/**
 * Fails when a retired price, timeline or offer name is typed into public
 * source instead of being read from data/pricing.ts.
 *
 * Run: pnpm check:pricing
 *
 * Scans the public site source only. data/pricing.ts is the catalog and is
 * not scanned. Tests, the Intel dashboard, Sanity Studio, Analytir and the
 * arcade are out of scope. To allow a deliberate mention (a dated example, a
 * statement about another company), add it to ALLOWED with the reason.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RETIRED_PRICING_RULES as RULES } from './lib/pricing-rules'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const SCAN_DIRS = ['app', 'components', 'data', 'lib/chat', 'lib/schema', 'lib/forms']

const SKIP_PATHS = [
  'data/pricing.ts',
  'data/analytir.ts',
  'app/intel',
  'app/studio',
  'app/analytir',
  'app/play',
  'app/api/cron',
  'components/analytir',
  'components/arcade',
]

const FILE_PATTERN = /\.(ts|tsx|md|mdx|json)$/
const TEST_PATTERN = /\.test\.tsx?$/

/** Deliberate mentions. Match is on file path plus a fragment of the line. */
const ALLOWED: { file: string; fragment: string; reason: string }[] = [
  {
    file: 'app/las-vegas-web-design/LasVegasWebDesignClient.tsx',
    fragment: 'Charges $30k+ for template-tier work',
    reason: 'Describes other providers, not a Vizantir price.',
  },
]

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const rel = relative(ROOT, full)
    if (SKIP_PATHS.some((skip) => rel === skip || rel.startsWith(`${skip}/`))) continue
    const stats = statSync(full)
    if (stats.isDirectory()) {
      walk(full, out)
    } else if (FILE_PATTERN.test(entry) && !TEST_PATTERN.test(entry)) {
      out.push(full)
    }
  }
}

const files: string[] = []
for (const dir of SCAN_DIRS) walk(join(ROOT, dir), files)

let failures = 0
for (const file of files) {
  const rel = relative(ROOT, file)
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      const match = rule.pattern.exec(line)
      if (!match) continue
      if (ALLOWED.some((entry) => entry.file === rel && line.includes(entry.fragment))) continue
      failures += 1
      console.log(`${rel}:${index + 1}  ${rule.name}: "${match[0]}"`)
    }
  })
}

if (failures > 0) {
  console.log(`\n${failures} pricing reference(s) typed outside data/pricing.ts.`)
  process.exit(1)
}
console.log(`ok  ${files.length} files scanned, no retired or typed pricing references.`)
