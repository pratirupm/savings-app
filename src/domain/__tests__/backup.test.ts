import { describe, expect, it } from 'vitest'
import { createInitialData } from '../seed'
import {
  backupToJson,
  buildImportPreview,
  exportEntriesCsv,
  parseBackupJson,
} from '../schemas'
import { currentMonthKey, todayISO } from '../dates'
import type { Entry } from '../types'

const SPLIT = { needs: 4000, wants: 2000, savings: 4000 }

describe('backup and CSV', () => {
  it('round-trips a valid backup', () => {
    const data = createInitialData(7_500_000, SPLIT)
    const now = new Date().toISOString()
    const entry: Entry = {
      id: 'ent_test',
      type: 'income',
      amountPaise: 7_500_000,
      date: todayISO(),
      categoryId: 'cat_income_salary',
      createdAt: now,
      updatedAt: now,
    }
    data.entries.push(entry)
    const json = backupToJson(data, 'test')
    const parsed = parseBackupJson(json)
    expect(parsed.data.entries).toHaveLength(1)
    expect(parsed.data.entries[0].id).toBe('ent_test')
    expect(parsed.data.plans[currentMonthKey()].expectedIncomePaise).toBe(7_500_000)
  })

  it('rejects a future or malformed backup', () => {
    expect(() => parseBackupJson('{"format":"nope"}')).toThrow()
    const data = createInitialData(7_500_000, SPLIT)
    const json = JSON.parse(backupToJson(data, 'test'))
    json.schemaVersion = 99
    expect(() => parseBackupJson(JSON.stringify(json))).toThrow(/newer version/)
  })

  it('previews losses and exports CSV with formula neutralization', () => {
    const current = createInitialData(7_500_000, SPLIT)
    const incoming = createInitialData(7_500_000, SPLIT)
    const preview = buildImportPreview(current, incoming, new Date().toISOString())
    expect(preview.currentEntries).toBe(0)
    expect(preview.lostEntries).toBe(0)
    const now = new Date().toISOString()
    current.entries.push({
      id: 'ent_formula',
      type: 'expense',
      amountPaise: 1_00,
      date: todayISO(),
      categoryId: 'cat_needs_other',
      note: '=HYPERLINK("https://evil")',
      createdAt: now,
      updatedAt: now,
    })
    const csv = exportEntriesCsv(current.entries, current.categories, current.goals)
    expect(csv).toContain('"\'=HYPERLINK')
    expect(csv).toContain(',1.00,')
    expect(csv.startsWith('\uFEFFDate,')).toBe(true)
  })
})
