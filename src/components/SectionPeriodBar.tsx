import { PERIOD_OPTIONS, type PeriodKey } from '../data/periods'
import { JalaliRangePicker } from './JalaliRangePicker'
import { toFaDigits } from '../lib/jalali'
import styles from './SectionPeriodBar.module.css'

export function SectionPeriodBar({
  rangeLabel,
  period,
  from,
  to,
  periodSensitive,
  onPeriodChange,
  onCustomChange,
  onSave,
  onResetToGlobal,
  isOverride,
  saveDisabled,
}: {
  rangeLabel: string
  period: PeriodKey
  from: string
  to: string
  periodSensitive: boolean
  onPeriodChange: (key: PeriodKey) => void
  onCustomChange: (from: string, to: string) => void
  onSave: () => void
  onResetToGlobal: () => void
  isOverride: boolean
  saveDisabled?: boolean
}) {
  return (
    <div className={styles.bar}>
      <div className={styles.meta}>
        <span className={styles.range}>{rangeLabel}</span>
        {!periodSensitive ? (
          <span className={styles.note}>وضعیت لحظه‌ای · بازه روی عدد اثر ندارد</span>
        ) : null}
        {isOverride ? (
          <button type="button" className={styles.linkBtn} onClick={onResetToGlobal}>
            بازگشت به بازهٔ کل گزارش
          </button>
        ) : (
          <span className={styles.note}>بازهٔ این بخش (قابل تغییر)</span>
        )}
      </div>
      <div className={styles.chips}>
        {PERIOD_OPTIONS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={period === p.id ? styles.chipOn : styles.chip}
            aria-pressed={period === p.id}
            onClick={() => onPeriodChange(p.id)}
          >
            {p.label.replace(' اخیر', '')}
          </button>
        ))}
        <button
          type="button"
          className={styles.saveBtn}
          disabled={saveDisabled}
          onClick={onSave}
          title="ذخیرهٔ همین اعداد برای مقایسه بعدی"
        >
          ذخیره برای مقایسه
        </button>
      </div>
      {period === 'custom' ? (
        <div className={styles.custom}>
          <JalaliRangePicker from={from} to={to} onChange={onCustomChange} />
          <span className={styles.note}>
            از {toFaDigits(from || '—')} تا {toFaDigits(to || '—')}
          </span>
        </div>
      ) : null}
    </div>
  )
}
