import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { AppData } from '@/domain/types'
import { SCHEMA_VERSION } from '@/domain/types'

export const DB_NAME = 'bachat'
export const DB_VERSION = 1

export type DocMeta = {
  docId: string
  schemaVersion: number
  revision: number
  savedAt: string
}

export type StoredDoc = DocMeta & {
  id: 'current'
  data: AppData
}

export type SnapshotReason = 'pre-import' | 'pre-reset' | 'pre-restore' | 'corrupt'

export type SnapshotRecord = {
  id?: number
  createdAt: string
  reason: SnapshotReason
  schemaVersion: number
  revision: number
  docId: string
  data: AppData
}

export type LastExport = {
  at: string
  revision: number
}

interface BachatDB extends DBSchema {
  app: {
    key: string
    value: StoredDoc
  }
  snapshots: {
    key: number
    value: SnapshotRecord
  }
  meta: {
    key: string
    value: LastExport | unknown
  }
}

let dbPromise: Promise<IDBPDatabase<BachatDB>> | null = null
let onVersionChange: (() => void) | null = null

export function setVersionChangeHandler(handler: () => void) {
  onVersionChange = handler
}

export class CommitConflictError extends Error {
  constructor(message = 'The data changed in another tab.') {
    super(message)
    this.name = 'CommitConflictError'
  }
}

export class DocumentMissingError extends Error {
  constructor() {
    super('No local Bachat document exists.')
    this.name = 'DocumentMissingError'
  }
}

function createDoc(data: AppData, docId = crypto.randomUUID(), revision = 1): StoredDoc {
  return {
    id: 'current',
    docId,
    schemaVersion: SCHEMA_VERSION,
    revision,
    savedAt: new Date().toISOString(),
    data,
  }
}

export function getDb(): Promise<IDBPDatabase<BachatDB>> {
  if (!dbPromise) {
    dbPromise = openDB<BachatDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('app')) {
          db.createObjectStore('app')
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true })
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta')
        }
      },
      blocked() {
        onVersionChange?.()
      },
      blocking() {
        onVersionChange?.()
      },
      terminated() {
        dbPromise = null
      },
    })
  }
  return dbPromise
}

export async function closeDb(): Promise<void> {
  if (!dbPromise) return
  const db = await dbPromise.catch(() => null)
  db?.close()
  dbPromise = null
}

export async function loadDocument(): Promise<StoredDoc | null> {
  const db = await getDb()
  return (await db.get('app', 'current')) ?? null
}

export async function seedDocument(data: AppData): Promise<StoredDoc> {
  const db = await getDb()
  const tx = db.transaction('app', 'readwrite')
  const existing = await tx.store.get('current')
  if (existing) {
    await tx.done
    throw new Error('A Bachat document already exists.')
  }
  const doc = createDoc(data)
  await tx.store.add(doc, 'current')
  await tx.done
  return doc
}

/**
 * Single-writer CAS commit. The caller must pass the metadata that was current
 * when the change was built. IndexedDB serializes overlapping readwrite
 * transactions, so a stale tab cannot overwrite a newer revision.
 */
export async function commitDocument(
  data: AppData,
  base: DocMeta,
): Promise<StoredDoc> {
  const db = await getDb()
  const tx = db.transaction('app', 'readwrite')
  const current = await tx.store.get('current')
  if (!current) {
    void tx.done.catch(() => {})
    tx.abort()
    throw new DocumentMissingError()
  }
  if (current.docId !== base.docId) {
    void tx.done.catch(() => {})
    tx.abort()
    throw new CommitConflictError('This document was replaced in another tab.')
  }
  if (current.revision !== base.revision) {
    void tx.done.catch(() => {})
    tx.abort()
    throw new CommitConflictError('Newer data exists in another tab.')
  }
  if (current.schemaVersion !== SCHEMA_VERSION) {
    void tx.done.catch(() => {})
    tx.abort()
    throw new CommitConflictError('This document uses a different schema version.')
  }

  const next: StoredDoc = {
    id: 'current',
    docId: current.docId,
    schemaVersion: SCHEMA_VERSION,
    revision: current.revision + 1,
    savedAt: new Date().toISOString(),
    data: structuredClone(data),
  }
  await tx.store.put(next, 'current')
  await tx.done
  return next
}

