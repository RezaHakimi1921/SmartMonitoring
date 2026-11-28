import type { FeatureId, ReportSection } from '../data/types'

export type SectionSnapshot = {
  id: string
  branchId: number
  featureId: FeatureId
  savedAt: string
  periodLabel: string
  from: string
  to: string
  section: ReportSection
}

const STORAGE_KEY = 'didban.sectionSnapshots.v1'
const MAX_PER_SLOT = 5

type Store = { items: SectionSnapshot[] }

function readStore(): Store {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { items: [] }
    const parsed = JSON.parse(raw) as Store
    return { items: Array.isArray(parsed.items) ? parsed.items : [] }
  } catch {
    return { items: [] }
  }
}

function writeStore(store: Store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
}

function slotKey(branchId: number, featureId: FeatureId) {
  return `${branchId}:${featureId}`
}

export function listSectionSnapshots(
  branchId: number,
  featureId: FeatureId,
): SectionSnapshot[] {
  const key = slotKey(branchId, featureId)
  return readStore()
    .items.filter(
      (i) => `${i.branchId}:${i.featureId}` === key,
    )
    .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
}

export function latestSectionSnapshot(
  branchId: number,
  featureId: FeatureId,
): SectionSnapshot | undefined {
  return listSectionSnapshots(branchId, featureId)[0]
}

export function saveSectionSnapshot(input: {
  branchId: number
  featureId: FeatureId
  periodLabel: string
  from: string
  to: string
  section: ReportSection
}): SectionSnapshot {
  const store = readStore()
  const next: SectionSnapshot = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    branchId: input.branchId,
    featureId: input.featureId,
    savedAt: new Date().toISOString(),
    periodLabel: input.periodLabel,
    from: input.from,
    to: input.to,
    section: input.section,
  }
  const key = slotKey(input.branchId, input.featureId)
  const others = store.items.filter(
    (i) => `${i.branchId}:${i.featureId}` !== key,
  )
  const same = store.items
    .filter((i) => `${i.branchId}:${i.featureId}` === key)
    .filter((i) => i.periodLabel !== next.periodLabel || i.from !== next.from || i.to !== next.to)
  const merged = [next, ...same].slice(0, MAX_PER_SLOT)
  writeStore({ items: [...others, ...merged] })
  return next
}

export function removeSectionSnapshot(id: string) {
  const store = readStore()
  writeStore({ items: store.items.filter((i) => i.id !== id) })
}

export function clearSectionSnapshots(branchId: number, featureId: FeatureId) {
  const key = slotKey(branchId, featureId)
  const store = readStore()
  writeStore({
    items: store.items.filter((i) => `${i.branchId}:${i.featureId}` !== key),
  })
}
