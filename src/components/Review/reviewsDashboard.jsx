import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoadingState } from '../../utils/Loading/LoadingState'
import toast from 'react-hot-toast'
import useApi from '../../hooks/useApi'
import useEmployeeDirectory from '../../utils/Performance/useEmployeeDirectory'
import RatingStars from './RatingStars'
import ReviewStats from './ReviewStats'
import ReviewFilters from './ReviewFilters'
import ReviewTable from './ReviewTable'
import FeedbackCard from './FeedbackCard'
import ReviewFormModal from './ReviewFormModal'
import {
  KIND, average, canReviewCompany, canReviewEmployees, categoriesFor,
  displayName, formatDate,
} from './reviewStore'
import './review.css'

// Which tabs each role sees, and what the first one is called.
const TABS = {
  Admin: [
    { id: 'employees', label: 'Employee Reviews', kind: KIND.EMPLOYEE },
    { id: 'company', label: 'Company Feedback', kind: KIND.COMPANY },
  ],
  HR: [
    { id: 'employees', label: 'Employee Reviews', kind: KIND.EMPLOYEE },
    { id: 'company', label: 'Company Reviews', kind: KIND.COMPANY },
  ],
  Employee: [
    { id: 'employees', label: 'Reviews About Me', kind: KIND.EMPLOYEE },
    { id: 'company', label: 'Review the Company', kind: KIND.COMPANY },
  ],
}

const SUBTITLE = {
  Admin: 'Review your employees and read what the team says about the company.',
  HR: 'Review employees, and share your own view of the company.',
  Employee: 'See feedback from your managers and tell the company how it is to work here.',
}

function DetailModal({ review, me, onClose }) {
  if (!review) return null
  return (
    <div className="rv-backdrop" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rv-modal">
        <header className="rv-modal-head">
          <div>
            <p className="rv-eyebrow">{review.kind === KIND.EMPLOYEE ? `Review for ${review.targetName}` : 'Company review'}</p>
            <h3>{review.title}</h3>
          </div>
          <button type="button" className="rv-close" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="rv-modal-body">
          <div className="rv-detail-top">
            <RatingStars value={review.rating} size={24} showLabel />
            <span className="rv-person-meta">
              By {displayName(review, me)} · {review.reviewerRole} · {formatDate(review.createdAt)}
            </span>
          </div>
          <div className="rv-cat-grid">
            {categoriesFor(review.kind).map((c) => (
              <div className="rv-cat" key={c.key}>
                <span>{c.label}</span>
                <RatingStars value={review.ratings?.[c.key]} size={16} />
              </div>
            ))}
          </div>
          {review.comment ? <p className="rv-quote rv-quote--good">{review.comment}</p> : null}
          {review.improvements ? <p className="rv-quote rv-quote--warn">{review.improvements}</p> : null}
        </div>
      </div>
    </div>
  )
}

