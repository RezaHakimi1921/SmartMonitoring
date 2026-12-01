import { describe, expect, it } from 'vitest'
import type { ReportSection } from '../data/types'
import { overallScore } from '../components/ReportSummaryView'
import { summarize } from '../lib/reportSummary'

describe('امتیاز عملکرد کلی', () => {
  it('بیش از ۱۰۰ برنمی‌گردد حتی اگر درصد خام >۱۰۰ باشد (FB-21)', () => {
    const sections: ReportSection[] = [
      {
        featureId: 'subscription',
        title: 'اشتراک',
        metrics: [
          { label: 'درصد اشتراک‌گیری', value: '۱۰۱٫۰٪', tone: 'ok' },
          { label: 'رضایت', value: '۹۸٫۰٪', tone: 'ok' },
        ],
      },
    ]
    const score = overallScore(sections, summarize(sections))
    expect(score).toBeLessThanOrEqual(100)
    expect(score).toBeGreaterThan(0)
  })

  it('نرخ ازدست‌رفته امتیاز را بالا نمی‌برد', () => {
    const withLost: ReportSection[] = [
      {
        featureId: 'balance',
        title: 'تراز',
        metrics: [
          { label: 'نرخ ازدست‌رفته', value: '۹۵٫۰٪', tone: 'bad' },
          { label: 'رضایت', value: '۵۰٫۰٪', tone: 'warn' },
        ],
      },
    ]
    const withoutLost: ReportSection[] = [
      {
        featureId: 'overall',
        title: 'عملکرد',
        metrics: [{ label: 'رضایت', value: '۵۰٫۰٪', tone: 'warn' }],
      },
    ]
    expect(overallScore(withLost, summarize(withLost))).toBe(
      overallScore(withoutLost, summarize(withoutLost)),
    )
  })
})
