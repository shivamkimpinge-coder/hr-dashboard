import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertCircle, Bell, BellOff, CheckCheck, RefreshCw } from 'lucide-react'
import useApi from '../../../hooks/useApi'
import NotificationIcon from '../../Notifications/NotificationIcon'
import { formatCount, timeAgo } from '../../../utils/Notifictions/notificationStore'
import useTicker from '../../../utils/Notifictions/useTicker'
import { broadcastNotificationChange, onNotificationChange, subscribeToNotifications } from '../../../utils/Notifictions/notificationSocket'
import '../../Notifications/notifications.css'

const DROPDOWN_LIMIT = 8 // the latest 8, as designed
const FALLBACK_POLL_MS = 60000 // only used while the live connection is down
const SEEN_LIMIT = 200

function NotificationBell() {
  const { listNotifications, markNotificationRead, markAllNotificationsRead } = useApi()
  const navigate = useNavigate()
  const wrapperRef = useRef(null)
  const now = useTicker(30000)

  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [ringing, setRinging] = useState(false)

  const requestId = useRef(0) // ignore responses that arrive out of order
  const liveRef = useRef(false)
  const seenIds = useRef(new Set()) // never count the same notification twice
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async () => {
    const id = ++requestId.current
    try {
      const data = await listNotifications({ limit: DROPDOWN_LIMIT })
      if (!mounted.current || id !== requestId.current) return
      setItems(data.notifications || [])
      setUnreadCount(data.unreadCount || 0)
      setError('')
    } catch (err) {
      if (!mounted.current || id !== requestId.current) return
      setError(err.message || 'Could not load notifications.')
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false)
    }
  }, [listNotifications])

  useEffect(() => {
    load()
  }, [load])

  // Live updates. The subscription lives exactly as long as this component.
  useEffect(() => {
    const unsubscribe = subscribeToNotifications({
      onNew: (notification) => {
        if (seenIds.current.has(notification._id)) return
        seenIds.current.add(notification._id)
        if (seenIds.current.size > SEEN_LIMIT) seenIds.current.delete(seenIds.current.values().next().value)

        setItems((list) => [notification, ...list.filter((n) => n._id !== notification._id)].slice(0, DROPDOWN_LIMIT))
        setUnreadCount((count) => count + 1)
        setError('')
        setRinging(true)
        setTimeout(() => mounted.current && setRinging(false), 1000)

        toast(
          (t) => (
            <div
              role="status"
              style={{ cursor: 'pointer', maxWidth: 280 }}
              onClick={() => {
                toast.dismiss(t.id)
                navigate(notification.link || '/dashboard/notifications')
              }}
            >
              <strong>{notification.title}</strong>
              {notification.message ? <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>{notification.message.slice(0, 90)}</div> : null}
            </div>
          ),
          { icon: '🔔', duration: 5000 }
        )
      },
      onStatus: (status) => {
        const connected = status === 'connected' || status === 'reconnected'
        liveRef.current = connected
        setLive(connected)
        if (status === 'reconnected') load() // we may have missed some while offline
      },
    })
    return unsubscribe
  }, [load, navigate])

  // Safety net: only poll while the live connection is NOT working.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!liveRef.current && document.visibilityState === 'visible') load()
    }, FALLBACK_POLL_MS)
    return () => clearInterval(timer)
  }, [load])

  // The notifications page tells us when it changed something.
  useEffect(() => onNotificationChange((source) => source !== 'bell' && load()), [load])

  useEffect(() => {
    if (!open) return undefined
    const onClickAway = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClickAway)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClickAway)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const openNotification = async (notification) => {
    setOpen(false)
    if (!notification.read) {
      setItems((list) => list.map((n) => (n._id === notification._id ? { ...n, read: true } : n)))
      setUnreadCount((count) => Math.max(0, count - 1))
      try {
        const data = await markNotificationRead(notification._id)
        if (mounted.current && typeof data.unreadCount === 'number') setUnreadCount(data.unreadCount)
        broadcastNotificationChange('bell')
      } catch {
        load()
      }
    }
    if (notification.link) navigate(notification.link)
  }

  const markAll = async () => {
    setItems((list) => list.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await markAllNotificationsRead()
      broadcastNotificationChange('bell')
    } catch (err) {
      toast.error(err.message)
      load()
    }
  }

  const hasUnread = unreadCount > 0

  return (
    <div className="notif-bell" ref={wrapperRef}>
      <button
        type="button"
        className={`notif-bell-trigger${open ? ' is-open' : ''}${hasUnread ? ' has-unread' : ''}${ringing ? ' is-ringing' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${hasUnread ? ` (${unreadCount} unread)` : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <Bell size={19} strokeWidth={2} />
        {live ? <span className="nf-live-dot" title="Live updates on" /> : null}
        {hasUnread ? <span className="notif-badge">{formatCount(unreadCount)}</span> : null}
      </button>

      {open ? (
        <div className="nf-dropdown" role="dialog" aria-label="Notifications">
          <div className="nf-dd-head">
            <h4>
              Notifications
              {hasUnread ? <span className="nf-pill">{formatCount(unreadCount)}</span> : null}
            </h4>
            <button type="button" className="nf-link-btn" onClick={markAll} disabled={!hasUnread}>
              <CheckCheck size={15} /> Mark all read
            </button>
          </div>

          <div className="nf-dd-list">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div className="nf-skel" key={i} aria-hidden="true">
                  <i className="sk-icon" />
                  <div className="sk-lines"><i /><i /><i /></div>
                </div>
              ))
            ) : error && items.length === 0 ? (
              <div className="nf-state nf-state--error" role="alert">
                <span className="nf-state-icon"><AlertCircle size={24} /></span>
                <h5>Couldn&apos;t load notifications</h5>
                <p>{error}</p>
                <button type="button" className="nf-state-btn" onClick={load}><RefreshCw size={14} /> Try again</button>
              </div>
            ) : items.length === 0 ? (
              <div className="nf-state">
                <span className="nf-state-icon"><BellOff size={24} /></span>
                <h5>You&apos;re all caught up</h5>
                <p>New notifications will show up here as they happen.</p>
              </div>
            ) : (
              items.map((notification) => (
                <button
                  key={notification._id}
                  type="button"
                  className={`nf-item${notification.read ? '' : ' is-unread'}`}
                  onClick={() => openNotification(notification)}
                >
                  <NotificationIcon type={notification.type} />
                  <span className="nf-item-body">
                    <span className="nf-item-title">
                      {notification.title}
                      {notification.read ? null : <span className="nf-dot" aria-label="Unread" />}
                    </span>
                    {notification.message ? <span className="nf-item-msg">{notification.message}</span> : null}
                    <time className="nf-item-time" dateTime={notification.createdAt}>{timeAgo(notification.createdAt, now)}</time>
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="nf-dd-foot">
            <button
              type="button"
              className="nf-viewall"
              onClick={() => {
                setOpen(false)
                navigate('/dashboard/notifications')
              }}
            >
              View all notifications
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default NotificationBell
