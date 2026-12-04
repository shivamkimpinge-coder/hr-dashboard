import RatingStars from './RatingStars'
import { displayName, formatDate, initials } from './reviewStore'

function ReviewTable({ reviews, me, onView, onDelete, canDelete }) {
  return (
    <div className="rv-table-wrap">
      <table className="rv-table">
        <thead>
          <tr>
            <th>Employee</th>
            <th>Review</th>
            <th>Rating</th>
            <th>Reviewed by</th>
            <th>Date</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {reviews.map((review) => (
            <tr key={review.id}>
              <td>
                <div className="rv-person">
                  <span className="rv-avatar">{initials(review.targetName)}</span>
                  <div>
                    <div className="rv-person-name">{review.targetName}</div>
                    <div className="rv-person-meta">{review.targetEmployeeId || '—'}</div>
                  </div>
                </div>
              </td>
              <td className="rv-cell-title">{review.title}</td>
              <td>
                <RatingStars value={review.rating} size={15} />
              </td>
              <td>
                {displayName(review, me)} <span className="rv-pill">{review.reviewerRole}</span>
              </td>
              <td>{formatDate(review.createdAt)}</td>
              <td className="rv-actions">
                <button type="button" className="rv-btn rv-btn--ghost" onClick={() => onView(review)}>
                  View
                </button>
                {canDelete(review) ? (
                  <button type="button" className="rv-btn rv-btn--danger" onClick={() => onDelete(review)}>
                    Delete
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default ReviewTable
