import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DidbanIcon } from '../components/didbanIcons'
import { DidbanToast } from '../components/DidbanToast'
import { FeedbackComposeModal } from '../components/FeedbackComposeModal'
import { FeedbackImageModal } from '../components/FeedbackImageModal'
import {
  feedbackImageUrl,
  fetchFeedback,
  fetchFeedbackItem,
  kindLabelFa,
  patchFeedbackStatus,
  postFeedbackComment,
  statusLabelFa,
  type FeedbackItem,
  type FeedbackKind,
  type FeedbackStatus,
} from '../lib/feedbackApi'
import { isStaff, useAuth } from '../lib/authContext'
import { faWhen, truncateText } from '../lib/feedbackUi'
import { toFaDigits } from '../lib/jalali'
import styles from './FeedbackInbox.module.css'

const STATUS_ORDER: FeedbackStatus[] = [
  'open',
  'in_progress',
  'done',
  'wontfix',
]

const PAGE_SIZE = 8

type StatusBucket = 'all' | 'reviewing' | 'done'

function inStatusBucket(item: FeedbackItem, bucket: StatusBucket) {
  if (bucket === 'all') return true
  if (bucket === 'reviewing') {
    return item.status === 'open' || item.status === 'in_progress'
  }
  return item.status === 'done' || item.status === 'wontfix'
}

function statusChipClass(s: FeedbackStatus) {
  if (s === 'open') return styles.statusInfo
  if (s === 'in_progress') return styles.statusWarn
  if (s === 'done') return styles.statusOk
  return styles.statusNeutral
}

function initialOf(name: string) {
  const t = name.trim()
  return t ? t.slice(0, 1) : '?'
}

function displayStatus(s: FeedbackStatus) {
  if (s === 'open') return 'جدید'
  return statusLabelFa(s)
}