/**
 * Destructive replace used by import, reset, and restore. It snapshots the
 * current document in the same transaction and assigns a new docId so stale
 * tabs cannot pass CAS with an old revision.
 */
export async function replaceDocument(
  data: AppData,
  reason: SnapshotReason,
  base: DocMeta,
): Promise<{ doc: StoredDoc; snapshotId: number | null }> {
  const db = await getDb()
  const tx = db.transaction(['app', 'snapshots', 'meta'], 'readwrite')
  const appStore = tx.objectStore('app')
  const snapshotStore = tx.objectStore('snapshots')
  const current = await appStore.get('current')

  if (current) {
    if (current.docId !== base.docId || current.revision !== base.revision) {
      void tx.done.catch(() => {})
      tx.abort()
      throw new CommitConflictError('Newer data exists in another tab.')
    }
    const snapshots = await snapshotStore.getAll()
    const sorted = snapshots
      .filter((snapshot) => typeof snapshot.id === 'number')
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    while (sorted.length >= 2) {
      const oldest = sorted.shift()
      if (oldest?.id !== undefined) await snapshotStore.delete(oldest.id)
    }
    const snapshot: SnapshotRecord = {
      createdAt: new Date().toISOString(),
      reason,
      schemaVersion: current.schemaVersion,
      revision: current.revision,
      docId: current.docId,
      data: structuredClone(current.data),
    }
    const snapshotId = (await snapshotStore.add(snapshot)) as number
    const next = createDoc(structuredClone(data), crypto.randomUUID(), 1)
    await appStore.put(next, 'current')
    await tx.done
    return { doc: next, snapshotId }
  }

  const next = createDoc(structuredClone(data), crypto.randomUUID(), 1)
  await appStore.put(next, 'current')
  await tx.done
  return { doc: next, snapshotId: null }
}

export async function listSnapshots(): Promise<
  Array<Omit<SnapshotRecord, 'data'> & { sizeHint: number }>
> {
  const db = await getDb()
  const snapshots = await db.getAll('snapshots')
  return snapshots
    .map(({ data, ...rest }) => ({
      ...rest,
      sizeHint: JSON.stringify(data).length,
    }))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}

export async function getSnapshot(id: number): Promise<SnapshotRecord | null> {
  const db = await getDb()
  return (await db.get('snapshots', id)) ?? null
}

export async function removeSnapshot(id: number): Promise<void> {
  const db = await getDb()
  await db.delete('snapshots', id)
}

export async function markExported(revision: number): Promise<LastExport> {
  const db = await getDb()
  const value: LastExport = { at: new Date().toISOString(), revision }
  await db.put('meta', value, 'lastExport')
  return value
}

export async function clearLastExport(): Promise<void> {
  const db = await getDb()
  await db.delete('meta', 'lastExport')
}

export async function getLastExport(): Promise<LastExport | null> {
  const db = await getDb()
  const value = await db.get('meta', 'lastExport')
  if (!value || typeof value !== 'object' || !('at' in value) || !('revision' in value)) {
    return null
  }
  return value as LastExport
}

export async function getStorageEstimate(): Promise<{
  usage: number
  quota: number
  persisted: boolean
} | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null
  const estimate = await navigator.storage.estimate()
  let persisted = false
  if (navigator.storage.persisted) {
    persisted = await navigator.storage.persisted()
  }
  return {
    usage: estimate.usage ?? 0,
    quota: estimate.quota ?? 0,
    persisted,
  }
}

export async function requestPersistence(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  return navigator.storage.persist()
}
