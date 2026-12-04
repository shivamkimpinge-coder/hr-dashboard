function ReviewFilters({ search, onSearch, rating, onRating, sort, onSort, placeholder = 'Search reviews...' }) {
  return (
    <div className="rv-filters">
      <input
        className="rv-input rv-search"
        type="search"
        placeholder={placeholder}
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        aria-label="Search reviews"
      />
      <select className="rv-input" value={rating} onChange={(event) => onRating(event.target.value)} aria-label="Filter by rating">
        <option value="">All ratings</option>
        {[5, 4, 3, 2, 1].map((star) => (
          <option key={star} value={star}>
            {star} star{star > 1 ? 's' : ''}
          </option>
        ))}
      </select>
      <select className="rv-input" value={sort} onChange={(event) => onSort(event.target.value)} aria-label="Sort reviews">
        <option value="new">Newest first</option>
        <option value="old">Oldest first</option>
        <option value="high">Highest rating</option>
        <option value="low">Lowest rating</option>
      </select>
    </div>
  )
}

export default ReviewFilters
