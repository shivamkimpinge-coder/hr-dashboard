export function LoadingState({ label = 'Loading content', variant = 'cards', rows = 4 }) {
  if (variant === 'inline') {
    return <span className="app-loading-inline" role="status"><span className="app-loading-spinner" aria-hidden="true" />{label}</span>
  }

  return (
    <div className={`app-loading-state app-loading-state--${variant}`} role="status" aria-label={label}>
      <span className="app-loading-sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="app-loading-placeholder" aria-hidden="true" key={index}>
          <span className="app-loading-shape app-loading-shape--title" />
          <span className="app-loading-shape app-loading-shape--body" />
          <span className="app-loading-shape app-loading-shape--short" />
        </div>
      ))}
    </div>
  )
}

export function LoadingRegion({ loading, label = 'Updating content', children, className = '' }) {
  return (
    <div className={`app-loading-region ${className}`.trim()} aria-busy={loading}>
      {children}
      {loading ? (
        <div className="app-loading-overlay" role="status">
          <span className="app-loading-spinner" aria-hidden="true" />
          <span>{label}</span>
        </div>
      ) : null}
    </div>
  )
}

export function TableLoadingRow({ columns, label, rows = 5 }) {
  return <tr><td colSpan={columns}><LoadingState variant="table" rows={rows} label={label} /></td></tr>
}
