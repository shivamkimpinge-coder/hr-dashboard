import { io } from 'socket.io-client'
import { getToken } from '../../hooks/useApi'

// ONE shared Socket.IO connection for the whole app.
//
// The bell and the notifications page both want live updates. Rather than
// opening a connection each (and risking duplicate listeners), they subscribe
// here. The socket opens when the first subscriber arrives and closes when the
// last one leaves, so logging out (which unmounts the header) tears it down.

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api'
const SOCKET_URL = API_BASE.replace(/\/api\/?$/, '')

let socket = null
let status = 'disconnected' // 'connected' | 'disconnected' | 'unauthorized'
let hasConnectedBefore = false

const newListeners = new Set()
const statusListeners = new Set()

const setStatus = (next) => {
  if (status === next) return
  status = next
  statusListeners.forEach((fn) => fn(status))
}

const openSocket = () => {
  if (socket) return
  socket = io(SOCKET_URL, {
    // A function, so every (re)connect sends the CURRENT token.
    auth: (callback) => callback({ token: getToken() }),
    transports: ['websocket', 'polling'],
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
  })

  socket.on('connect', () => {
    setStatus('connected')
    // After a reconnect we may have missed notifications: tell subscribers to resync.
    if (hasConnectedBefore) statusListeners.forEach((fn) => fn('reconnected'))
    hasConnectedBefore = true
  })
  socket.on('disconnect', () => setStatus('disconnected'))
  socket.on('connect_error', (error) => {
    if (/Authentication failed/i.test(error.message)) {
      // Bad / replaced session: retrying with the same token is pointless.
      setStatus('unauthorized')
      socket?.disconnect()
    } else {
      setStatus('disconnected')
    }
  })
  socket.on('notification:new', (payload) => {
    if (payload?.notification) newListeners.forEach((fn) => fn(payload.notification))
  })
}

const closeSocketIfUnused = () => {
  if (newListeners.size || statusListeners.size || !socket) return
  socket.removeAllListeners()
  socket.close()
  socket = null
  hasConnectedBefore = false
  status = 'disconnected'
}

// Returns an unsubscribe function — call it from a useEffect cleanup.
export const subscribeToNotifications = ({ onNew, onStatus } = {}) => {
  if (onNew) newListeners.add(onNew)
  if (onStatus) statusListeners.add(onStatus)
  openSocket()
  if (onStatus) onStatus(status)

  return () => {
    if (onNew) newListeners.delete(onNew)
    if (onStatus) statusListeners.delete(onStatus)
    closeSocketIfUnused()
  }
}

// Lets the page and the bell keep each other in sync after local actions
// (mark read / delete) without extra polling or a shared store.
const CHANGE_EVENT = 'hr:notifications-changed'
export const broadcastNotificationChange = (source) =>
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { source } }))
export const onNotificationChange = (handler) => {
  const listener = (event) => handler(event.detail?.source)
  window.addEventListener(CHANGE_EVENT, listener)
  return () => window.removeEventListener(CHANGE_EVENT, listener)
}
