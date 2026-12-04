import { formatMoney } from './assetStore'

// PLACEHOLDER for the Stripe-hosted page. In production the browser is
// redirected to Stripe Checkout and the webhook marks the charge Paid —
// the buttons here only let the UI show each outcome.
function CheckoutPreviewModal({ charge, onSuccess, onFail, onCancel }) {
  return (
    <div className="ar-backdrop" role="dialog" aria-modal="true">
      <div className="ar-modal ar-checkout">
        <div className="ar-checkout-bar"><span>🔒 Secure checkout</span><small>Stripe Checkout (preview)</small></div>
        <div className="ar-modal-body">
          <p className="ar-eyebrow">Pay recovery charge</p>
          <h3>{charge.assetName}</h3>
          <div className="ar-amount-box"><span>Total due</span><strong>{formatMoney(charge.amount)}</strong></div>
          <div className="ar-fake-card">
            <div className="ar-fake-line" /><div className="ar-fake-row"><div className="ar-fake-line" /><div className="ar-fake-line" /></div>
          </div>
          <p className="ar-preview-note">This is a design preview. No real payment is taken. Choose an outcome to see how the page reacts.</p>
        </div>
        <footer className="ar-modal-foot ar-modal-foot--stack">
          <button type="button" className="ar-btn ar-btn--primary" onClick={onSuccess}>Simulate successful payment</button>
          <button type="button" className="ar-btn ar-btn--danger" onClick={onFail}>Simulate failed payment</button>
          <button type="button" className="ar-btn ar-btn--ghost" onClick={onCancel}>Cancel and go back</button>
        </footer>
      </div>
    </div>
  )
}

export default CheckoutPreviewModal
