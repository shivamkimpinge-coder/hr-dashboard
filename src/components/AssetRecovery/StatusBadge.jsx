import { statusTone } from './assetStore'

function StatusBadge({ status, className = '' }) {
  return <span className={`ar-badge ar-badge--${statusTone(status)} ${className}`}>{status}</span>
}

export default StatusBadge
