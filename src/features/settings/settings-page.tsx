import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronRight,
  Database,
  Download,
  HardDrive,
  LockKeyhole,
  MonitorDown,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
  WifiOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from '@/components/primitives/category-icon'
import { useAppStore } from '@/store/use-app-store'
import { useSelectedMonth } from '@/hooks/use-selected-month'
import { listSnapshots, removeSnapshot, type SnapshotRecord } from '@/store/db'
import { planForMonth } from '@/domain/budget'
import { allocateTargets, bpsToPercentages, percentagesToBps, isSplitValid } from '@/domain/allocation'
import {
  backupToJson,
  buildImportPreview,
  exportEntriesCsv,
  parseBackupJson,
  type ImportPreview,
} from '@/domain/schemas'
import { formatINR, formatPercent, paiseToInputValue, parseRupeeInput } from '@/domain/money'
import { formatBytes, downloadText, todayFileStamp } from '@/lib/download'
import { APP_VERSION } from '@/lib/app'
import {
  checkForServiceWorkerUpdate,
  getCanInstall,
  isStandalone,
  promptInstall,
  subscribeInstallPrompt,
} from '@/lib/pwa'
import type { CategoryKind } from '@/domain/types'
import { cn } from '@/lib/utils'

type SnapshotMeta = Omit<SnapshotRecord, 'data'> & { sizeHint: number }

