import type { FeatureId } from './types'
import type { PeriodKey } from './periods'

/** بخش‌هایی که عددشان واقعاً به بازه وابسته است */
export const PERIOD_SENSITIVE_FEATURES: FeatureId[] = [
  'overall',
  'subscription',
  'survey',
  'credit',
  'creditGeneration',
  'balance',
  'panelCharge',
  'connection',
  'complaints',
]

export function isPeriodSensitive(id: FeatureId) {
  return PERIOD_SENSITIVE_FEATURES.includes(id)
}

export type SectionPeriodState = {
  period: PeriodKey
  from: string
  to: string
}
