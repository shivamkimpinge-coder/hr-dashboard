import { useState } from 'react'
import toast from 'react-hot-toast'
import RatingStars from './RatingStars'
import { KIND, categoriesFor } from './reviewStore'

function ReviewFormModal({ kind, employees, me, onClose, onSubmit }) {
  const isEmployee = kind === KIND.EMPLOYEE
  const categories = categoriesFor(kind)

  const [form, setForm] = useState({
    employeeId: '',
    title: '',
    rating: 0,
    ratings: Object.fromEntries(categories.map((c) => [c.key, 0])),
    comment: '',
    improvements: '',
    anonymous: false,
  })

  const set = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))

  const submit = (event) => {
    event.preventDefault()
    const target = employees.find((e) => e.employeeId === form.employeeId)
    if (isEmployee && !target) return toast.error('Please choose an employee.')
    if (!form.title.trim()) return toast.error('Please add a short title.')
    if (!form.rating) return toast.error('Please give an overall rating.')
    if (categories.some((c) => !form.ratings[c.key])) return toast.error('Please rate every category.')

    onSubmit({
      kind,
      title: form.title.trim(),
      rating: form.rating,
      ratings: form.ratings,
      comment: form.comment.trim(),
      improvements: form.improvements.trim(),
      anonymous: !isEmployee && form.anonymous,
      reviewerName: me?.name || 'Unknown',
      reviewerRole: me?.role,
      reviewerEmail: me?.email,
      targetName: isEmployee ? target.name : 'Company',
      targetEmployeeId: isEmployee ? target.employeeId : null,
      targetEmail: isEmployee ? target.email : null,
    })
  }

  return (
    <div className="rv-backdrop" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="rv-modal" onSubmit={submit} noValidate>
        <header className="rv-modal-head">
          <div>
            <p className="rv-eyebrow">{isEmployee ? 'Employee review' : 'Company review'}</p>
            <h3>{isEmployee ? 'Write a review for an employee' : 'Share your view of the company'}</h3>
          </div>
          <button type="button" className="rv-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="rv-modal-body">
          {isEmployee ? (
            <label className="rv-field">
              <span>Employee</span>
              <select className="rv-input" value={form.employeeId} onChange={set('employeeId')}>
                <option value="">Select an employee</option>
                {employees
                  .filter((e) => e.email !== me?.email)
                  .map((e) => (
                    <option key={e._id || e.employeeId} value={e.employeeId}>
                      {e.name} ({e.employeeId})
                    </option>
                  ))}
              </select>
            </label>
          ) : null}

          <label className="rv-field">
            <span>Title</span>
            <input className="rv-input" maxLength={120} placeholder="Sum it up in a few words" value={form.title} onChange={set('title')} />
          </label>

          <div className="rv-field">
            <span>Overall rating</span>
            <RatingStars value={form.rating} size={30} showLabel onChange={(v) => setForm((p) => ({ ...p, rating: v }))} />
          </div>

          <div className="rv-cat-grid">
            {categories.map((c) => (
              <div className="rv-cat" key={c.key}>
                <span>{c.label}</span>
                <RatingStars
                  value={form.ratings[c.key]}
                  size={18}
                  onChange={(v) => setForm((p) => ({ ...p, ratings: { ...p.ratings, [c.key]: v } }))}
                />
              </div>
            ))}
          </div>

          <label className="rv-field">
            <span>{isEmployee ? 'Strengths' : 'What works well'}</span>
            <textarea className="rv-input" rows="3" maxLength={1000} value={form.comment} onChange={set('comment')} />
          </label>
          <label className="rv-field">
            <span>{isEmployee ? 'Areas to improve' : 'What could be better'}</span>
            <textarea className="rv-input" rows="3" maxLength={1000} value={form.improvements} onChange={set('improvements')} />
          </label>

          {!isEmployee ? (
            <label className="rv-anon">
              <input type="checkbox" checked={form.anonymous} onChange={(e) => setForm((p) => ({ ...p, anonymous: e.target.checked }))} />
              <span>
                <strong>Post anonymously</strong>
                <small>Other people will see “Anonymous” instead of your name.</small>
              </span>
            </label>
          ) : null}
        </div>

        <footer className="rv-modal-foot">
          <button type="button" className="rv-btn rv-btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="rv-btn rv-btn--primary">
            Submit review
          </button>
        </footer>
      </form>
    </div>
  )
}

export default ReviewFormModal
