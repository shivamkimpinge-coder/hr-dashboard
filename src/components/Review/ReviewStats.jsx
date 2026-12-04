function ReviewStats({ items }) {
  return (
    <section className="rv-stats">
      {items.map((item) => (
        <article className={`rv-stat rv-stat--${item.tone || 'purple'}`} key={item.label}>
          <span className="rv-stat-label">{item.label}</span>
          <strong className="rv-stat-value">{item.value}</strong>
          {item.hint ? <span className="rv-stat-hint">{item.hint}</span> : null}
        </article>
      ))}
    </section>
  )
}

export default ReviewStats
