import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BellOff, BellRing, Check, CheckCheck, ChevronUp, MessageSquarePlus, MoreHorizontal, Paperclip, Search, Send, Smile, Users, WifiOff, X } from 'lucide-react'
import useApi from '../../hooks/useApi'
import { LoadingState } from '../../utils/Loading/LoadingState'
import { formatCount } from '../../utils/Notifictions/notificationStore'
import { sendChatSignal, subscribeToChat } from '../../utils/Notifictions/notificationSocket'
import { chatPath, conversationName, dateLabel, EMOJIS, FILE_TYPES, mergeConversations, mergeMessages, messagePreview, peerOf, receiptFor, timeLabel } from './chatUtils'
import { Avatar, Empty, ErrorState, UserSearch } from './ChatParts'
import { AttachmentPreview, GroupEditor, MessageSearch } from './ChatExtras'
import './chat.css'

const ROOT = '/dashboard/messages'

function ChatSidebar({ conversations, userId, conversationId, loadMore, loading, hasMore, error, retry, onStart, mode, setMode, status, onGroup }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const visible = conversations.filter((row) => {
    const peer = peerOf(row, userId)
    const term = search.trim().toLowerCase()
    return [conversationName(row, userId), peer?.email, peer?.role].some((value) => value?.toLowerCase().includes(term))
  })
  return <aside className="chat-sidebar" aria-label="Conversations">
    <div className="chat-sidebar-heading">
      <div><h1>Messages</h1><span className={`chat-connection${status === 'connected' ? ' is-live' : ''}`}>
        {status === 'connected' ? <i /> : <WifiOff size={12} />}{status === 'connected' ? 'Live' : 'Reconnecting'}
      </span></div>
      <div className="chat-heading-actions">
      <button type="button" className="chat-icon-button" aria-label="New group" title="New group" onClick={onGroup}><Users size={19} /></button>
      <button type="button" className="chat-icon-button chat-primary" title={mode ? 'Back to conversations' : 'New conversation'}
        aria-label={mode ? 'Back to conversations' : 'New conversation'} onClick={() => setMode(mode ? '' : 'direct')}>
        {mode ? <ArrowLeft size={19} /> : <MessageSquarePlus size={19} />}
      </button>
      </div>
    </div>
    {error && <ErrorState error={error} retry={retry} />}
    {mode ? <UserSearch onSelect={onStart} /> : <>
      <label className="chat-search"><Search size={17} /><input aria-label="Filter recent conversations" placeholder="Find a conversation" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <div className="chat-list">
        {visible.map((row) => {
          const peer = peerOf(row, userId)
          return <button key={row._id} type="button" className={`chat-row${row._id === conversationId ? ' is-selected' : ''}`}
            aria-current={row._id === conversationId ? 'page' : undefined} onClick={() => navigate(`${ROOT}/${row._id}`)}>
            <Avatar profile={peer} group={row.type === 'group'} conversation={row} />
            <span className="chat-row-main">
              <strong>{conversationName(row, userId)}{row.type === 'direct' && peer && <em>{peer.role}</em>}</strong>
              <small>{messagePreview(row.lastMessage) || peer?.role || 'No messages yet'}</small>
            </span>
            <span className="chat-row-meta">
              {row.muted && <BellOff size={12} aria-label="Muted" />}
              {row.lastMessage && <time dateTime={row.lastMessage.createdAt}>{dateLabel(row.lastMessage.createdAt) === 'Today' ? timeLabel(row.lastMessage.createdAt) : dateLabel(row.lastMessage.createdAt)}</time>}
              {row.unreadCount > 0 && <span className="chat-unread" aria-label={`${row.unreadCount} unread`}>{formatCount(row.unreadCount)}</span>}
            </span>
          </button>
        })}
        {loading && <LoadingState label="Loading conversations" rows={3} />}
        {!loading && !error && visible.length === 0 && <p className="chat-list-empty">{search ? 'No matching conversations.' : 'No conversations yet.'}</p>}
        {hasMore && !loading && <button className="chat-text-button" type="button" onClick={loadMore}>More conversations</button>}
      </div>
    </>}
  </aside>
}

