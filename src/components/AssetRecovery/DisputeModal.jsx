import { useState } from 'react'
import toast from 'react-hot-toast'

function DisputeModal({ charge, onClose, onSubmit }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (reason.trim().length < 10) return toast.error('Please explain your reason in a little more detail.')
    setSaving(true)
    try {
      await onSubmit(reason.trim())
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="ar-backdrop" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="ar-modal" onSubmit={submit} noValidate>
        <header className="ar-modal-head">
          <div><p className="ar-eyebrow">{charge.requestNumber}</p><h3>Dispute this charge</h3></div>
          <button type="button" className="ar-close" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="ar-modal-body">
          <p className="ar-text">Tell HR why you disagree with the charge for <strong>{charge.assetName}</strong>. Payment is paused while HR reviews it.</p>
          <label className="ar-field">
            <span>Your reason</span>
            <textarea className="ar-input" rows="4" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The device was already faulty before it was assigned to me…" />
          </label>
        </div>
        <footer className="ar-modal-foot">
          <button type="button" className="ar-btn ar-btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="ar-btn ar-btn--primary" disabled={saving}>{saving ? 'Submitting...' : 'Submit dispute'}</button>
        </footer>
      </form>
    </div>
  )
}

export default DisputeModal
