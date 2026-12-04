import RatingStars from './RatingStars'
import { categoriesFor, displayName, formatDate, initials } from './reviewStore'

function FeedbackCard({ review, me, onView, onDelete, canDelete }) {
  const name = displayName(review, me)
  return (
    <article className="rv-card">
      <header className="rv-card-head">
        <div className="rv-person">
          <span className="rv-avatar">{name === 'Anonymous' ? '?' : initials(name)}</span>
          <div>
            <div className="rv-person-name">{name}</div>
            <div className="rv-person-meta">{review.reviewerRole}</div>
          </div>
        </div>
        <div className="rv-card-badges">
          {review.anonymous ? <span className="rv-pill">Anonymous</span> : null}
          {review.sample ? <span className="rv-pill rv-pill--sample">Sample</span> : null}
        </div>
      </header>

      <h4 className="rv-card-title">{review.title}</h4>
      <RatingStars value={review.rating} size={17} />

      <div className="rv-chips">
        {categoriesFor(review.kind).map((c) => (
          <span className="rv-chip" key={c.key}>
            {c.label.split(' ')[0]} <strong>{review.ratings?.[c.key] ?? '—'}</strong>
          </span>
        ))}
      </div>

      {review.comment ? <p className="rv-quote rv-quote--good">{review.comment}</p> : null}
      {review.improvements ? <p className="rv-quote rv-quote--warn">{review.improvements}</p> : null}

      <footer className="rv-card-foot">
        <span>{formatDate(review.createdAt)}</span>
        <span className="rv-actions">
          <button type="button" className="rv-btn rv-btn--ghost" onClick={() => onView(review)}>
            View
          </button>
          {canDelete(review) ? (
            <button type="button" className="rv-btn rv-btn--danger" onClick={() => onDelete(review)}>
              Delete
            </button>
          ) : null}
        </span>
      </footer>
    </article>
  )
}

export default FeedbackCard
