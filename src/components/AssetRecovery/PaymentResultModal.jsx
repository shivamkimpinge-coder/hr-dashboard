import { formatMoney } from './assetStore'

// The screen shown after the employee comes back from Stripe Checkout.
//   phase: 'confirming' | 'success' | 'processing' | 'timeout' | 'cancelled'
// The parent decides the phase (it asks the backend, which asks Stripe); this
// component only renders it.
const STEPS = ['Payment submitted', 'Confirming with Stripe', 'Updating your account']

function PaymentResultModal({ phase, charge, seconds, onReceipt, onRefresh, onRetry, onClose }) {
  const amount = charge ? formatMoney(charge.amount) : null

  return (
    <div className="ar-backdrop ar-result-backdrop" role="dialog" aria-modal="true" aria-live="polite">
      <div className={`ar-result ar-result--${phase}`}>
        {phase === 'confirming' ? (
          <>
            <div className="ar-spinner" aria-hidden="true" />
            <h3>Confirming your payment</h3>
            <p className="ar-result-text">Please keep this page open. This usually takes a few seconds.</p>
            <ol className="ar-steps">
              {STEPS.map((label, i) => (
                <li key={label} className={i === 0 ? 'is-done' : i === 1 ? 'is-active' : ''}>
                  <span className="ar-step-dot">{i === 0 ? '✓' : i + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
          </>
        ) : null}

        {phase === 'success' ? (
          <>
            <div className="ar-check" aria-hidden="true">
              <svg viewBox="0 0 52 52">
                <circle className="ar-check-circle" cx="26" cy="26" r="24" fill="none" />
                <path className="ar-check-mark" fill="none" d="M14 27l8 8 16-17" />
              </svg>
            </div>
            <h3>Payment successful</h3>
            <p className="ar-result-text">Thank you. Your recovery charge is now marked <strong>Paid</strong>.</p>

            {charge ? (
              <dl className="ar-result-card">
                <div><dt>Asset</dt><dd>{charge.assetName} · {charge.assetId}</dd></div>
                <div><dt>Amount paid</dt><dd className="ar-result-amount">{amount}</dd></div>
                {charge.receiptNo ? <div><dt>Receipt</dt><dd>{charge.receiptNo}</dd></div> : null}
              </dl>
            ) : null}

            <div className="ar-result-actions">
              {charge?.receiptNo ? <button type="button" className="ar-btn ar-btn--ghost" onClick={onReceipt}>⬇ Download receipt</button> : null}
              <button type="button" className="ar-btn ar-btn--primary" onClick={onRefresh}>Refresh now</button>
            </div>

            <div className="ar-countdown" role="status">
              <div className="ar-countdown-bar"><span style={{ animationDuration: `${seconds}s` }} /></div>
              <small>Refreshing your dashboard in {seconds}s…</small>
            </div>
          </>
        ) : null}

        {phase === 'processing' ? (
          <>
            <div className="ar-result-icon ar-result-icon--blue" aria-hidden="true">⏳</div>
            <h3>Your payment is processing</h3>
            <p className="ar-result-text">
              Your bank is still confirming {amount ? <strong>{amount}</strong> : 'the payment'}. This page will show <strong>Paid</strong> as soon as it is confirmed, and you will get a notification.
            </p>
            <div className="ar-result-actions"><button type="button" className="ar-btn ar-btn--primary" onClick={onClose}>OK</button></div>
          </>
        ) : null}

        {phase === 'timeout' ? (
          <>
            <div className="ar-result-icon ar-result-icon--amber" aria-hidden="true">🕐</div>
            <h3>Still waiting for confirmation</h3>
            <p className="ar-result-text">
              We have not heard back from Stripe yet. You have not been charged twice — if your payment went through, it will appear here shortly and you will get a notification.
            </p>
            <div className="ar-result-actions">
              <button type="button" className="ar-btn ar-btn--ghost" onClick={onClose}>Close</button>
              <button type="button" className="ar-btn ar-btn--primary" onClick={onRetry}>Check again</button>
            </div>
          </>
        ) : null}

        {phase === 'cancelled' ? (
          <>
            <div className="ar-result-icon ar-result-icon--gray" aria-hidden="true">↩</div>
            <h3>Payment cancelled</h3>
            <p className="ar-result-text">No money was taken. You can pay whenever you are ready.</p>
            <div className="ar-result-actions">
              <button type="button" className="ar-btn ar-btn--ghost" onClick={onClose}>Close</button>
              {charge ? <button type="button" className="ar-btn ar-btn--primary" onClick={onRetry}>Try again</button> : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}

export default PaymentResultModal