function SettingsCard({
  title,
  description,
  children,
  action,
  className,
}: {
  title: string
  description?: string
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('rounded-xl border border-border/80 bg-card p-5 sm:p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-medium">{title}</h2>
          {description ? (
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

export function SettingsPage() {
  const { month } = useSelectedMonth()
  const data = useAppStore((state) => state.data)
  const meta = useAppStore((state) => state.meta)
  const lastExport = useAppStore((state) => state.lastExport)
  const storage = useAppStore((state) => state.storage)
  const refreshStorage = useAppStore((state) => state.refreshStorage)
  const requestPersistence = useAppStore((state) => state.requestPersistence)
  const markExported = useAppStore((state) => state.markExported)
  const importData = useAppStore((state) => state.importData)
  const restoreSnapshot = useAppStore((state) => state.restoreSnapshot)
  const reset = useAppStore((state) => state.reset)
  const updateDefaultPlan = useAppStore((state) => state.updateDefaultPlan)
  const addCategory = useAppStore((state) => state.addCategory)
  const updateCategory = useAppStore((state) => state.updateCategory)
  const archiveCategory = useAppStore((state) => state.archiveCategory)
  const unarchiveCategory = useAppStore((state) => state.unarchiveCategory)
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([])
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [importConfirm, setImportConfirm] = useState('')
  const [importing, setImporting] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<SnapshotMeta | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetConfirm, setResetConfirm] = useState('')
  const [categoryDialog, setCategoryDialog] = useState(false)
  const [installHelpOpen, setInstallHelpOpen] = useState(false)
  const [installed, setInstalled] = useState(() => isStandalone())
  const canInstall = useSyncExternalStore(subscribeInstallPrompt, getCanInstall, () => false)
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const defaultPlan = data?.settings.defaultPlan
  const fallbackPlan = data ? planForMonth(data, month) : null
  const planSeed = defaultPlan ?? fallbackPlan?.plan ?? null
  const [defaultIncome, setDefaultIncome] = useState(planSeed ? paiseToInputValue(planSeed.expectedIncomePaise) : '')
  const [defaultSplit, setDefaultSplit] = useState(() => bpsToPercentages(planSeed?.splitBps ?? { needs: 4000, wants: 2000, savings: 4000 }))
  const [defaultError, setDefaultError] = useState<string | null>(null)

  useEffect(() => {
    setDefaultIncome(planSeed ? paiseToInputValue(planSeed.expectedIncomePaise) : '')
    setDefaultSplit(bpsToPercentages(planSeed?.splitBps ?? { needs: 4000, wants: 2000, savings: 4000 }))
    // Only reset when the underlying default identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultPlan?.expectedIncomePaise, defaultPlan?.splitBps.savings, defaultPlan?.splitBps.needs, defaultPlan?.splitBps.wants])

  useEffect(() => {
    void loadSnapshots()
    void refreshStorage()
    const media = window.matchMedia('(display-mode: standalone)')
    const update = () => setInstalled(isStandalone())
    update()
    media.addEventListener('change', update)
    window.addEventListener('appinstalled', update)
    return () => {
      media.removeEventListener('change', update)
      window.removeEventListener('appinstalled', update)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshStorage])

  if (!data) return null
  const currentData = data

  const defaultIncomePaise = parseRupeeInput(defaultIncome)
  const defaultSplitBps = percentagesToBps(defaultSplit.needs, defaultSplit.wants, defaultSplit.savings)
  const defaultSplitOk = isSplitValid(defaultSplitBps)
  const defaultTotal = defaultSplit.needs + defaultSplit.wants + defaultSplit.savings

  async function loadSnapshots() {
    try {
      setSnapshots(await listSnapshots())
    } catch {
      setSnapshots([])
    }
  }

  async function exportJson() {
    const text = backupToJson(currentData, APP_VERSION)
    downloadText(`bachat-backup-${todayFileStamp()}.json`, text)
    await markExported()
    toast.success('Backup downloaded', { description: 'Keep this file outside this browser.' })
  }

  function exportCsv() {
    const text = exportEntriesCsv(currentData.entries, currentData.categories, currentData.goals)
    downloadText(`bachat-entries-${todayFileStamp()}.csv`, text, 'text/csv')
    toast.success('CSV downloaded', { description: 'For spreadsheets, not for restoring Bachat.' })
  }

  async function chooseFile(file: File | undefined) {
    setImportError(null)
    setPreview(null)
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseBackupJson(text)
      setPreview(buildImportPreview(currentData, parsed.data, parsed.exportedAt))
      setImportConfirm('')
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not read this backup.')
    }
  }

  async function confirmImport() {
    if (!preview) return
    setImporting(true)
    try {
      await importData(preview.incoming)
      toast.success('Backup imported', { description: 'Your previous data is still available as a snapshot.' })
      setPreview(null)
      setImportConfirm('')
      await loadSnapshots()
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Import failed. Nothing was changed.')
    } finally {
      setImporting(false)
    }
  }

  async function confirmRestore() {
    if (!restoreTarget?.id) return
    try {
      await restoreSnapshot(restoreTarget.id)
      toast.success('Snapshot restored')
      setRestoreTarget(null)
      await loadSnapshots()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not restore snapshot.')
    }
  }

  async function confirmReset() {
    if (resetConfirm !== 'DELETE') return
    try {
      await reset()
      setResetOpen(false)
      setResetConfirm('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not reset data.')
    }
  }

  function saveDefault() {
    if (!defaultIncomePaise) { setDefaultError('Enter a planned monthly income.'); return }
    if (!defaultSplitOk) { setDefaultError('The split must total 100%.'); return }
    updateDefaultPlan(defaultIncomePaise, defaultSplitBps)
    setDefaultError(null)
    toast.success('Default plan saved', { description: 'New months will start from this plan.' })
  }

  const categoriesByKind = (['income', 'needs', 'wants', 'savings'] as CategoryKind[]).map((kind) => ({
    kind,
    label: kind === 'income' ? 'Income' : kind === 'needs' ? 'Needs' : kind === 'wants' ? 'Wants' : 'Savings',
    items: data.categories.filter((category) => category.kind === kind),
  }))

  const storagePercent = storage && storage.quota > 0 ? Math.min(100, (storage.usage / storage.quota) * 100) : 0

  return (
    <div>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" />
            Local and private
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">Settings</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Defaults, categories, backups, and the app itself.
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        <SettingsCard
          title="Default plan for new months"
          description="This seeds months you have not planned yet. Existing and frozen months are untouched."
          action={<Badge variant="secondary" className="text-[11px] font-normal text-muted-foreground">{defaultPlan ? 'Saved default' : 'Using current month'}</Badge>}
        >
          <div className="grid gap-4 sm:grid-cols-[1.1fr_1.5fr]">
            <div className="space-y-2">
              <Label htmlFor="settings-default-income">Planned monthly income</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                <Input id="settings-default-income" value={defaultIncome} onChange={(event) => { setDefaultIncome(event.target.value); setDefaultError(null) }} inputMode="decimal" placeholder="e.g. 75,000" className="h-10 pl-7 font-data" />
              </div>
              <p className="text-[11px] text-muted-foreground">Any amount. New months use the same split.</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Split</Label>
                <span className={cn('text-[11px]', defaultSplitOk ? 'text-muted-foreground' : 'text-destructive')}>Total {formatPercent(defaultTotal / 100)}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['needs', 'wants', 'savings'] as const).map((key) => (
                  <div key={key} className="space-y-1">
                    <span className="block text-[11px] capitalize text-muted-foreground">{key}</span>
                    <div className="relative">
                    <Input type="number" min={0} max={100} value={defaultSplit[key]} onChange={(event) => { const value = event.target.value === '' ? 0 : Number(event.target.value); setDefaultSplit((current) => ({ ...current, [key]: Math.max(0, Math.min(100, value)) })); setDefaultError(null) }} className="h-10 pr-6 font-data text-sm" aria-label={`Default ${key} percentage`} />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">%</span>
                    </div>
                  </div>
                ))}
              </div>
              {defaultIncomePaise && defaultSplitOk ? (
                <p className="text-[11px] text-muted-foreground">
                  Saves {formatINR(allocateTargets(defaultIncomePaise, defaultSplitBps).savingsPaise, { whole: true })}/month.
                </p>
              ) : null}
            </div>
          </div>
          {defaultError ? <p role="alert" className="mt-3 text-xs text-destructive">{defaultError}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button onClick={saveDefault} disabled={!defaultIncomePaise || !defaultSplitOk}>Save default</Button>
            <Button asChild variant="ghost" size="sm" className="text-muted-foreground"><Link to={`/plan?tab=budget&m=${month}`}>Edit this month instead <ChevronRight className="size-3.5" /></Link></Button>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Categories"
          description="Archive hides a category from new entries; history stays intact."
          action={<Button size="sm" onClick={() => { setEditingCategoryId(null); setCategoryDialog(true) }}><Plus className="size-3.5" /> Add</Button>}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {categoriesByKind.map((group) => (
              <div key={group.kind}>
                <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{group.label}</div>
                <div className="divide-y divide-border/60 rounded-lg border border-border/70">
                  {group.items.map((category) => (
                    <div key={category.id} className="flex items-center gap-2 px-2.5 py-2">
                      <CategoryIcon name={category.icon} className="size-3.5 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-xs">{category.name}</span>
                      {category.archived ? <Badge variant="secondary" className="text-[11px]">Archived</Badge> : null}
                      <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" onClick={() => { setEditingCategoryId(category.id); setCategoryDialog(true) }} aria-label={`Edit ${category.name}`}><PencilIcon /></Button>
                      {!category.archived ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground"
                          onClick={() => {
                            const used = data.recurringRules.some(
                              (rule) => rule.active && rule.categoryId === category.id,
                            )
                            if (used) {
                              toast.error('Pause or change the recurring items that use this category first.')
                              return
                            }
                            archiveCategory(category.id)
                            toast.success(`${category.name} archived`)
                          }}
                          aria-label={`Archive ${category.name}`}
                        >
                          <Archive className="size-3" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px] text-muted-foreground"
                          onClick={() => {
                            unarchiveCategory(category.id)
                            toast.success(`${category.name} restored`)
                          }}
                        >
                          Restore
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SettingsCard>

        <SettingsCard
          title="Data and backups"
          description="IndexedDB keeps your data in this browser. It can be cleared by the browser or by you; a downloaded backup is the only durable copy."
          action={<Badge variant="secondary" className="text-[11px] font-normal text-muted-foreground">v{APP_VERSION}</Badge>}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border/70 bg-background/25 p-3">
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Database className="size-3.5" /> Local database</div>
              <p className="mt-1 font-data text-sm">{storage ? formatBytes(storage.usage) : 'Unknown'} <span className="text-[11px] text-muted-foreground">used</span></p>
              <Progress value={storagePercent} className="mt-2 h-1" aria-label="Browser storage used" />
              <p className="mt-1.5 text-[11px] text-muted-foreground">{storage?.persisted ? 'Persistent storage granted' : 'Storage is best-effort'}</p>
              <Button variant="ghost" size="sm" className="mt-2 h-7 px-0 text-[11px] text-muted-foreground" onClick={() => void requestPersistence()}>Request persistence</Button>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/25 p-3">
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Download className="size-3.5" /> Last export</div>
              <p className="mt-1 font-data text-sm">{lastExport ? new Date(lastExport.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never'}</p>
              <p className="mt-1.5 text-[11px] text-muted-foreground">Revision {meta?.revision ?? 0}</p>
              <Button size="sm" variant="secondary" className="mt-2 h-7 text-[11px]" onClick={() => void exportJson()}>Download JSON</Button>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/25 p-3">
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><ShieldCheck className="size-3.5" /> Snapshots</div>
              <p className="mt-1 font-data text-sm">{snapshots.length} <span className="text-[11px] text-muted-foreground">browser-only</span></p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">They survive a bad import, not clearing site data.</p>
              <Button variant="ghost" size="sm" className="mt-2 h-7 px-0 text-[11px] text-muted-foreground" onClick={() => void loadSnapshots()}><RefreshCw className="size-3" /> Refresh</Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => void exportJson()}><Download className="size-4" /> Download JSON backup</Button>
            <Button variant="outline" onClick={exportCsv}><Download className="size-4" /> Export CSV</Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload className="size-4" /> Import backup</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { void chooseFile(event.target.files?.[0]); event.currentTarget.value = '' }} aria-label="Choose Bachat JSON backup" />
          </div>
          {importError ? <p role="alert" className="mt-3 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">{importError}</p> : null}

          <Separator className="my-5" />

          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium">Recovery snapshots</h3>
              <span className="text-[11px] text-muted-foreground">Latest two</span>
            </div>
            {snapshots.length === 0 ? (
              <p className="mt-2 text-[11px] text-muted-foreground">No snapshots yet. One is created before each import, reset, or restore.</p>
            ) : (
              <div className="mt-2 divide-y divide-border/60 rounded-lg border border-border/70">
                {snapshots.map((snapshot) => (
                  <div key={snapshot.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs capitalize">{snapshot.reason.replace('pre-', 'before ')}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(snapshot.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {formatBytes(snapshot.sizeHint)}</p>
                    </div>
                    <Button variant="secondary" size="sm" className="h-7 text-[11px]" onClick={() => setRestoreTarget(snapshot)}>Restore</Button>
                    <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" onClick={async () => { if (snapshot.id) { await removeSnapshot(snapshot.id); await loadSnapshots() } }} aria-label="Delete snapshot"><TrashIcon /></Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Separator className="my-5" />

          <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <div className="flex-1">
                <p className="text-xs font-medium text-destructive">Reset all data</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">A pre-reset snapshot is saved in this browser first, then onboarding starts again. Download a backup before proceeding.</p>
                <Button variant="destructive" size="sm" className="mt-2 h-7 text-[11px]" onClick={() => { setResetConfirm(''); setResetOpen(true) }}>Reset Bachat</Button>
              </div>
            </div>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Install and offline"
          description="Bachat is a PWA. Install it for a standalone window and offline access."
        >
          <div className="flex flex-wrap items-center gap-2">
            {installed ? (
              <span className="flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[11px] text-primary"><Check className="size-3.5" /> Bachat is installed</span>
            ) : canInstall ? (
              <Button
                variant="secondary"
                onClick={async () => {
                  const outcome = await promptInstall()
                  if (outcome === 'accepted') toast.success('Installing Bachat')
                  if (outcome === 'unavailable') setInstallHelpOpen(true)
                }}
              >
                <MonitorDown className="size-4" /> Install Bachat
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setInstallHelpOpen(true)}>
                <MonitorDown className="size-4" /> How to install
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={async () => { const checked = await checkForServiceWorkerUpdate(); toast(checked ? 'Checked for updates' : 'Update checks are available in the installed app', { description: checked ? 'A reload prompt appears when a new build is ready.' : 'The service worker is disabled in local dev.' }) }}>
              <RefreshCw className="size-3.5" /> Check for updates
            </Button>
            <span className="text-[11px] text-muted-foreground">
              On iPhone: Share → Add to Home Screen.
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
            <WifiOff className="size-3.5" />
            After the first load, your ledger works offline. Updates prompt in Settings and via a toast.
          </div>
        </SettingsCard>

        <SettingsCard
          title="Privacy"
          description="Bachat has no account, server, analytics, or third-party requests."
        >
          <div className="space-y-2 text-[11px] leading-relaxed text-muted-foreground">
            <p className="flex items-start gap-2"><LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-primary" /> Data is stored locally in IndexedDB and is not encrypted. Anyone using this browser profile can read it.</p>
            <p className="flex items-start gap-2"><HardDrive className="mt-0.5 size-3.5 shrink-0 text-primary" /> The browser may evict storage. Export JSON regularly; snapshots live in the same browser and are not backups.</p>
            <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" /> GitHub Pages project sites on the same account share an origin. If you add a custom domain later, export before moving.</p>
            <p className="text-[11px] text-muted-foreground">Built for personal use. No account recovery, PIN, or cloud sync.</p>
          </div>
        </SettingsCard>
      </div>

      <ImportDialog
        open={Boolean(preview)}
        onOpenChange={(open) => { if (!open) { setPreview(null); setImportConfirm('') } }}
        preview={preview}
        confirm={importConfirm}
        onConfirmChange={setImportConfirm}
        onConfirm={() => void confirmImport()}
        onDownloadCurrent={() => void exportJson()}
        importing={importing}
        error={importError}
      />

      <Dialog open={Boolean(restoreTarget)} onOpenChange={(open) => !open && setRestoreTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore this snapshot?</DialogTitle>
            <DialogDescription>
              This replaces the current data with the snapshot from {restoreTarget ? new Date(restoreTarget.createdAt).toLocaleString('en-IN') : ''}. A pre-restore snapshot is saved first.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRestoreTarget(null)}>Cancel</Button>
            <Button onClick={() => void confirmRestore()}>Restore snapshot</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset all data?</DialogTitle>
            <DialogDescription>
              This removes plans, entries, recurring templates, and goals from this browser. A pre-reset snapshot is saved. Type DELETE to continue.
            </DialogDescription>
          </DialogHeader>
          <Input value={resetConfirm} onChange={(event) => setResetConfirm(event.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm reset" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={resetConfirm !== 'DELETE'} onClick={() => void confirmReset()}>Reset everything</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={installHelpOpen} onOpenChange={setInstallHelpOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Install Bachat</DialogTitle>
            <DialogDescription>Install for a standalone window and offline access.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-[11px] leading-relaxed text-muted-foreground">
            <p><span className="font-medium text-foreground">Android / desktop Chrome:</span> open the browser menu and choose “Install app” or “Add to Home screen”.</p>
            <p><span className="font-medium text-foreground">iPhone / iPad Safari:</span> tap Share, then “Add to Home Screen”.</p>
            <p>The install option appears after the first visit. Notifications are not used.</p>
          </div>
          <DialogFooter><Button onClick={() => setInstallHelpOpen(false)}>Got it</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <CategoryDialog
        open={categoryDialog}
        onOpenChange={setCategoryDialog}
        categoryId={editingCategoryId}
        onSave={(name, kind, icon) => {
          if (editingCategoryId) {
            updateCategory(editingCategoryId, { name, icon })
            toast.success('Category updated')
          } else {
            addCategory(name, kind, icon)
            toast.success('Category added')
          }
          setCategoryDialog(false)
        }}
      />
    </div>
  )
}

function ImportDialog({
  open,
  onOpenChange,
  preview,
  confirm,
  onConfirmChange,
  onConfirm,
  onDownloadCurrent,
  importing,
  error,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  preview: ImportPreview | null
  confirm: string
  onConfirmChange: (value: string) => void
  onConfirm: () => void
  onDownloadCurrent: () => void
  importing: boolean
  error: string | null
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Replace all data with this backup?</DialogTitle>
          <DialogDescription>
            This is a full replacement, not a merge. Review the loss summary before continuing.
          </DialogDescription>
        </DialogHeader>
        {preview ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                ['Entries', preview.incomingEntries],
                ['Current', preview.currentEntries],
                ['Lost', preview.lostEntries],
              ].map(([label, value]) => (
                <div key={label as string} className="rounded-lg border border-border/70 bg-background/30 p-3">
                  <div className="text-[11px] text-muted-foreground">{label as string}</div>
                  <div className="mt-0.5 font-data text-lg">{value as number}</div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-warning/25 bg-warning/5 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <p className="font-medium text-warning">What changes</p>
              <p className="mt-1">Backup range: {preview.incomingDateRange ?? 'no entries'} · exported {new Date(preview.exportedAt).toLocaleString('en-IN')}.</p>
              <p className="mt-1">Current-only records: {preview.lostEntries} entries, {preview.lostRules} recurring templates, {preview.lostGoals} goals, {preview.lostCategories} categories, {preview.lostPlans} month plans. They will be removed from the live document, but a pre-import snapshot stays in this browser.</p>
              <p className="mt-1">Categories: {preview.currentCategories} → {preview.incomingCategories}. Settings and the default plan are also replaced.</p>
            </div>
            <Button variant="outline" size="sm" onClick={onDownloadCurrent}>
              <Download className="size-3.5" /> Download current backup first
            </Button>
            <div className="space-y-1.5">
              <Label htmlFor="import-confirm">Type REPLACE to confirm</Label>
              <Input id="import-confirm" value={confirm} onChange={(event) => onConfirmChange(event.target.value)} placeholder="REPLACE" autoComplete="off" />
            </div>
            {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="destructive" disabled={!preview || confirm !== 'REPLACE' || importing} onClick={onConfirm}>
            {importing ? 'Replacing…' : 'Replace all data'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CategoryDialog({
  open,
  onOpenChange,
  categoryId,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryId: string | null
  onSave: (name: string, kind: CategoryKind, icon: string) => void
}) {
  const data = useAppStore((state) => state.data)
  const existing = data?.categories.find((category) => category.id === categoryId)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<CategoryKind>('needs')
  const [icon, setIcon] = useState('CircleEllipsis')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName(existing?.name ?? '')
    setKind(existing?.kind ?? 'needs')
    setIcon(existing?.icon ?? 'CircleEllipsis')
    setError(null)
  }, [open, existing])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{existing ? 'Edit category' : 'New category'}</DialogTitle>
          <DialogDescription>Category types cannot be changed after creation.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="category-name">Name</Label>
            <Input id="category-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Insurance" />
          </div>
          {!existing ? (
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={kind} onValueChange={(value) => setKind(value as CategoryKind)}>
                <SelectTrigger className="w-full" aria-label="Category type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="needs">Needs</SelectItem>
                  <SelectItem value="wants">Wants</SelectItem>
                  <SelectItem value="savings">Savings</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label>Icon</Label>
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-8">
              {CATEGORY_ICON_OPTIONS.map((option) => (
                <button key={option} type="button" onClick={() => setIcon(option)} className={cn('flex size-8 items-center justify-center rounded-md border text-muted-foreground', icon === option ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border/60 hover:bg-muted/50')} aria-label={option} aria-pressed={icon === option}>
                  <CategoryIcon name={option} className="size-3.5" />
                </button>
              ))}
            </div>
          </div>
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            onClick={() => {
              if (!name.trim()) { setError('Name the category.'); return }
              onSave(name, kind, icon)
            }}
          >
            {existing ? 'Save changes' : 'Add category'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PencilIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
}

function TrashIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" /></svg>
}
