import { Link } from 'react-router-dom'

const variantClass = {
  primary: 'primary-btn',
  secondary: 'secondary-btn',
  view: 'action-btn action-btn-view',
  edit: 'action-btn action-btn-edit',
  delete: 'action-btn action-btn-delete',
  approve: 'action-btn action-btn-edit',
  reject: 'action-btn action-btn-delete',
  warn: 'action-btn action-btn-warn',
  logout: 'sidebar-logout',
  close: 'close-btn',
  // danger: 'btn btn-danger',
}

function Button({ variant = 'primary', to, type = 'button', onClick, children, className = '', loading = false, disabled = false, ...rest }) {
  const classes = `${variantClass[variant] || variantClass.primary} ${className}`.trim()

  if (to) {
    return (
      <Link to={to} className={classes} aria-disabled={disabled || loading || undefined}
        tabIndex={disabled || loading ? -1 : undefined}
        onClick={(event) => {
          if (disabled || loading) event.preventDefault()
          else onClick?.(event)
        }} {...rest}>
        {loading ? <span className="app-loading-spinner app-button-spinner" aria-hidden="true" /> : null}
        {children}
      </Link>
    )
  }

  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading ? <span className="app-loading-spinner app-button-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

export default Button
