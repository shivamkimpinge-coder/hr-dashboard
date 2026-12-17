import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Image, Search, UserMinus, X } from 'lucide-react'
import useApi from '../../hooks/useApi'
import { LoadingState } from '../../utils/Loading/LoadingState'
import { Avatar, ErrorState, UserSearch } from './ChatParts'
import { chatPath, dateLabel, messagePreview, timeLabel } from './chatUtils'

export function GroupEditor({ conversation, userId, onClose, onSaved }) {
  const { chatRequest } = useApi()
  const dialog = useRef(null)
  const [name, setName] = useState(conversation?.name || '')
  const [members, setMembers] = useState([])
  const [image, setImage] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(conversation)
  const created = useRef(conversation)
  const groupId = saved?._id
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  const changeMember = (user) => setMembers((current) => current.some((member) => member._id === user._id)
    ? current.filter((member) => member._id !== user._id) : [...current, user])

  const run = async (operation) => {
    setBusy(true)
    setError('')
    try { await operation() } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const save = (event) => {
    event.preventDefault()
    run(async () => {
      let group = created.current
      if (!group) {
        const data = await chatRequest('/conversations/group', { method: 'POST',
          body: { name, userIds: members.map((member) => member._id) } })
        group = data.conversation
        created.current = group
        setSaved(group)
        setMembers([])
      } else {
        const path = chatPath(group._id)
        if (name.trim() !== group.name) {
          group = (await chatRequest(`${path}/group`, { method: 'PATCH', body: { name } })).conversation
          created.current = group
          setSaved(group)
        }
        if (members.length) {
          group = (await chatRequest(`${path}/participants`, { method: 'POST', body: { userIds: members.map((member) => member._id) } })).conversation
          created.current = group
          setSaved(group)
          setMembers([])
        }
      }
      if (image) {
        const form = new FormData()
        form.set('image', image)
        group = (await chatRequest(`${chatPath(group._id)}/avatar`, { method: 'PUT', body: form })).conversation
      }
      onSaved(group)
      onClose()
    })
  }

  const removeMember = (member) => run(async () => {
    const data = await chatRequest(`${chatPath(groupId)}/participants/${member.userId}`, { method: 'DELETE' })
    created.current = data.conversation
    setSaved(data.conversation)
    onSaved(data.conversation)
  })
  const removeImage = () => run(async () => {
    const data = await chatRequest(`${chatPath(groupId)}/avatar`, { method: 'DELETE' })
    created.current = data.conversation
    setSaved(data.conversation)
    setImage(null)
    onSaved(data.conversation)
  })

  return <dialog ref={dialog} className="chat-dialog" aria-labelledby="chat-group-title" onCancel={(event) => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <form onSubmit={save}>
      <header><h2 id="chat-group-title">{conversation ? 'Manage group' : 'New group'}</h2>
        <button className="chat-icon-button" type="button" aria-label="Close group editor" disabled={busy} onClick={onClose}><X size={19} /></button>
      </header>
      {error && <ErrorState error={error} />}
      <label className="chat-field">Group name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <div className="chat-group-image">
        <Avatar group conversation={saved} />
        <label className="chat-field">Group image<input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(event) => setImage(event.target.files[0] || null)} /></label>
        {saved?.avatar?.version && <button type="button" className="chat-text-button" disabled={busy} onClick={removeImage}>Remove image</button>}
      </div>
      {saved && <div className="chat-group-members" aria-label="Current participants">
        {saved.participants.map((member) => <div className="chat-group-member" key={member.userId}>
          <Avatar profile={member.profile} />
          <span>{member.profile?.name || 'Unavailable account'}{member.userId === userId ? ' (you)' : ''}</span>
          {!saved.admins.includes(member.userId) && <button className="chat-icon-button" type="button" disabled={busy}
            aria-label={`Remove ${member.profile?.name || 'participant'}`} onClick={() => removeMember(member)}><UserMinus size={16} /></button>}
        </div>)}
      </div>}
      <h3>{saved ? 'Add coworkers' : 'Choose coworkers'}</h3>
      {members.length > 0 && <div className="chat-selected-people">{members.map((member) => <button type="button" key={member._id} onClick={() => changeMember(member)}>{member.name}<X size={13} /></button>)}</div>}
      <UserSearch onSelect={changeMember} selected={members} excluded={saved?.participants.map((member) => member.userId)} multiple />
      <footer><button className="chat-text-button" type="button" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="chat-primary chat-empty-action" type="submit" disabled={busy || !name.trim() || (!saved && !members.length)}>
          {busy ? 'Saving…' : saved ? 'Save group' : 'Create group'}
        </button></footer>
    </form>
  </dialog>
}

export function AttachmentPreview({ file, path }) {
  const { chatBlob, downloadChatFile } = useApi()
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(null)
  const image = file.mimeType.startsWith('image/')
  const url = `${path}/attachments/${file._id}`
  useEffect(() => () => {
    pending.current?.abort()
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  const open = async () => {
    if (preview) { setPreview(''); return }
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    try {
      setError('')
      const blob = await chatBlob(url, request.signal)
      if (!request.signal.aborted) setPreview(URL.createObjectURL(blob))
    } catch (err) {
      if (!request.signal.aborted) setError(err.message)
    }
  }

  return <div className="chat-attachment">
    <div>{image ? <Image size={16} /> : <FileText size={16} />}<span title={file.name}>{file.name}</span>
      {image && <button type="button" className="chat-text-button" onClick={open}>{preview ? 'Hide' : 'Preview'}</button>}
      <button type="button" className="chat-icon-button" aria-label={`Download ${file.name}`} disabled={busy} onClick={async () => {
        setBusy(true)
        try { await downloadChatFile(url, file.name); setError('') } catch (err) { setError(err.message) } finally { setBusy(false) }
      }}><Download size={16} /></button>
    </div>
    {preview && <img src={preview} alt={file.name} />}
    {error && <small role="alert">{error}</small>}
  </div>
}

export function MessageSearch({ path, onSelect, onClose, revision }) {
  const { chatRequest } = useApi()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState({ messages: [], nextCursor: null })
  const [before, setBefore] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!query.trim()) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const next = await chatRequest(`${path}/messages`, { query: { search: query, before, limit: 15 }, signal: controller.signal })
        if (!controller.signal.aborted) {
          setResult((previous) => ({ ...next, messages: before ? [...previous.messages, ...next.messages.toReversed()] : next.messages.toReversed() }))
          setError('')
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 260)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [before, chatRequest, path, query, revision])

  return <section className="chat-message-search" aria-label="Search messages">
    <div><label className="chat-search"><Search size={16} /><input aria-label="Search messages" placeholder="Search this conversation" autoFocus
      value={query} onChange={(event) => {
        setQuery(event.target.value); setBefore(null); setResult({ messages: [], nextCursor: null })
      }} /></label><button type="button" className="chat-icon-button" aria-label="Close message search" onClick={onClose}><X size={17} /></button></div>
    {query.trim() && <div className="chat-search-results">
      {error && <ErrorState error={error} />}
      {loading && <LoadingState label="Searching messages" variant="inline" />}
      {!loading && !error && result.messages.length === 0 && <p>No matching messages.</p>}
      {result.messages.map((message) => <button type="button" key={message._id} onClick={() => onSelect(message)}>
        <strong>{messagePreview(message)}</strong><time>{dateLabel(message.createdAt)} · {timeLabel(message.createdAt)}</time>
      </button>)}
      {result.nextCursor && !loading && <button type="button" onClick={() => setBefore(result.nextCursor)}>More results</button>}
    </div>}
  </section>
}
