import { beforeEach, describe, expect, it } from 'vitest'
import { createInitialData } from '@/domain/seed'
import {
  clearLastExport,
  closeDb,
  commitDocument,
  DB_NAME,
  getLastExport,
  listSnapshots,
  loadDocument,
  markExported,
  replaceDocument,
  seedDocument,
} from '../db'

const SPLIT = { needs: 4000, wants: 2000, savings: 4000 }

async function resetDb() {
  await closeDb()
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => resolve()
  })
}

function metaOf(doc: Awaited<ReturnType<typeof seedDocument>>) {
  return {
    docId: doc.docId,
    revision: doc.revision,
    schemaVersion: doc.schemaVersion,
    savedAt: doc.savedAt,
  }
}

describe('IndexedDB document protocol', () => {
  beforeEach(async () => {
    await resetDb()
  })

  it('seeds a document and commits a revision', async () => {
    const data = createInitialData(7_500_000, SPLIT)
    const seeded = await seedDocument(data)
    expect(seeded.revision).toBe(1)
    const loaded = await loadDocument()
    expect(loaded?.data.settings.defaultPlan?.expectedIncomePaise).toBe(7_500_000)
    const committed = await commitDocument(
      { ...data, entries: data.entries },
      metaOf(seeded),
    )
    expect(committed.revision).toBe(2)
  })

  it('rejects a stale revision instead of overwriting', async () => {
    const data = createInitialData(7_500_000, SPLIT)
    const seeded = await seedDocument(data)
    const base = metaOf(seeded)
    await commitDocument(data, base)
    await expect(commitDocument(data, base)).rejects.toThrow(/newer data/i)
  })

  it('replaces atomically and keeps a snapshot', async () => {
    const data = createInitialData(7_500_000, SPLIT)
    const seeded = await seedDocument(data)
    const replacement = createInitialData(10_000_000, SPLIT)
    const result = await replaceDocument(replacement, 'pre-import', metaOf(seeded))
    expect(result.doc.revision).toBe(1)
    expect(result.doc.docId).not.toBe(seeded.docId)
    expect(result.snapshotId).not.toBeNull()
    const snapshots = await listSnapshots()
    expect(snapshots.length).toBe(1)
    expect(snapshots[0].reason).toBe('pre-import')
    const loaded = await loadDocument()
    expect(loaded?.docId).toBe(result.doc.docId)
    expect(loaded?.data.settings.defaultPlan?.expectedIncomePaise).toBe(10_000_000)
  })

  it('stores and clears last export metadata', async () => {
    const data = createInitialData(7_500_000, SPLIT)
    const seeded = await seedDocument(data)
    await markExported(seeded.revision)
    expect((await getLastExport())?.revision).toBe(1)
    await clearLastExport()
    expect(await getLastExport()).toBeNull()
  })
})
