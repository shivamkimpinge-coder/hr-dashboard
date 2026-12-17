const ROLES = ['Employee', 'HR', 'Admin']

export const canUseChat = (user) => Boolean(user && ROLES.includes(user.role) &&
  (!user.status || user.status === 'Active') && !user.mustChangePassword &&
  !localStorage.getItem('hrImpersonatorSession'))

export const chatPath = (conversationId) => `/conversations/${encodeURIComponent(conversationId)}`

export const mergeMessages = (current, incoming) => {
  const byId = new Map(current.map((message) => [message._id, message]))
  for (const message of incoming) {
    const previous = byId.get(message._id)
    if (!previous || (previous.revision ?? 0) <= (message.revision ?? 0)) byId.set(message._id, message)
  }
  return [...byId.values()].sort((a, b) => a.sequence - b.sequence)
}

export const mergeConversations = (current, incoming) => {
  const rows = new Map([...current, ...incoming].map((conversation) => [conversation._id, conversation]))
  return [...rows.values()].sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt) || b._id.localeCompare(a._id))
}

export const peerOf = (conversation, userId) => conversation?.participants.find((participant) => participant.userId !== userId)?.profile

export const conversationName = (conversation, userId) => conversation?.type === 'group'
  ? conversation.name
  : peerOf(conversation, userId)?.name || 'Unavailable account'

export const messagePreview = (message) => {
  if (!message) return ''
  if (message.deletedAt) return 'Message deleted'
  return message.text || (message.type === 'attachment' ? 'Attachment' : '')
}

export const timeLabel = (date) => date ? new Date(date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''

export const dateLabel = (value, now = new Date()) => {
  const date = new Date(value)
  if (date.toDateString() === now.toDateString()) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
}

export const receiptFor = (participants, message) => {
  const audience = participants.filter((member) => member.userId !== message.senderId && member.joinedAfter < message.sequence)
  if (audience.length && audience.every((member) => member.readThrough >= message.sequence)) return 'Read'
  if (audience.length && audience.every((member) => member.deliveredThrough >= message.sequence)) return 'Delivered'
  return 'Sent'
}

export const FILE_TYPES = '.jpg,.jpeg,.png,.webp,.pdf,.txt'
export const EMOJIS = ['😀', '😊', '😂', '👍', '👏', '🙌', '❤️', '🎉', '👀', '🙏', '✅', '💡', '👋', '🤝', '🚀', '💬']