function MessageBubble({ message, conversation, userId, parent, path, onAction }) {
  const own = message.senderId === userId
  const sender = conversation.participants.find((member) => member.userId === message.senderId)?.profile
  const receipt = own ? receiptFor(conversation.participants, message) : null
  return <article id={`chat-message-${message._id}`} className={`chat-message${own ? ' is-own' : ''}`}>

    {!own && <Avatar profile={sender} />}
    <div className="chat-bubble">
      {!own && conversation.type === 'group' && <strong className="chat-sender">{sender?.name || 'Former participant'}</strong>}
      {message.replyTo && !message.deletedAt && <blockquote>{parent ? messagePreview(parent) : 'Reply to a previous message'}</blockquote>}
      {message.deletedAt ? <p className="chat-deleted">Message deleted</p> : <>
        {message.text && <p>{message.text}</p>}
        {message.attachments?.map((file) => <AttachmentPreview key={file._id} file={file} path={`${path}/messages/${message._id}`} />)}
      </>}
      <footer>{message.editedAt && !message.deletedAt && <span>Edited</span>}<time dateTime={message.createdAt}>{timeLabel(message.createdAt)}</time>
        {receipt && <span className={`chat-receipt${receipt === 'Read' ? ' is-read' : ''}`} title={receipt} aria-label={receipt}>{receipt === 'Sent' ? <Check size={15} /> : <CheckCheck size={15} />}</span>}
      </footer>
    </div>
    <details className="chat-message-menu">
      <summary className="chat-icon-button" aria-label="Message actions" title="Message actions"><MoreHorizontal size={17} /></summary>
      <div>{!message.deletedAt && <button type="button" onClick={() => onAction('reply', message)}>Reply</button>}
        {own && !message.deletedAt && <button type="button" onClick={() => onAction('edit', message)}>Edit</button>}
        <button type="button" onClick={() => onAction('self', message)}>Delete for me</button>
        {own && !message.deletedAt && <button type="button" onClick={() => onAction('everyone', message)}>Delete for everyone</button>}
      </div>
    </details>
  </article>
}

