/**
 * Roll back the Sanity pricing edits from a backup folder.
 *
 * Dry run (default):  pnpm sanity:pricing-restore backups/pricing-2027-apply-<timestamp>
 * Write:              pnpm sanity:pricing-restore backups/pricing-2027-apply-<timestamp> --apply
 *
 * The folder is the one `pnpm sanity:pricing-edits --apply` printed when it
 * ran. It holds each document exactly as it was just before the edits.
 *
 * - The dry run lists each document in the folder and whether the live copy
 *   differs from the backup. It writes nothing.
 * - --apply puts every document back as it was, in one transaction. Either
 *   all of them are restored or none are.
 * - A restore replaces the whole document. Anything edited in Studio after
 *   the pricing edits were applied is lost for these documents, so run the
 *   dry run first and read the list.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createClient } from '@sanity/client'
import { config as loadEnv } from 'dotenv'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const API_VERSION = '2025-12-05'

type Doc = { _id: string; _type: string; _rev?: string; _updatedAt?: string } & Record<string, unknown>

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value || !value.trim()) {
    console.error(`Missing required environment variable: ${name}`)
    process.exit(1)
  }
  return value.trim()
}

/** The document without the fields Sanity manages, for comparing content. */
function content(doc: Doc): string {
  const { _rev, _updatedAt, ...rest } = doc
  void _rev
  void _updatedAt
  return JSON.stringify(rest)
}

async function main() {
  const args = process.argv.slice(2)
  const apply = args.includes('--apply')
  const folderArg = args.find((arg) => !arg.startsWith('--'))
  if (!folderArg) {
    console.error('Name the backup folder, for example: backups/pricing-2027-apply-2027-01-05T18-00-00-000Z')
    process.exit(1)
  }
  const folder = isAbsolute(folderArg) ? folderArg : join(ROOT, folderArg)
  if (!existsSync(folder)) {
    console.error(`Folder not found: ${folderArg}`)
    process.exit(1)
  }

  const backups = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')) as Doc)
    .filter((doc) => typeof doc._id === 'string' && typeof doc._type === 'string')
  if (backups.length === 0) {
    console.error('No documents in that folder.')
    process.exit(1)
  }

  loadEnv({ path: join(ROOT, '.env.local'), quiet: true })
  const client = createClient({
    projectId: requireEnv('NEXT_PUBLIC_SANITY_PROJECT_ID'),
    dataset: requireEnv('NEXT_PUBLIC_SANITY_DATASET'),
    token: requireEnv('SANITY_API_WRITE_TOKEN'),
    apiVersion: API_VERSION,
    useCdn: false,
    perspective: 'raw',
  })

  const live = await client.fetch<Doc[]>(`*[_id in $ids]`, { ids: backups.map((doc) => doc._id) })
  const liveById = new Map(live.map((doc) => [doc._id, doc]))

  console.log(apply ? 'RESTORE' : 'DRY RUN')
  console.log('')

  const toRestore: Doc[] = []
  for (const backup of backups) {
    const current = liveById.get(backup._id)
    const name = `${backup._type}  ${backup._id}`
    if (!current) {
      console.log(`  missing live, would be recreated   ${name}`)
      toRestore.push(backup)
    } else if (content(current) === content(backup)) {
      console.log(`  already matches the backup         ${name}`)
    } else {
      console.log(`  differs, would be restored         ${name}   (live last changed ${current._updatedAt ?? 'unknown'})`)
      toRestore.push(backup)
    }
  }

  console.log('')
  console.log(`${toRestore.length} of ${backups.length} documents differ from the backup.`)

  if (!apply) {
    console.log('Dry run. Nothing written to Sanity.')
    return
  }
  if (toRestore.length === 0) {
    console.log('Nothing to restore.')
    return
  }

  const transaction = client.transaction()
  for (const doc of toRestore) {
    const { _rev, _updatedAt, ...rest } = doc
    void _rev
    void _updatedAt
    transaction.createOrReplace(rest as Doc)
  }
  await transaction.commit()
  console.log(`Restored ${toRestore.length} documents in one transaction.`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  console.error('Nothing was written if this failed before or during the transaction.')
  process.exit(1)
})
