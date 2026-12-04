function ArStats({ items }) {
  return (
    <section className="ar-stats">
      {items.map((item) => (
        <article className={`ar-stat ar-stat--${item.tone}`} key={item.label}>
          <span className="ar-stat-icon" aria-hidden="true">{item.icon}</span>
          <div>
            <span className="ar-stat-label">{item.label}</span>
            <strong className="ar-stat-value">{item.value}</strong>
            {item.hint ? <span className="ar-stat-hint">{item.hint}</span> : null}
          </div>
        </article>
      ))}
    </section>
  )
}

export default ArStats