function ChatWindow({ conversationId, userId, onChange, directoryOpen }) {
  const navigate = useNavigate()
  const { chatRequest } = useApi()
  const path = chatPath(conversationId)
  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [olderLoading, setOlderLoading] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [reply, setReply] = useState(null)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [search, setSearch] = useState(false)
  const [searchRevision, setSearchRevision] = useState(0)
  const [manage, setManage] = useState(false)
  const [historical, setHistorical] = useState(false)
  const isHistorical = useRef(false)
  const removed = useRef(new Set())
  const readonly = useRef(false)
  const detailRequest = useRef(null)
  const historyEvents = useRef(null)
  const groupVisibility = useRef(directoryOpen)
  groupVisibility.current = directoryOpen
  const draftInput = useRef(null)
  const fileInput = useRef(null)
  const requestedJump = useRef(null)
  const [sending, setSending] = useState(false)
  const [typing, setTyping] = useState({})
  const [focused, setFocused] = useState(() => !document.hidden)
  const scroll = useRef(null)
  const sequenceRead = useRef(0)
  const prepended = useRef(null)
  const shouldScroll = useRef(true)
  const request = useRef(null)
  const olderRequest = useRef(null)
  const lifecycle = useRef(new AbortController())
  const lastTypingAt = useRef(0)
  const stoppedTyping = useRef(null)
  const typingTimers = useRef(new Map())
  const retry = useRef(null)

  const syncDetail = useCallback(async () => {
    detailRequest.current?.abort()
    const controller = new AbortController()
    detailRequest.current = controller
    try {
      const { conversation: row } = await chatRequest(path, { signal: controller.signal })
      if (!controller.signal.aborted && !readonly.current) setConversation(row)
    } catch (err) {
      if (err.status === 404 && !controller.signal.aborted) {
        setConversation(null)
        setMessages([])
        setError('This conversation is no longer available.')
      }
    }
  }, [chatRequest, path])

  const load = useCallback(async ({ refresh = false } = {}) => {
    request.current?.abort()
    olderRequest.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const buffered = new Map()
    historyEvents.current = buffered
    if (!refresh) setLoading(true)
    try {
      const [detail, history] = await Promise.all([
        chatRequest(path, { signal: controller.signal }),
        chatRequest(`${path}/messages`, { signal: controller.signal }),
      ])
      if (controller.signal.aborted) return
      if (readonly.current) {
        readonly.current = false
        lifecycle.current = new AbortController()
      }
      isHistorical.current = false
      setHistorical(false)
      setConversation(detail.conversation)
      const floor = history.messages[0]?.sequence ?? 0
      setMessages(mergeMessages(history.messages, [...buffered.values()].filter((message) =>
        message.sequence >= floor)).filter((message) => !removed.current.has(message._id)))
      setCursor(history.nextCursor)
      const received = history.messages.findLast((message) => message.senderId !== userId && !message.deletedAt)
      if (received) chatRequest(`${path}/delivered`, { method: 'PATCH', body: { messageId: received._id }, signal: controller.signal }).catch(() => {})
      setError('')
      shouldScroll.current = true
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message)
        if (err.status === 404) { setConversation(null); setMessages([]) }
      }
    } finally {
      if (historyEvents.current === buffered) historyEvents.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [chatRequest, path, userId])

  const markVisible = useCallback(() => {
    const active = !document.hidden && !(groupVisibility.current && window.matchMedia('(max-width: 720px)').matches)
    setFocused(active)
    sendChatSignal('view_chat', { conversationId: active ? conversationId : null })
  }, [conversationId])

  useEffect(() => {
    const timers = typingTimers.current
    readonly.current = false
    lifecycle.current = new AbortController()
    load()
    const unsubscribe = subscribeToChat({
      onStatus: (status) => {
        if (status === 'connected' || status === 'reconnected') markVisible()
        if (status === 'reconnected') load({ refresh: true })
      },
      onEvent: (event, payload) => {
        if (event === 'chat_revoked' || (event === 'conversation_removed' && payload?.conversationId === conversationId)) {
          readonly.current = true
          request.current?.abort()
          detailRequest.current?.abort()
          olderRequest.current?.abort()
          lifecycle.current.abort()
          setLoading(false)
          setConversation(null)
          setMessages([])
          setError('This conversation is no longer available.')
          return
        }
        if (event === 'user_online' || event === 'user_offline') {
          setConversation((row) => row && { ...row, participants: row.participants.map((member) =>
            member.userId === payload.userId && member.profile ? { ...member, profile: { ...member.profile,
              online: event === 'user_online', chatLastSeenAt: payload.lastSeenAt || member.profile.chatLastSeenAt } } : member) })
          return
        }
        if (payload?.conversationId !== conversationId) return
        if (event === 'conversation_updated') {
          if (readonly.current) load({ refresh: true })
          else syncDetail()
        }
        if (payload.message && historyEvents.current) {
          const prior = historyEvents.current.get(payload.message._id)
          if (!prior || prior.revision <= payload.message.revision) historyEvents.current.set(payload.message._id, payload.message)
        }
        if (event === 'new_message' && !isHistorical.current && !removed.current.has(payload.message._id)) {
          shouldScroll.current = true
          setMessages((current) => mergeMessages(current, [payload.message]))
        }
        if (event === 'message_updated' || event === 'message_deleted') {
          setSearchRevision((version) => version + 1)
          if (payload.scope === 'self') {
            removed.current.add(payload.messageId)
            setMessages((current) => current.filter((message) => message._id !== payload.messageId))
          } else if (!removed.current.has(payload.message._id)) {
            setMessages((current) => current.some((message) => message._id === payload.message._id)
              ? mergeMessages(current, [payload.message]) : current)
          }
        }
        if (event === 'message_delivered' || event === 'message_read') {
          setConversation((row) => row && { ...row, participants: row.participants.map((member) => member.userId === payload.userId
            ? { ...member, deliveredThrough: Math.max(member.deliveredThrough, payload.sequence),
              readThrough: event === 'message_read' ? Math.max(member.readThrough, payload.sequence) : member.readThrough } : member) })
        }
        if (event === 'typing_start' || event === 'typing_stop') {
          clearTimeout(timers.get(payload.source))
          const remove = () => {
            timers.delete(payload.source)
            setTyping((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== payload.source)))
          }
          if (event === 'typing_stop') remove()
          else {
            setTyping((current) => ({ ...current, [payload.source]: payload.userId }))
            timers.set(payload.source, setTimeout(remove, 4000))
          }
        }
      },
    })
    document.addEventListener('visibilitychange', markVisible)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', markVisible)
      sendChatSignal('typing_stop', { conversationId })
      sendChatSignal('view_chat', { conversationId: null })
      request.current?.abort()
      detailRequest.current?.abort()
      olderRequest.current?.abort()
      lifecycle.current.abort()
      clearTimeout(stoppedTyping.current)
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
    }
  }, [conversationId, load, markVisible, syncDetail])

  useEffect(() => { markVisible() }, [directoryOpen, markVisible])

  useEffect(() => {
    if (!conversation || !focused || loading || historical) return
    const incoming = messages.findLast((message) => message.senderId !== userId && !message.deletedAt)
    if (!incoming || incoming.sequence <= sequenceRead.current) return
    const timer = setTimeout(async () => {
      try {
        const data = await chatRequest(`${path}/read`, { method: 'PATCH', body: { messageId: incoming._id }, signal: lifecycle.current.signal })
        sequenceRead.current = Math.max(sequenceRead.current, data.sequence)
        onChange()
      } catch { /* The next live update or reconnect retries the receipt. */ }
    }, 250)
    return () => clearTimeout(timer)
  }, [chatRequest, conversation, focused, historical, loading, messages, onChange, path, userId])

  useLayoutEffect(() => {
    const box = scroll.current
    if (!box) return
    if (requestedJump.current) {
      const message = document.getElementById(`chat-message-${requestedJump.current}`)
      if (message) {
        message.scrollIntoView({ block: 'center' })
        requestedJump.current = null
      }
    } else if (prepended.current !== null) {
      box.scrollTop += box.scrollHeight - prepended.current
      prepended.current = null
    } else if (shouldScroll.current) box.scrollTop = box.scrollHeight
    shouldScroll.current = false
  }, [messages, loading])

  const loadOlder = async () => {
    if (!cursor || olderLoading || olderRequest.current) return
    const controller = new AbortController()
    olderRequest.current = controller
    setOlderLoading(true)
    try {
      const data = await chatRequest(`${path}/messages`, { query: { before: cursor }, signal: controller.signal })
      if (controller.signal.aborted) return
      prepended.current = scroll.current?.scrollHeight ?? null
      setMessages((current) => mergeMessages(current, data.messages).filter((message) => !removed.current.has(message._id)))
      setCursor(data.nextCursor)
      setError('')
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (olderRequest.current === controller) { olderRequest.current = null; setOlderLoading(false) }
    }
  }

  const stopTyping = () => {
    clearTimeout(stoppedTyping.current)
    lastTypingAt.current = 0
    sendChatSignal('typing_stop', { conversationId })
  }

  const changeText = (value) => {
    setText(value)
    if (!value.trim()) { stopTyping(); return }
    if (Date.now() - lastTypingAt.current > 1600) {
      lastTypingAt.current = Date.now()
      sendChatSignal('typing_start', { conversationId })
    }
    clearTimeout(stoppedTyping.current)
    stoppedTyping.current = setTimeout(stopTyping, 2500)
  }

  const sendMessage = async (draft) => {
    if (!files.length) return chatRequest(`${path}/messages`, { method: 'POST', body: draft, signal: lifecycle.current.signal })
    const form = new FormData()
    for (const [key, value] of Object.entries(draft)) if (value) form.set(key, value)
    for (const file of files) form.append('files', file)
    return chatRequest(`${path}/messages`, { method: 'POST', body: form, signal: lifecycle.current.signal })
  }

  const submit = async (event) => {
    event.preventDefault()
    const draft = text.trim()
    if ((!draft && !files.length && editing?.type !== 'attachment') || sending) return
    const prior = retry.current
    const replyTo = reply?._id
    const fingerprint = JSON.stringify([draft, replyTo, files.map((file) => [file.name, file.size, file.lastModified])])
    const pending = { text: draft, replyTo, clientMessageId: prior?.fingerprint === fingerprint ? prior.id : crypto.randomUUID() }
    retry.current = { fingerprint, id: pending.clientMessageId }
    setSending(true)
    stopTyping()
    try {
      const data = editing
        ? await chatRequest(`${path}/messages/${editing._id}`, { method: 'PATCH', body: { text: draft }, signal: lifecycle.current.signal })
        : await sendMessage(pending)
      shouldScroll.current = !editing
      if (!editing && isHistorical.current) load({ refresh: true })
      else setMessages((current) => mergeMessages(current, [data.message]))
      setText('')
      setFiles([])
      setEditing(null)
      setReply(null)
      setError('')
      retry.current = null
      onChange()
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message)
    } finally {
      setSending(false)
    }
  }

  const messageAction = (action, message) => {
    document.getElementById(`chat-message-${message._id}`)?.querySelector('details')?.removeAttribute('open')
    if (action === 'reply') {
      setEditing(null)
      setReply(message)
      draftInput.current?.focus()
    } else if (action === 'edit') {
      setFiles([])
      setReply(null)
      setEditing(message)
      setText(message.text)
      draftInput.current?.focus()
    } else {
      setConfirm({ action, message })
    }
  }

  const removeMessage = async () => {
    if (!confirm) return
    const { action, message } = confirm
    try {
      const result = await chatRequest(`${path}/messages/${message._id}`, { method: 'DELETE', query: { scope: action }, signal: lifecycle.current.signal })
      if (action === 'self') {
        removed.current.add(message._id)
        setMessages((current) => current.filter((row) => row._id !== message._id))
      } else if (result.message) setMessages((current) => mergeMessages(current, [result.message]))
      if (editing?._id === message._id) { setEditing(null); setText('') }
      if (reply?._id === message._id) setReply(null)
      setConfirm(null)
      setSearchRevision((version) => version + 1)
      onChange()
    } catch (err) { setError(err.message) }
  }

  const toggleMute = async () => {
    try {
      const data = await chatRequest(`${path}/mute`, { method: 'PATCH', body: { muted: !conversation.muted } })
      setConversation((current) => current && { ...current, muted: data.muted })
      onChange()
    } catch (err) { setError(err.message) }
  }

  const jump = async (message) => {
    setSearch(false)
    const element = document.getElementById(`chat-message-${message._id}`)
    if (element) { element.scrollIntoView({ block: 'center' }); return }
    try {
      const data = await chatRequest(`${path}/messages`, {
        query: { before: message.sequence + 1 }, signal: lifecycle.current.signal,
      })
      isHistorical.current = true
      setHistorical(true)
      shouldScroll.current = true
      requestedJump.current = message._id
      setMessages(data.messages)
      setCursor(data.nextCursor)
    } catch (err) { setError(err.message) }
  }

  const peer = peerOf(conversation, userId)
  const names = [...new Set(Object.values(typing))].map((id) => conversation?.participants.find((member) => member.userId === id)?.profile?.name).filter(Boolean)

  return <section className="chat-window" aria-label="Message thread">
    <header className="chat-thread-header">
      <button type="button" className="chat-icon-button chat-mobile-back" aria-label="Back to conversations" onClick={() => navigate(ROOT)}><ArrowLeft size={20} /></button>
      {conversation && <><Avatar profile={peer} group={conversation.type === 'group'} conversation={conversation} /><div className="chat-thread-title">
        <h2>{conversationName(conversation, userId)}</h2>
        <small>{peer ? `${peer.role} · ${peer.online ? 'Online' : peer.chatLastSeenAt ? `Last seen ${dateLabel(peer.chatLastSeenAt).toLowerCase()} at ${timeLabel(peer.chatLastSeenAt)}` : 'Offline'}` : conversation.type === 'group' ? `${conversation.participants.length} members` : 'Offline'}</small>
      </div>
      <div className="chat-heading-actions">
        <button type="button" className="chat-icon-button" aria-label="Search messages" title="Search messages" aria-pressed={search} onClick={() => setSearch(!search)}><Search size={17} /></button>
        <button type="button" className="chat-icon-button" aria-label={conversation.muted ? 'Unmute conversation' : 'Mute conversation'}
          title={conversation.muted ? 'Unmute conversation' : 'Mute conversation'} onClick={toggleMute}>{conversation.muted ? <BellOff size={17} /> : <BellRing size={17} />}</button>
        {conversation.type === 'group' && conversation.admins.includes(userId) && <button type="button" className="chat-icon-button"
          aria-label="Manage group" title="Manage group" onClick={() => setManage(true)}><Users size={17} /></button>}
      </div></>}
    </header>
    {search && conversation && <MessageSearch path={path} onSelect={jump} onClose={() => setSearch(false)} revision={searchRevision} />}
    {manage && conversation && <GroupEditor conversation={conversation} userId={userId} onClose={() => setManage(false)}
      onSaved={(row) => { setConversation(row); onChange() }} />}
    {historical && <button type="button" className="chat-text-button" onClick={() => load({ refresh: true })}>Jump to latest</button>}
    {confirm && <div className="chat-confirm" role="alert">
      <span>{confirm.action === 'everyone' ? 'Delete this message for everyone?' : 'Delete this message for yourself?'}</span>
      <button type="button" className="chat-text-button" onClick={() => setConfirm(null)}>Cancel</button>
      <button type="button" className="chat-text-button" onClick={removeMessage}>Delete message</button>
    </div>}
    {error && <ErrorState error={error} retry={loading ? null : () => load({ refresh: !!conversation })} />}
    <div ref={scroll} className="chat-history" onScroll={(event) => {
      if (event.currentTarget.scrollTop < 70 && event.currentTarget.scrollHeight > event.currentTarget.clientHeight) loadOlder()
    }}>
      {loading ? <LoadingState label="Loading messages" rows={4} /> : conversation && <>
        {cursor && <button type="button" className="chat-text-button chat-older" onClick={loadOlder} disabled={olderLoading}><ChevronUp size={16} />{olderLoading ? 'Loading older messages…' : 'Load older messages'}</button>}
        {messages.length === 0 && <Empty title="Start the conversation"><p>Send a message to get things going.</p></Empty>}
        {messages.map((message, index) => {
          const date = dateLabel(message.createdAt)
          return <Fragment key={message._id}>
            {(index === 0 || dateLabel(messages[index - 1].createdAt) !== date) && <div className="chat-date"><span>{date}</span></div>}
            <MessageBubble message={message} conversation={conversation} userId={userId} path={path}
              parent={messages.find((row) => row._id === message.replyTo)} onAction={messageAction} />
          </Fragment>
        })}
      </>}
    </div>
    {conversation && <>
      <div className="chat-typing" aria-live="polite">{names.length > 0 && <><i />{names.length === 1 ? `${names[0]} is typing…` : `${names.join(', ')} are typing…`}</>}</div>
      <form className="chat-composer-area" onSubmit={submit}>
        {(reply || editing) && <div className="chat-draft-context"><span><strong>{editing ? 'Editing message' : 'Replying to message'}</strong>
          <small>{messagePreview(editing || reply)}</small></span>
          <button type="button" className="chat-icon-button" aria-label="Cancel message action" onClick={() => {
            if (editing) setText('')
            setEditing(null); setReply(null)
          }}><X size={16} /></button>
        </div>}
        {files.length > 0 && <div className="chat-draft-files">{files.map((file, index) => <span key={`${file.name}-${index}`}>{file.name}
          <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}><X size={13} /></button>
        </span>)}</div>}
        <div className="chat-composer">
          {!editing && <><input ref={fileInput} type="file" accept={FILE_TYPES} multiple hidden onChange={(event) => {
            const chosen = [...event.target.files]
            event.target.value = ''
            if (files.length + chosen.length > 3 || chosen.some((file) => file.size > 3 * 1024 * 1024)) {
              setError('Choose up to three files of 3 MiB each.')
              return
            }
            setError('')
            setFiles((current) => [...current, ...chosen])
          }} /><button type="button" className="chat-icon-button" aria-label="Attach files" title="Attach files" onClick={() => fileInput.current?.click()}><Paperclip size={18} /></button></>}
          <div className="chat-emoji">
            <button type="button" className="chat-icon-button" aria-label="Choose emoji" title="Choose emoji" aria-expanded={emojiOpen} onClick={() => setEmojiOpen(!emojiOpen)}><Smile size={18} /></button>
            {emojiOpen && <div className="chat-emoji-picker" aria-label="Emoji picker">{EMOJIS.map((emoji) =>
              <button type="button" key={emoji} onClick={() => {
                const input = draftInput.current
                const position = input?.selectionStart ?? text.length
                changeText(`${text.slice(0, position)}${emoji}${text.slice(input?.selectionEnd ?? position)}`)
                setEmojiOpen(false)
                input?.focus()
              }}>{emoji}</button>)}</div>}
          </div>
          <textarea ref={draftInput} aria-label="Message" placeholder="Write a message" rows={1} maxLength={4000} value={text}
            onChange={(event) => changeText(event.target.value)} onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form.requestSubmit()
            }} />
          <button type="submit" className="chat-icon-button chat-primary" aria-label={editing ? 'Save edit' : 'Send message'}
            disabled={sending || (!text.trim() && !files.length && editing?.type !== 'attachment')}>{editing ? <Check size={19} /> : <Send size={19} />}</button>
        </div>
      </form>
    </>}
  </section>
}