function ReviewsDashboard({ currentUser }) {
  const role = currentUser?.role
  const tabs = TABS[role] || TABS.Employee
  const { employees } = useEmployeeDirectory(currentUser)

  const { listReviews, createReview, deleteReview } = useApi()
  const [all, setAll] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tabId, setTabId] = useState(tabs[0].id)
  const [search, setSearch] = useState('')
  const [rating, setRating] = useState('')
  const [sort, setSort] = useState('new')
  const [formKind, setFormKind] = useState(null)
  const [selected, setSelected] = useState(null)

  const tab = tabs.find((t) => t.id === tabId) || tabs[0]
  const isMine = (r) => r.isOwn
  const refresh = useCallback(async () => {
    setError('')
    try {
      const data = await listReviews()
      setAll(data.reviews || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [listReviews])

  useEffect(() => {
    refresh()
  }, [refresh])

  // The server already limits what each role may see; this just picks the tab.
  const visible = useMemo(() => all.filter((r) => r.kind === tab.kind), [all, tab.kind])

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const out = visible.filter(
      (r) =>
        (!rating || r.rating === Number(rating)) &&
        (!q || [r.title, r.targetName, r.comment, r.improvements, displayName(r, currentUser)].join(' ').toLowerCase().includes(q))
    )
    const by = { new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt), old: (a, b) => new Date(a.createdAt) - new Date(b.createdAt), high: (a, b) => b.rating - a.rating, low: (a, b) => a.rating - b.rating }
    return out.sort(by[sort])
  }, [visible, search, rating, sort, currentUser])

  const stats = useMemo(() => {
    const avg = average(visible)
    const mine = visible.filter(isMine).length
    return [
      { label: 'Total reviews', value: visible.length, tone: 'purple' },
      { label: 'Average rating', value: visible.length ? `${avg.toFixed(1)} / 5` : '—', tone: 'amber', hint: visible.length ? 'across all reviews' : 'no reviews yet' },
      { label: 'Positive (4–5★)', value: visible.filter((r) => r.rating >= 4).length, tone: 'green' },
      { label: role === 'Employee' && tab.kind === KIND.EMPLOYEE ? 'Latest' : 'Written by me', value: role === 'Employee' && tab.kind === KIND.EMPLOYEE ? (visible[0] ? formatDate(visible[0].createdAt) : '—') : mine, tone: 'blue' },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, role, tab.kind, currentUser?.email])

  const canWriteHere = tab.kind === KIND.EMPLOYEE ? canReviewEmployees(role) : canReviewCompany(role)
  const canDelete = (r) => isMine(r) || role === 'Admin'

  const handleSubmit = async (review) => {
    try {
      await createReview({ ...review, employeeId: review.targetEmployeeId })
      setFormKind(null)
      toast.success('Review submitted.')
      refresh()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleDelete = async (review) => {
    try {
      await deleteReview(review.id)
      toast.success('Review deleted.')
      refresh()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const switchTab = (id) => {
    setTabId(id)
    setSearch('')
    setRating('')
  }

  return (
    <div className="rv-page">
      <header className="rv-header">
        <div>
          <p className="rv-eyebrow">Reviews</p>
          <h2>Reviews &amp; Feedback</h2>
          <p className="rv-subtitle">{SUBTITLE[role] || SUBTITLE.Employee}</p>
        </div>
        {canWriteHere ? (
          <button type="button" className="rv-btn rv-btn--primary" onClick={() => setFormKind(tab.kind)}>
            + {tab.kind === KIND.EMPLOYEE ? 'Review an employee' : 'Review the company'}
          </button>
        ) : null}
      </header>

      <nav className="rv-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === tab.id} className={`rv-tab${t.id === tab.id ? ' is-active' : ''}`} onClick={() => switchTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <ReviewStats items={stats} />

      <ReviewFilters search={search} onSearch={setSearch} rating={rating} onRating={setRating} sort={sort} onSort={setSort} placeholder={tab.kind === KIND.EMPLOYEE ? 'Search by employee or title...' : 'Search feedback...'} />

      {error ? <div className="rv-error">{error}</div> : null}

      {loading ? (
        <LoadingState label="Loading reviews" rows={4} />
      ) : list.length === 0 ? (
        <div className="rv-empty">
          <span className="rv-empty-icon">★</span>
          <h4>{visible.length ? 'No reviews match your filters' : 'No reviews yet'}</h4>
          <p>
            {visible.length
              ? 'Try clearing the search or rating filter.'
              : canWriteHere
                ? 'Be the first — use the button above to write one.'
                : 'Reviews will show up here when someone writes one.'}
          </p>
        </div>
      ) : tab.kind === KIND.EMPLOYEE ? (
        <ReviewTable reviews={list} me={currentUser} onView={setSelected} onDelete={handleDelete} canDelete={canDelete} />
      ) : (
        <div className="rv-grid">
          {list.map((r) => (
            <FeedbackCard key={r.id} review={r} me={currentUser} onView={setSelected} onDelete={handleDelete} canDelete={canDelete} />
          ))}
        </div>
      )}

      {formKind ? <ReviewFormModal kind={formKind} employees={employees} me={currentUser} onClose={() => setFormKind(null)} onSubmit={handleSubmit} /> : null}
      <DetailModal review={selected} me={currentUser} onClose={() => setSelected(null)} />
    </div>
  )
}

export default ReviewsDashboard
