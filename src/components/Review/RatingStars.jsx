import { useState } from 'react'
import { ratingLabel } from './reviewStore'

function RatingStars({ value = 0, onChange, size = 18, showLabel = false }) {
  const [hover, setHover] = useState(0)
  const interactive = typeof onChange === 'function'
  const shown = hover || Math.round(value)

  return (
    <span className="rv-stars" role={interactive ? 'radiogroup' : 'img'} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!interactive}
          className={`rv-star${star <= shown ? ' is-on' : ''}`}
          style={{ fontSize: size }}
          aria-label={`${star} star${star > 1 ? 's' : ''}`}
          onMouseEnter={interactive ? () => setHover(star) : undefined}
          onMouseLeave={interactive ? () => setHover(0) : undefined}
          onClick={interactive ? () => onChange(star) : undefined}
        >
          ★
        </button>
      ))}
      {showLabel ? <span className="rv-star-label">{ratingLabel(shown)}</span> : null}
    </span>
  )
}

export default RatingStars
