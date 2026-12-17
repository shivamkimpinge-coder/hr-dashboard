import { useEffect, useState } from 'react'
import { LoadingState } from '../../utils/Loading/LoadingState'
import axios from 'axios'
import { getToken } from '../../hooks/useApi'
import RatingStars from './RatingStars'
import { formatDate, initials } from './reviewStore'
import './review.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api'

function ReviewItem({ review }) {
  const { author } = review
  return (
    <article className="rv-card">
      <header className="rv-card-head">
        <a className="rv-person" href={author.profileUrl || undefined} target="_blank" rel="noopener noreferrer">
          {author.photoUrl ? (
            <img className="rv-avatar rv-avatar--img" src={author.photoUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            <span className="rv-avatar">{initials(author.name)}</span>
          )}
          <div>
            <div className="rv-person-name">{author.name}</div>
            <div className="rv-person-meta">{review.relativeTime || formatDate(review.publishedAt)}</div>
          </div>
        </a>
      </header>
      <RatingStars value={review.rating} size={17} />
      {review.text ? <p className="rv-gtext">{review.text}</p> : <p className="rv-person-meta">No written review.</p>}
    </article>
  )
}

function GoogleReviews() {
  const [place, setPlace] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    axios
      .get(`${API_BASE_URL}/reviews`, {
        headers: { Authorization: `Bearer ${getToken()}` },
        signal: controller.signal,
      })
      .then((res) => setPlace(res.data))
      .catch((err) => {
        if (axios.isCancel(err)) return
        setError(err.response?.data?.message || 'Could not load Google reviews.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [])

  if (loading) return <div className="rv-page"><LoadingState label="Loading Google reviews" rows={3} /></div>
  if (error) return <div className="rv-page"><div className="rv-error">{error}</div></div>

  return (
    <div className="rv-page">
      <header className="rv-header">
        <div>
          <p className="rv-eyebrow">Google Reviews</p>
          <h2>{place.name || 'Customer reviews'}</h2>
        </div>
        {place.mapsUrl ? (
          <a className="rv-btn rv-btn--primary" href={place.mapsUrl} target="_blank" rel="noopener noreferrer">
            View on Google Maps
          </a>
        ) : null}
      </header>

      <section className="rv-summary">
        <span className="rv-summary-score">{place.rating ? place.rating.toFixed(1) : '—'}</span>
        <div>
          <RatingStars value={place.rating || 0} size={22} />
          <p className="rv-person-meta">
            Based on {place.totalReviews.toLocaleString()} Google review{place.totalReviews === 1 ? '' : 's'}
          </p>
        </div>
      </section>

      {place.reviews.length === 0 ? (
        <div className="rv-empty">
          <span className="rv-empty-icon">★</span>
          <h4>No reviews to show yet</h4>
        </div>
      ) : (
        <div className="rv-grid">
          {place.reviews.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </div>
      )}

      <p className="rv-attrib">Reviews from Google. Google shows up to 5 of the most relevant reviews.</p>
    </div>
  )
}

export default GoogleReviews
