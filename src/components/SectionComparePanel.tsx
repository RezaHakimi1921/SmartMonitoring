import type { ReportSection } from '../data/types'
import type { SectionSnapshot } from '../lib/sectionSnapshots'
import { formatJalaliLong, gregorianToJalali, toFaDigits } from '../lib/jalali'
import styles from './SectionComparePanel.module.css'

function savedWhen(iso: string) {
  try {
    const d = new Date(iso)
    return formatJalaliLong(gregorianToJalali(d))
  } catch {
    return iso
  }
}

export function SectionComparePanel({
  current,
  snapshots,
  onRemove,
  onClear,
}: {
  current: ReportSection
  snapshots: SectionSnapshot[]
  onRemove: (id: string) => void
  onClear: () => void
}) {
  if (!snapshots.length) return null
  const latest = snapshots[0]
  const curMap = new Map(current.metrics.map((m) => [m.label, m.value]))
  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <strong>مقایسه با ذخیرهٔ قبلی</strong>
        <button type="button" className={styles.clear} onClick={onClear}>
          پاک کردن ذخیره‌ها
        </button>
      </div>
      <div className={styles.sub}>
        ذخیره: {latest.periodLabel} · ثبت {savedWhen(latest.savedAt)}
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>شاخص</th>
            <th>الان</th>
            <th>ذخیره‌شده</th>
          </tr>
        </thead>
        <tbody>
          {latest.section.metrics.map((m) => (
            <tr key={m.label}>
              <td>{m.label}</td>
              <td>{curMap.get(m.label) ?? '—'}</td>
              <td>{m.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {snapshots.length > 1 ? (
        <div className={styles.list}>
          <span className={styles.listLabel}>
            {toFaDigits(snapshots.length)} ذخیره برای این بخش
          </span>
          {snapshots.map((s) => (
            <div key={s.id} className={styles.row}>
              <span>
                {s.periodLabel} · {savedWhen(s.savedAt)}
              </span>
              <button type="button" className={styles.clear} onClick={() => onRemove(s.id)}>
                حذف
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
