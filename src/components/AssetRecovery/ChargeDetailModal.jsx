import StatusBadge from './StatusBadge'
import { formatDate, formatMoney } from './assetStore'

// Shared read-only detail view. `actions` is rendered in the footer so the
// HR/Admin page and the Employee page can each supply their own buttons.
function ChargeDetailModal({ charge, onClose, actions, showEmployee = true, transactions, onDownloadEvidence }) {
  if (!charge) return null
  const rows = [
    ...(showEmployee ? [['Employee', `${charge.employeeName} · ${charge.employeeId}`]] : []),
    ['Asset', `${charge.assetName} · ${charge.assetId}`],
    ['Type', charge.assetType],
    ['Incident', `${charge.incidentType} on ${formatDate(charge.incidentDate)}`],
    ['Due date', formatDate(charge.dueDate)],
    ...(charge.createdBy ? [['Raised by', charge.createdBy]] : []),
  ]

  return (
    <div className="ar-backdrop" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ar-modal ar-modal--wide">
        <header className="ar-modal-head">
          <div>
            <p className="ar-eyebrow">{charge.requestNumber}</p>
            <h3>{charge.assetName}</h3>
            <div className="ar-badges"><StatusBadge status={charge.approval} /><StatusBadge status={charge.paymentStatus} /></div>
          </div>
          <button type="button" className="ar-close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="ar-modal-body">
          <div className="ar-amount-box">
            <span>Recovery amount</span>
            <strong>{formatMoney(charge.amount)}</strong>
          </div>

          <dl className="ar-dl">
            {rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
          </dl>

          <div className="ar-section">
            <h4>Reason</h4>
            <p className="ar-text">{charge.description}</p>
          </div>

          {charge.evidence?.length ? (
            <div className="ar-section">
              <h4>Evidence</h4>
              <ul className="ar-files">
                {charge.evidence.map((e) => (
                  <li key={e.id}>
                    📎{' '}
                    {onDownloadEvidence ? (
                      <button type="button" className="ar-link" onClick={() => onDownloadEvidence(charge, e)}>{e.name}</button>
                    ) : (
                      e.name
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {charge.disputeReason ? (
            <div className="ar-callout ar-callout--orange">
              <strong>Employee dispute{charge.disputeResolution ? ` — ${charge.disputeResolution}` : ''}</strong>
              <p>{charge.disputeReason}</p>
            </div>
          ) : null}

          {transactions?.length ? (
            <div className="ar-section">
              <h4>Payment attempts</h4>
              <ul className="ar-tx">
                {transactions.map((t) => (
                  <li key={t.id}>
                    <StatusBadge status={t.status === 'Open' ? 'Processing' : t.status === 'Expired' ? 'Pending' : t.status} />
                    <span>{formatMoney(t.amount)}</span>
                    <small>
                      {t.receiptNo ? `${t.receiptNo} · ` : ''}
                      {t.failureReason ? `${t.failureReason} · ` : ''}
                      {formatDate(t.paidAt || t.createdAt)}
                    </small>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="ar-section">
            <h4>History</h4>
            <ol className="ar-timeline">
              {(charge.history || []).map((h, i) => (
                <li key={i}><span className="ar-dot" /><div><strong>{h.label}</strong><small>{h.by} · {formatDate(h.at)}</small></div></li>
              ))}
            </ol>
          </div>
        </div>

        {actions ? <footer className="ar-modal-foot">{actions}</footer> : null}
      </div>
    </div>
  )
}

export default ChargeDetailModal
