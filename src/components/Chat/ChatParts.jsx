import { useEffect, useState } from 'react'
import { MessageCircle, Search, Users } from 'lucide-react'
import useApi, { getProfileImageUrl } from '../../hooks/useApi'
import { LoadingState } from '../../utils/Loading/LoadingState'
import { chatPath } from './chatUtils'

export function Avatar({ profile, group = false, conversation }) {
  const { chatBlob } = useApi()
  const [groupImage, setGroupImage] = useState('')
  const conversationId = conversation?._id
  const version = conversation?.avatar?.version
  useEffect(() => {
    setGroupImage('')
    if (!conversationId || !version || !group) return
    const controller = new AbortController()
    let url
    chatBlob(`${chatPath(conversationId)}/avatar`, controller.signal).then((blob) => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setGroupImage(url)
    }).catch(() => {})
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [chatBlob, conversationId, group, version])
  const [failed, setFailed] = useState(false)
  const image = group ? groupImage : getProfileImageUrl(profile?.profileImage)
  useEffect(() => setFailed(false), [image])
  return <span className="chat-avatar" aria-hidden="true">
    {image && !failed ? <img src={image} alt="" onError={() => setFailed(true)} />
      : group ? <Users size={18} /> : profile?.name?.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?'}
    {profile?.online && <i />}
  </span>
}

export function Empty({ icon: Icon = MessageCircle, title, children }) {
  return <div className="chat-empty"><span><Icon size={25} /></span><h2>{title}</h2>{children}</div>
}

export function ErrorState({ error, retry }) {
  return <div className="chat-error" role="alert">{error}{retry && <button type="button" onClick={retry}>Try again</button>}</div>
}

export function UserSearch({ onSelect, selected, excluded = [], multiple = false }) {
  const { chatRequest } = useApi()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState({ users: [], hasMore: false })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const next = await chatRequest('/users', { query: { search, page }, signal: controller.signal })
        if (!controller.signal.aborted) {
          setResult((previous) => ({ ...next, users: page === 1 ? next.users : [...previous.users, ...next.users] }))
          setError('')
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 240)
    return () => { clearTimeout(timer); controller.abort() }
  }, [chatRequest, page, revision, search])

  return <>
    <label className="chat-search"><Search size={17} /><input aria-label="Find a coworker" placeholder="Name, email or role" value={search} onChange={(event) => {
      setSearch(event.target.value); setPage(1); setResult({ users: [], hasMore: false }); setLoading(true)
    }} /></label>
    <div className="chat-list">
      {error && <ErrorState error={error} retry={() => setRevision((value) => value + 1)} />}
      {result.users.filter((user) => !excluded.includes(user._id)).map((user) => <button key={user._id} type="button" className={`chat-row${selected?.some((row) => row._id === user._id) ? ' is-selected' : ''}`} aria-pressed={multiple ? selected?.some((row) => row._id === user._id) : undefined} onClick={() => onSelect(user)}>
        <Avatar profile={user} />
        <span className="chat-row-main"><strong>{user.name}</strong><small>{user.role} · {user.email}</small></span>
      </button>)}
      {loading && <LoadingState label="Finding coworkers" rows={3} />}
      {!loading && !error && result.users.length === 0 && <p className="chat-list-empty">No coworkers found.</p>}
      {result.hasMore && !loading && <button className="chat-text-button" type="button" onClick={() => setPage((value) => value + 1)}>More coworkers</button>}
    </div>
  </>
}

