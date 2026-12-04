import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BellOff, Check, CheckCheck, Inbox, Search, Trash2, X } from 'lucide-react'
import Button from '../../utils/Button/button'
import Pager from '../../utils/Pagination/pager'
import useApi from '../../hooks/useApi'
import { isManagerRole } from '../../utils/roles'
import useEmployeeDirectory from '../../utils/Performance/useEmployeeDirectory'
import { NOTIFICATION_TYPES, timeAgo, typeMeta } from '../../utils/Notifictions/notificationStore'
import useTicker from '../../utils/Notifictions/useTicker'
import { broadcastNotificationChange, onNotificationChange, subscribeToNotifications } from '../../utils/Notifictions/notificationSocket'
import NotificationIcon from './NotificationIcon'
import './notifications.css'

function SendNotificationModal({ open, onClose, onSent, employees }) {
  const { sendNotification } = useApi()

  const [audience, setAudience] = useState('all')
  const [employeeId, setEmployeeId] = useState('')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const submit = async (event) => {
    event.preventDefault()
    if (!title.trim()) {
      toast.error('Title is required.')
      return
    }
    if (audience === 'employee' && !employeeId) {
      toast.error('Please select an employee.')
      return
    }

    setSubmitting(true)
    try {
      const result = await sendNotification({
        audience,
        employeeId: audience === 'employee' ? employeeId : undefined,
        title,
        message,
      })
      toast.success(result.message || 'Notification sent')
      setTitle('')
      setMessage('')
      setEmployeeId('')
      onSent?.()
      onClose()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Notifications</p>
            <h3>Send Notification</h3>
          </div>
          <Button variant="close" onClick={onClose} aria-label="Close">
            ✕
          </Button>
        </div>

        <form className="employee-form" onSubmit={submit}>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="notif-audience">Send to</label>
              <select id="notif-audience" value={audience} onChange={(e) => setAudience(e.target.value)}>
                <option value="all">Everyone (announcement)</option>
                <option value="employee">A specific employee</option>
              </select>
            </div>

            {audience === 'employee' ? (
              <div className="form-field">
                <label htmlFor="notif-employee">Employee</label>
                <select id="notif-employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">Select an employee</option>
                  {employees.map((employee) => (
                    <option key={employee.employeeId} value={employee.employeeId}>
                      {employee.name} ({employee.employeeId})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="form-field form-field-full">
              <label htmlFor="notif-title">Title</label>
              <input
                id="notif-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Office closed on Friday"
              />
            </div>

            <div className="form-field form-field-full">
              <label htmlFor="notif-message">Message</label>
              <textarea
                id="notif-message"
                rows="3"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Add more detail (optional)"
              />
            </div>
          </div>

          <div className="action-row">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

const PAGE_SIZES = [10, 20, 50]
const SEARCH_DEBOUNCE_MS = 350
const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'read', label: 'Read' },
]

const pagesFor = (total, pageSize) => Math.ceil(total / pageSize)

function Notifications({ currentUser }) {
  const { listNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification } = useApi()
  const navigate = useNavigate()
  const isManager = isManagerRole(currentUser)
  const { employees } = useEmployeeDirectory(currentUser)
  const now = useTicker(30000)

  // What the user asked for
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('') // debounced copy of searchInput
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(PAGE_SIZES[0])

  // What the server answered
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ currentPage: 1, limit: PAGE_SIZES[0], totalNotifications: 0, totalPages: 0 })
  const [counts, setCounts] = useState({ total: 0, unread: 0 })

  const [initialLoading, setInitialLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [sending, setSending] = useState(false)

  const requestId = useRef(0) // ignore responses that arrive out of order
  const mounted = useRef(true)
  const seenIds = useRef(new Set())
  // Latest values for the (single, long-lived) socket subscription below.
  const latest = useRef({})
  latest.current = { status, type, search, page, limit }

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Debounce the search box: one request after the user pauses, not one per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch((current) => {
        const next = searchInput.trim()
        if (next !== current) setPage(1)
        return next
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async () => {
    const id = ++requestId.current
    setFetching(true)
    try {
      const params = { page, limit }
      if (status !== 'all') params.status = status
      if (type) params.type = type
      if (search) params.search = search

      const data = await listNotifications(params)
      if (!mounted.current || id !== requestId.current) return

      // Deleting the last item of the last page leaves us past the end: step back.
      if (data.notifications.length === 0 && page > 1 && data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
        setPage(data.pagination.totalPages)
        return
      }

      setItems(data.notifications || [])
      setPagination(data.pagination)
      setCounts({ total: data.totalCount ?? 0, unread: data.unreadCount ?? 0 })
      setError('')
    } catch (err) {
      if (mounted.current && id === requestId.current) setError(err.message || 'Could not load notifications.')
    } finally {
      if (mounted.current && id === requestId.current) {
        setFetching(false)
        setInitialLoading(false)
      }
    }
  }, [listNotifications, page, limit, status, type, search])

  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    load()
  }, [load])

  // ---- live updates -----------------------------------------------------------
  useEffect(() => {
    const unsubscribe = subscribeToNotifications({
      onNew: (notification) => {
        if (seenIds.current.has(notification._id)) return
        seenIds.current.add(notification._id)

        const f = latest.current
        const matches =
          f.status !== 'read' &&
          (!f.type || f.type === notification.type) &&
          (!f.search || `${notification.title} ${notification.message}`.toLowerCase().includes(f.search.toLowerCase()))

        setCounts((c) => ({ total: c.total + 1, unread: c.unread + 1 }))
        if (!matches) return

        setPagination((p) => ({ ...p, totalNotifications: p.totalNotifications + 1, totalPages: pagesFor(p.totalNotifications + 1, p.limit) }))
        // Only the first page shows the newest items; other pages just get the new totals.
        if (f.page === 1) {
          setItems((list) => [notification, ...list.filter((n) => n._id !== notification._id)].slice(0, f.limit))
        }
      },
      onStatus: (s) => {
        setLive(s === 'connected' || s === 'reconnected')
        if (s === 'reconnected') loadRef.current()
      },
    })
    return unsubscribe
  }, [])

  // The bell tells us when it changed something (e.g. you clicked a notification there).
  useEffect(() => onNotificationChange((source) => source !== 'page' && loadRef.current()), [])

  // ---- actions ----------------------------------------------------------------
  const syncCounts = (data) => {
    if (typeof data?.unreadCount === 'number') {
      setCounts((c) => ({ total: typeof data.totalCount === 'number' ? data.totalCount : c.total, unread: data.unreadCount }))
    }
  }

  const markRead = async (notification) => {
    if (notification.read) return
    // Optimistic: the UI changes instantly, the server confirms (and corrects) afterwards.
    setCounts((c) => ({ ...c, unread: Math.max(0, c.unread - 1) }))
    setItems((list) => list.map((n) => (n._id === notification._id ? { ...n, read: true } : n)))
    try {
      const data = await markNotificationRead(notification._id)
      syncCounts(data)
      broadcastNotificationChange('page')
      if (status === 'unread') loadRef.current() // it no longer belongs on the Unread tab
    } catch (err) {
      toast.error(err.message)
      loadRef.current()
    }
  }

  const markAll = async () => {
    try {
      const data = await markAllNotificationsRead()
      toast.success(data.updated ? `${data.updated} notification${data.updated === 1 ? '' : 's'} marked as read` : 'Nothing to mark')
      broadcastNotificationChange('page')
      load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const remove = async (event, notification) => {
    event.stopPropagation()
    setItems((list) => list.filter((n) => n._id !== notification._id))
    setCounts((c) => ({ total: Math.max(0, c.total - 1), unread: notification.read ? c.unread : Math.max(0, c.unread - 1) }))
    try {
      const data = await deleteNotification(notification._id)
      syncCounts(data)
      broadcastNotificationChange('page')
      loadRef.current() // refill the page and refresh the page count
    } catch (err) {
      toast.error(err.message)
      loadRef.current()
    }
  }

  const openNotification = (notification) => {
    markRead(notification)
    if (notification.link && notification.link !== '/dashboard/notifications') navigate(notification.link)
  }

  const changeStatus = (next) => {
    setStatus(next)
    setPage(1)
  }
  const changeType = (next) => {
    setType(next)
    setPage(1)
  }
  const changeLimit = (next) => {
    setLimit(Number(next))
    setPage(1)
  }
  const clearFilters = () => {
    setStatus('all')
    setType('')
    setSearchInput('')
    setSearch('')
    setPage(1)
  }

  const filtered = status !== 'all' || Boolean(type) || Boolean(search)
  const tabCount = { all: counts.total, unread: counts.unread, read: Math.max(counts.total - counts.unread, 0) }

  return (
    <div className="panel detail-panel">
      <div className="nf-page-top">
        <div>
          <p className="eyebrow">Notifications</p>
          <h3>Notifications</h3>
          <p className="nf-page-sub">Leave, payroll, attendance, tasks, goals and announcements, all in one place.</p>
        </div>
        <div className="nf-page-actions">
          <span className={`nf-live${live ? '' : ' is-off'}`} title={live ? 'New notifications appear instantly' : 'Live updates are offline; refresh to check for new ones'}>
            <i /> {live ? 'Live' : 'Offline'}
          </span>
          <Button variant="secondary" onClick={markAll} disabled={counts.unread === 0}>
            <CheckCheck size={15} style={{ verticalAlign: '-2px' }} /> Mark all read
          </Button>
          {isManager ? <Button onClick={() => setSending(true)}>+ Send Notification</Button> : null}
        </div>
      </div>

      <div className="nf-stats">
        <div className="nf-stat">
          <b>{counts.total}</b>
          <span>Total</span>
        </div>
        <div className="nf-stat nf-stat--unread">
          <b>{counts.unread}</b>
          <span>Unread</span>
        </div>
        {filtered ? (
          <div className="nf-stat">
            <b>{pagination.totalNotifications}</b>
            <span>Matching your filters</span>
          </div>
        ) : null}
      </div>

      <div className="nf-toolbar">
        <div className="nf-tabs" role="tablist">
          {STATUS_TABS.map((tab) => (
            <button key={tab.key} type="button" role="tab" aria-selected={status === tab.key} className={`nf-tab${status === tab.key ? ' is-active' : ''}`} onClick={() => changeStatus(tab.key)}>
              {tab.label} <span className="nf-count">{tabCount[tab.key]}</span>
            </button>
          ))}
        </div>

        <div className="nf-search">
          <Search size={16} className="lead" />
          <input type="search" placeholder="Search notifications…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} aria-label="Search notifications" maxLength={60} />
          {searchInput ? (
            <button type="button" className="clear" onClick={() => { setSearchInput(''); setSearch(''); setPage(1) }} aria-label="Clear search"><X size={15} /></button>
          ) : null}
        </div>

        <select className="nf-select" value={type} onChange={(e) => changeType(e.target.value)} aria-label="Filter by type">
          <option value="">All types</option>
          {NOTIFICATION_TYPES.map((t) => (
            <option key={t.key} value={t.key}>{t.label}</option>
          ))}
        </select>
      </div>

      {error ? (
        <div className="nf-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={load}>Retry</button>
        </div>
      ) : null}

      <div className={`nf-list${fetching && !initialLoading ? ' is-fetching' : ''}`} aria-busy={fetching}>
        {initialLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div className="nf-skel" key={i} aria-hidden="true"><i className="sk-icon" /><div className="sk-lines"><i /><i /><i /></div></div>
          ))
        ) : items.length === 0 ? (
          <div className="nf-state">
            <span className="nf-state-icon">{counts.total === 0 ? <Inbox size={26} /> : <BellOff size={26} />}</span>
            {counts.total === 0 ? (
              <>
                <h4>No notifications yet</h4>
                <p>When something needs your attention, like a leave decision, a new task or a payslip, it will appear here.</p>
              </>
            ) : status === 'unread' && !type && !search ? (
              <>
                <h4>You&apos;re all caught up</h4>
                <p>There are no unread notifications.</p>
              </>
            ) : (
              <>
                <h4>No notifications match your filters</h4>
                <p>Try a different search or clear the filters.</p>
                <button type="button" className="nf-state-btn" onClick={clearFilters}>Clear filters</button>
              </>
            )}
          </div>
        ) : (
          items.map((notification) => (
            <div
              key={notification._id}
              className={`nf-row${notification.read ? '' : ' is-unread'}`}
              role="button"
              tabIndex={0}
              onClick={() => openNotification(notification)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  openNotification(notification)
                }
              }}
            >
              <NotificationIcon type={notification.type} size={19} />
              <div className="nf-row-main">
                <p className="nf-row-title">
                  {notification.title}
                  {notification.read ? null : <span className="nf-dot" aria-label="Unread" />}
                </p>
                {notification.message ? <p className="nf-row-msg">{notification.message}</p> : null}
                <div className="nf-row-meta">
                  <span className={`nf-chip nf-tone--${typeMeta(notification.type).tone}`}>{typeMeta(notification.type).label}</span>
                  <time dateTime={notification.createdAt} title={new Date(notification.createdAt).toLocaleString()}>{timeAgo(notification.createdAt, now)}</time>
                  {notification.senderName && notification.senderName !== 'System' ? <span>· from {notification.senderName}</span> : null}
                </div>
              </div>
              <div className="nf-row-actions">
                {notification.read ? null : (
                  <button type="button" className="nf-icon-btn" title="Mark as read" aria-label="Mark as read" onClick={(e) => { e.stopPropagation(); markRead(notification) }}>
                    <Check size={17} />
                  </button>
                )}
                <button type="button" className="nf-icon-btn danger" title="Delete" aria-label="Delete notification" onClick={(e) => remove(e, notification)}>
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {!initialLoading && pagination.totalNotifications > 0 ? (
        <div className="nf-page-foot">
          <Pager page={pagination.currentPage} pageSize={pagination.limit} totalItems={pagination.totalNotifications} totalPages={pagination.totalPages} onChange={setPage} label="notifications" />
          <select className="nf-select" value={limit} onChange={(e) => changeLimit(e.target.value)} aria-label="Notifications per page">
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size} per page</option>
            ))}
          </select>
        </div>
      ) : null}

      <SendNotificationModal open={sending} onClose={() => setSending(false)} onSent={load} employees={employees} />
    </div>
  )
}

export default Notifications