export function FeedbackPage() {
  const { id: routeId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const staff = isStaff(user?.role)

  const [items, setItems] = useState<FeedbackItem[]>([])
  const [active, setActive] = useState<FeedbackItem | null>(null)
  const [kind, setKind] = useState<FeedbackKind | ''>('')
  const [statusBucket, setStatusBucket] = useState<StatusBucket>('all')
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [statusMenuOpen, setStatusMenuOpen] = useState(false)
  const [composeMode, setComposeMode] = useState<'create' | 'edit' | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const statusMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const flag = searchParams.get('compose')
    if (flag === 'new') setComposeMode('create')
    else if (flag === 'edit') setComposeMode('edit')
  }, [searchParams])

  const clearComposeParam = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('compose')
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  const openCompose = (mode: 'create' | 'edit') => {
    setComposeMode(mode)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('compose', mode === 'create' ? 'new' : 'edit')
        return next
      },
      { replace: true },
    )
  }

  const closeCompose = () => {
    setComposeMode(null)
    clearComposeParam()
  }

  const notify = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  const reloadList = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await fetchFeedback(kind ? { kind } : {})
      setItems(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'خطا در دریافت پیشنهادات')
    } finally {
      setLoading(false)
    }
  }, [kind])

  useEffect(() => {
    void reloadList()
  }, [reloadList])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return items.filter((item) => {
      if (!inStatusBucket(item, statusBucket)) return false
      if (!needle) return true
      const hay = [
        item.title,
        item.body,
        item.displayName,
        item.metricLabel,
        kindLabelFa(item.kind),
        displayStatus(item.status),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(needle)
    })
  }, [items, q, statusBucket])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, safePage])

  useEffect(() => {
    setPage(1)
  }, [statusBucket, kind, q])

  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount])

  const selectId = useMemo(() => {
    if (routeId && filtered.some((item) => item.id === routeId)) return routeId
    return pageItems[0]?.id || filtered[0]?.id || undefined
  }, [routeId, filtered, pageItems])

  useEffect(() => {
    if (!routeId || !selectId || routeId === selectId) return
    navigate(`/feedback/${selectId}`, { replace: true })
  }, [routeId, selectId, navigate])

  useEffect(() => {
    if (!selectId) {
      setActive(null)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    void fetchFeedbackItem(selectId)
      .then((it) => {
        if (!cancelled) setActive(it)
      })
      .catch((e) => {
        if (!cancelled) {
          setActive(null)
          setError(e instanceof Error ? e.message : 'خطا در جزئیات')
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectId])

  useEffect(() => {
    if (!statusMenuOpen) return
    const onDoc = (ev: MouseEvent) => {
      if (!statusMenuRef.current?.contains(ev.target as Node)) {
        setStatusMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [statusMenuOpen])

  const stats = useMemo(() => {
    const all = items.length
    const reviewing = items.filter(
      (x) => x.status === 'in_progress' || x.status === 'open',
    ).length
    const done = items.filter(
      (x) => x.status === 'done' || x.status === 'wontfix',
    ).length
    return { all, reviewing, done }
  }, [items])

  const onSelect = (id: string) => {
    navigate(`/feedback/${id}`, { replace: !routeId })
    setStatusMenuOpen(false)
    setComment('')
  }

  const onStatus = async (status: FeedbackStatus) => {
    if (!active || !staff || busy || active.status === status) return
    setBusy(true)
    setError('')
    setStatusMenuOpen(false)
    try {
      const next = await patchFeedbackStatus(active.id, status)
      setActive(next)
      setItems((prev) =>
        prev.map((it) => (it.id === next.id ? { ...it, ...next } : it)),
      )
      notify('وضعیت به‌روز شد')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت ناموفق')
    } finally {
      setBusy(false)
    }
  }

  const onComment = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!active || !comment.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const next = await postFeedbackComment(active.id, comment.trim())
      setActive(next)
      setComment('')
      setItems((prev) =>
        prev.map((it) => (it.id === next.id ? { ...it, ...next } : it)),
      )
      notify('پاسخ شما ثبت شد')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال پاسخ ناموفق')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <span className={styles.eyebrow}>بازخورد تیم</span>
          <h1 className={styles.title}>پیشنهادات و مشکلات</h1>
          <p className={styles.desc}>
            درخواست‌های تیم را ببینید، پاسخ دهید و وضعیت پیشرفت را مدیریت کنید.
          </p>
        </div>
        <button
          type="button"
          className={styles.newBtn}
          onClick={() => openCompose('create')}
        >
          <DidbanIcon name="plus" size={17} />
          ثبت پیشنهاد
        </button>
      </div>

      <div className={styles.stats}>
        <button
          type="button"
          className={`${styles.statCard} ${statusBucket === 'all' ? styles.statCardOn : ''}`}
          onClick={() => setStatusBucket('all')}
          aria-pressed={statusBucket === 'all'}
        >
          <span className={`${styles.statIcon} ${styles.statIconInfo}`}>
            <DidbanIcon name="message" size={18} />
          </span>
          <strong className={styles.statValue}>
            {toFaDigits(String(stats.all))}
          </strong>
          <small className={styles.statLabel}>همه موارد</small>
        </button>
        <button
          type="button"
          className={`${styles.statCard} ${statusBucket === 'reviewing' ? styles.statCardOn : ''}`}
          onClick={() => setStatusBucket('reviewing')}
          aria-pressed={statusBucket === 'reviewing'}
        >
          <span className={`${styles.statIcon} ${styles.statIconWarn}`}>
            <DidbanIcon name="clock" size={18} />
          </span>
          <strong className={styles.statValue}>
            {toFaDigits(String(stats.reviewing))}
          </strong>
          <small className={styles.statLabel}>در حال بررسی</small>
        </button>
        <button
          type="button"
          className={`${styles.statCard} ${statusBucket === 'done' ? styles.statCardOn : ''}`}
          onClick={() => setStatusBucket('done')}
          aria-pressed={statusBucket === 'done'}
        >
          <span className={`${styles.statIcon} ${styles.statIconOk}`}>
            <DidbanIcon name="check" size={18} />
          </span>
          <strong className={styles.statValue}>
            {toFaDigits(String(stats.done))}
          </strong>
          <small className={styles.statLabel}>انجام شده</small>
        </button>
      </div>

      {error ? <div className={styles.error}>{error}</div> : null}

      <div className={styles.layout}>
        <section className={styles.inbox}>
          <div className={styles.toolbar}>
            <label className={styles.search}>
              <DidbanIcon name="search" size={17} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="جست‌وجو در پیشنهادات..."
              />
            </label>
            <button
              type="button"
              className={`${styles.filterBtn} ${filterOpen || kind ? styles.filterBtnOn : ''}`}
              aria-label="فیلتر"
              onClick={() => setFilterOpen((v) => !v)}
            >
              <DidbanIcon name="filter" size={17} />
            </button>
          </div>

          {filterOpen ? (
            <div className={styles.filterPanel}>
              {(
                [
                  ['', 'همه انواع'],
                  ['bug', 'باگ'],
                  ['improvement', 'بهبود'],
                  ['change', 'تغییر'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value || 'all'}
                  type="button"
                  className={`${styles.filterChip} ${kind === value ? styles.filterChipOn : ''}`}
                  onClick={() => setKind(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          <div className={styles.list}>
            {loading && !filtered.length ? (
              <div className={styles.empty}>در حال بارگذاری…</div>
            ) : null}
            {!loading && !filtered.length ? (
              <div className={styles.empty}>موردی یافت نشد.</div>
            ) : null}
            {pageItems.map((item) => {
              const selected = selectId === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.item} ${selected ? styles.itemSelected : ''}`}
                  onClick={() => onSelect(item.id)}
                >
                  <div className={styles.itemTop}>
                    <span
                      className={`${styles.statusChip} ${statusChipClass(item.status)}`}
                    >
                      {displayStatus(item.status)}
                    </span>
                    <small className={styles.itemDate}>
                      {faWhen(item.createdAt)}
                    </small>
                  </div>
                  <strong className={styles.itemTitle}>{item.title}</strong>
                  <p className={styles.itemPreview}>
                    {truncateText(item.body, 120)}
                  </p>
                  <div className={styles.itemMeta}>
                    <span className={styles.avatar}>
                      {initialOf(item.displayName)}
                    </span>
                    <span>{item.displayName}</span>
                    <em>{kindLabelFa(item.kind)}</em>
                    {item.images?.length ? (
                      <em className={styles.attachBadge}>
                        {toFaDigits(String(item.images.length))} اسکرین
                      </em>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>

          {filtered.length > PAGE_SIZE ? (
            <div className={styles.pager}>
              <button
                type="button"
                className={styles.pagerBtn}
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                قبلی
              </button>
              <span className={styles.pagerInfo}>
                صفحه {toFaDigits(String(safePage))} از{' '}
                {toFaDigits(String(pageCount))}
              </span>
              <button
                type="button"
                className={styles.pagerBtn}
                disabled={safePage >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                بعدی
              </button>
            </div>
          ) : null}
        </section>

        <section className={styles.detail}>
          {detailLoading && !active ? (
            <div className={styles.detailEmpty}>در حال بارگذاری…</div>
          ) : !active ? (
            <div className={styles.detailEmpty}>
              یک مورد را از فهرست انتخاب کنید.
            </div>
          ) : (
            <>
              <div className={styles.detailHead}>
                <div>
                  <span
                    className={`${styles.statusChip} ${statusChipClass(active.status)}`}
                  >
                    {displayStatus(active.status)}
                  </span>
                  <h2>{active.title}</h2>
                  <p>
                    ثبت شده توسط {active.displayName} ·{' '}
                    {faWhen(active.createdAt)}
                  </p>
                </div>
                {staff ? (
                  <div className={styles.statusMenuWrap} ref={statusMenuRef}>
                    <button
                      type="button"
                      className={styles.statusToggle}
                      disabled={busy}
                      onClick={() => setStatusMenuOpen((v) => !v)}
                    >
                      تغییر وضعیت
                      <DidbanIcon name="chevron" size={15} />
                    </button>
                    {statusMenuOpen ? (
                      <div className={styles.statusMenu}>
                        {STATUS_ORDER.map((s) => (
                          <button
                            key={s}
                            type="button"
                            data-on={active.status === s ? 'true' : 'false'}
                            onClick={() => void onStatus(s)}
                          >
                            {displayStatus(s)}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className={styles.conversation}>
                <div className={styles.bubble}>
                  <div className={styles.avatar}>
                    {initialOf(active.displayName)}
                  </div>
                  <div className={styles.bubbleBody}>
                    <strong>{active.displayName}</strong>
                    <p>{active.body}</p>
                    {active.images?.length ? (
                      <div className={styles.attachRow}>
                        {active.images.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            className={styles.attachThumb}
                            onClick={() => setPreviewId(img.id)}
                            title="مشاهدهٔ اسکرین"
                          >
                            <img
                              src={feedbackImageUrl(img.id)}
                              alt="پیوست"
                            />
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <time>{faWhen(active.createdAt)}</time>
                  </div>
                </div>
                {active.comments.map((c) => {
                  const isAdmin = c.visibility === 'admin'
                  const mine =
                    !!user &&
                    (c.userId === user.id || c.username === user.username)
                  const adminBubble = isAdmin || mine
                  return (
                    <div
                      key={c.id}
                      className={`${styles.bubble} ${adminBubble ? styles.bubbleAdmin : ''}`}
                    >
                      <div
                        className={`${styles.avatar} ${adminBubble ? styles.avatarAdmin : ''}`}
                      >
                        {initialOf(c.displayName)}
                      </div>
                      <div className={styles.bubbleBody}>
                        <strong>{adminBubble ? 'شما' : c.displayName}</strong>
                        <p>{c.body}</p>
                        <time>{faWhen(c.at)}</time>
                      </div>
                    </div>
                  )
                })}
              </div>

              <form className={styles.replyBox} onSubmit={(e) => void onComment(e)}>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="پاسخ خود را بنویسید..."
                  disabled={busy}
                />
                <div className={styles.replyActions}>
                  <button
                    type="button"
                    className={styles.ghostBtn}
                    onClick={() => openCompose('edit')}
                  >
                    <DidbanIcon name="attachment" size={18} />
                    ویرایش / اسکرین
                  </button>
                  <button
                    type="submit"
                    className={styles.sendBtn}
                    disabled={busy || !comment.trim()}
                  >
                    <DidbanIcon name="send" size={16} />
                    ارسال پاسخ
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {composeMode ? (
        <FeedbackComposeModal
          mode={composeMode}
          item={composeMode === 'edit' ? active : null}
          onClose={closeCompose}
          onSaved={(item) => {
            setItems((prev) => {
              const exists = prev.some((x) => x.id === item.id)
              if (exists) {
                return prev.map((x) => (x.id === item.id ? { ...x, ...item } : x))
              }
              return [item, ...prev]
            })
            setActive(item)
            closeCompose()
            notify(composeMode === 'edit' ? 'تغییرات ذخیره شد' : 'پیشنهاد جدید ثبت شد')
            navigate(`/feedback/${item.id}`, { replace: true })
            void reloadList()
          }}
        />
      ) : null}

      <FeedbackImageModal
        open={!!previewId}
        imageId={previewId}
        onClose={() => setPreviewId(null)}
        title={active ? `پیوست ${active.title}` : 'پیوست'}
      />

      <DidbanToast message={toast} />
    </div>
  )
}