export default function ChatPage({ currentUser }) {
  const userId = currentUser._id || currentUser.id
  const { conversationId } = useParams()
  const navigate = useNavigate()
  const { chatRequest } = useApi()
  const [conversations, setConversations] = useState([])
  const [mode, setMode] = useState('')
  const [newGroup, setNewGroup] = useState(false)
  const [status, setStatus] = useState('disconnected')
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef(null)
  const timer = useRef(null)
  const opening = useRef(false)
  const pendingChanges = useRef(new Set())
  const detailRequests = useRef(new Map())

  const load = useCallback(async (next = 1) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    try {
      const data = await chatRequest('/conversations', { query: { page: next }, signal: controller.signal })
      if (controller.signal.aborted) return
      setConversations((current) => next === 1 ? data.conversations : mergeConversations(current, data.conversations))
      setPage(next)
      setHasMore(data.hasMore)
      setError('')
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [chatRequest])

  const refresh = useCallback((id) => {
    if (id) pendingChanges.current.add(id)
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const ids = [...pendingChanges.current]
      pendingChanges.current.clear()
      if (!ids.length) return load()
      await Promise.all(ids.map(async (conversationId) => {
        const requests = detailRequests.current
        requests.get(conversationId)?.abort()
        const controller = new AbortController()
        requests.set(conversationId, controller)
        try {
          const { conversation } = await chatRequest(chatPath(conversationId), { signal: controller.signal })
          if (!controller.signal.aborted) setConversations((current) => mergeConversations(current, [conversation]))
        } catch (err) {
          if (!controller.signal.aborted && err.status === 404) setConversations((current) => current.filter((row) => row._id !== conversationId))
        } finally {
          if (requests.get(conversationId) === controller) requests.delete(conversationId)
        }
      }))
    }, 150)
  }, [chatRequest, load])

  useEffect(() => {
    load()
    const unsubscribe = subscribeToChat({
      onStatus: (next) => {
        setStatus(next === 'reconnected' ? 'connected' : next)
        if (next === 'reconnected') load()
      },
      onEvent: (event, payload) => {
        if (['new_message', 'conversation_updated', 'unread_count_updated'].includes(event)) refresh(payload.conversationId)
        if (event === 'conversation_removed') {
          detailRequests.current.get(payload.conversationId)?.abort()
          setConversations((current) => current.filter((row) => row._id !== payload.conversationId))
          if (request.current) load()
        }
        if (event === 'chat_revoked') {
          request.current?.abort()
          for (const controller of detailRequests.current.values()) controller.abort()
          setConversations([])
          setLoading(false)
        }
        if (event === 'user_online' || event === 'user_offline') setConversations((rows) => rows.map((row) => ({
          ...row, participants: row.participants.map((member) => member.userId === payload.userId && member.profile
            ? { ...member, profile: { ...member.profile, online: event === 'user_online' } } : member),
        })))
      },
    })
    const requests = detailRequests.current
    return () => {
      unsubscribe()
      request.current?.abort()
      for (const controller of requests.values()) controller.abort()
      clearTimeout(timer.current)
    }
  }, [load, refresh])

  const start = async (user) => {
    if (opening.current) return
    opening.current = true
    try {
      const { conversation } = await chatRequest('/conversations/direct', { method: 'POST', body: { userId: user._id } })
      setConversations((current) => mergeConversations(current, [conversation]))
      setMode('')
      navigate(`${ROOT}/${conversation._id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      opening.current = false
    }
  }

  const changed = useCallback(() => refresh(conversationId), [conversationId, refresh])
  return <div className={`chat-page${conversationId && !mode ? ' has-thread' : ''}`}>
    <ChatSidebar {...{ conversations, userId, conversationId, loading, hasMore, error, mode, setMode, status }}
      loadMore={() => load(page + 1)} retry={() => load()} onStart={start} onGroup={() => setNewGroup(true)} />
    {newGroup && <GroupEditor userId={userId} onClose={() => setNewGroup(false)} onSaved={(row) => {
      setConversations((current) => mergeConversations(current, [row]))
      setMode('')
      navigate(`${ROOT}/${row._id}`)
    }} />}
    {conversationId ? <ChatWindow key={conversationId} conversationId={conversationId} userId={userId} onChange={changed} directoryOpen={Boolean(mode)} />
      : <section className="chat-window chat-start"><Empty title="Your conversations">
        <p>Reach a coworker or pick a conversation to continue.</p>
        <button type="button" className="chat-primary chat-empty-action" onClick={() => setMode('direct')}><MessageSquarePlus size={17} /> New conversation</button>
      </Empty></section>}
  </div>
}
