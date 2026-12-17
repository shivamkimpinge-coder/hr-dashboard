import { io } from 'socket.io-client'
import { API_BASE_URL, getToken, handleDeadSession } from '../../hooks/useApi'

// ONE shared Socket.IO connection for the whole app.
//
// The bell and the notifications page both want live updates. Rather than
// opening a connection each (and risking duplicate listeners), they subscribe
// here. The socket opens when the first subscriber arrives and closes when the
// last one leaves, so logging out (which unmounts the header) tears it down.

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '') || undefined

let socket = null
let status = 'disconnected' // 'connected' | 'disconnected' | 'unauthorized'
let hasConnectedBefore = false

const newListeners = new Set()
const statusListeners = new Set()
const chatListeners = new Set()
const chatEvents = [
  'new_message', 'message_delivered', 'message_read', 'message_updated', 'message_deleted',
  'typing_start', 'typing_stop', 'user_online', 'user_offline', 'conversation_updated',
  'conversation_removed', 'unread_count_updated', 'chat_revoked',
]

const setStatus = (next) => {
  if (status === next) return
  status = next
  statusListeners.forEach((fn) => fn(status))
}

const openSocket = () => {
  if (socket) return
  let attemptToken
  socket = io(SOCKET_URL, {
    // A function, so every (re)connect sends the CURRENT token.
    auth: (callback) => {
      attemptToken = getToken()
      callback({ token: attemptToken })
    },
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
  socket.on('disconnect', (reason) => {
    setStatus('disconnected')
    if (reason === 'io server disconnect' && getToken()) socket?.connect()
  })
  socket.on('session_revoked', () => {
    if (attemptToken === getToken()) handleDeadSession(401, { message: 'Your session has ended. Please sign in again.' })
  })
  for (const event of chatEvents) {
    socket.on(event, (payload) => chatListeners.forEach((fn) => fn(event, payload)))
  }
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
  if (newListeners.size || statusListeners.size || chatListeners.size || !socket) return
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

export const subscribeToChat = ({ onEvent, onStatus } = {}) => {
  if (onEvent) chatListeners.add(onEvent)
  const unsubscribe = subscribeToNotifications({ onStatus })
  return () => {
    if (onEvent) chatListeners.delete(onEvent)
    unsubscribe()
  }
}

export const sendChatSignal = (event, payload) => {
  if (socket?.connected) socket.emit(event, payload)
}

window.addEventListener('storage', ({ key, oldValue, newValue }) => {
  if ((key === 'Token' && oldValue !== newValue) || key === null) {
    socket?.disconnect()
    // A different account on this origin also replaces route and cached account state.
    if (window.location.pathname.startsWith('/dashboard') || window.location.pathname.startsWith('/superadmin')) window.location.reload()
  }
})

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
