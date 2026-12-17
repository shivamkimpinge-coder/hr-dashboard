import { useEffect, useState } from 'react'
import useApi from '../../hooks/useApi'
import { subscribeToChat } from '../../utils/Notifictions/notificationSocket'
import { formatCount } from '../../utils/Notifictions/notificationStore'
import { chatPath } from './chatUtils'

export default function ChatUnreadBadge({ collapsed, userId }) {
  const { chatRequest } = useApi()
  const [count, setCount] = useState(0)

  useEffect(() => {
    let timer
    let request
    let connected = false
    const delivery = new Map()
    const load = () => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        request?.abort()
        const controller = new AbortController()
        request = controller
        try {
          const data = await chatRequest('/unread', { signal: controller.signal })
          if (!controller.signal.aborted) setCount(data.unreadCount)
        } catch { /* Retry on the next update or background refresh. */ }
      }, 180)
    }
    const unsubscribe = subscribeToChat({
      onStatus: (status) => {
        connected = status === 'connected' || status === 'reconnected'
        if (connected) load()
      },
      onEvent: (event, payload) => {
        if (event === 'new_message') {
          const { message, conversationId } = payload
          if (message.senderId === userId) return
          const queued = delivery.get(conversationId)
          if (queued?.sequence >= message.sequence) return
          clearTimeout(queued?.timer)
          if (delivery.size >= 50 && !queued) return
          const timer = setTimeout(() => {
            delivery.delete(conversationId)
            chatRequest(`${chatPath(conversationId)}/delivered`, { method: 'PATCH', body: { messageId: message._id } }).catch(() => {})
          }, 500)
          delivery.set(conversationId, { sequence: message.sequence, timer })
        }
        if (event === 'unread_count_updated' || event === 'conversation_removed') load()
        if (event === 'chat_revoked') {
          clearTimeout(timer)
          request?.abort()
          setCount(0)
        }
      },
    })
    load()
    const poll = setInterval(() => { if (!connected && !document.hidden) load() }, 30000)
    return () => {
      unsubscribe()
      request?.abort()
      clearTimeout(timer)
      clearInterval(poll)
      for (const queued of delivery.values()) clearTimeout(queued.timer)
    }
  }, [chatRequest, userId])

  return count > 0 ? <span aria-label={`${count} unread messages`} className={`chat-nav-count${collapsed ? ' is-collapsed' : ''}`}>{formatCount(count)}</span> : null
}
