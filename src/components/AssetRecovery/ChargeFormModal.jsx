import { useState } from 'react'
import toast from 'react-hot-toast'
import { ASSET_TYPES, INCIDENT_TYPES } from './assetStore'

const MAX_FILES = 6
const MAX_BYTES = 5 * 1024 * 1024

const dateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '')

// onSubmit receives { data, files } and may be async; the modal stays open
// (and the button disabled) until it settles.
function ChargeFormModal({ charge, employees, onClose, onSubmit }) {
  const isEdit = Boolean(charge)
  const existing = charge?.evidence || []
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    employeeId: charge?.employeeId || '',
    assetName: charge?.assetName || '',
    assetId: charge?.assetId || '',
    assetType: charge?.assetType || ASSET_TYPES[0],
    incidentType: charge?.incidentType || INCIDENT_TYPES[0],
    incidentDate: dateInput(charge?.incidentDate),
    description: charge?.description || '',
    amount: charge?.amount ?? '',
    dueDate: dateInput(charge?.dueDate),
    files: [],
    approveNow: true,
  })

  const set = (field) => (event) => setForm((p) => ({ ...p, [field]: event.target.value }))

  const addFiles = (event) => {
    const picked = Array.from(event.target.files || [])
    event.target.value = ''
    const tooBig = picked.find((f) => f.size > MAX_BYTES)
    if (tooBig) return toast.error(`"${tooBig.name}" is larger than 5 MB.`)
    setForm((p) => {
      const room = MAX_FILES - existing.length - p.files.length
      if (picked.length > room) toast.error(`You can attach at most ${MAX_FILES} files in total.`)
      return { ...p, files: [...p.files, ...picked.slice(0, Math.max(room, 0))] }
    })
  }

  const submit = async (event) => {
    event.preventDefault()
    const employee = employees.find((e) => e.employeeId === form.employeeId)
    if (!isEdit && !employee) return toast.error('Please choose an employee.')
    if (!form.assetName.trim() || !form.assetId.trim()) return toast.error('Asset name and asset ID are required.')
    if (!form.incidentDate) return toast.error('Please enter the incident date.')
    if (!form.description.trim()) return toast.error('Please describe what happened.')
    if (!(Number(form.amount) >= 0.5)) return toast.error('Recovery amount must be at least $0.50.')
    if (!form.dueDate) return toast.error('Please set a payment due date.')

    setSaving(true)
    try {
      await onSubmit({
        data: {
          assetName: form.assetName.trim(),
          assetId: form.assetId.trim(),
          assetType: form.assetType,
          incidentType: form.incidentType,
          incidentDate: new Date(form.incidentDate).toISOString(),
          description: form.description.trim(),
          amount: Number(form.amount),
          dueDate: new Date(form.dueDate).toISOString(),
          ...(isEdit ? {} : { employeeId: employee.employeeId, approveNow: form.approveNow }),
        },
        files: form.files,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="ar-backdrop" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="ar-modal ar-modal--wide" onSubmit={submit} noValidate>
        <header className="ar-modal-head">
          <div>
            <p className="ar-eyebrow">Recovery request</p>
            <h3>{isEdit ? `Edit ${charge.requestNumber}` : 'Create recovery charge'}</h3>
          </div>
          <button type="button" className="ar-close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="ar-modal-body ar-form-grid">
          {!isEdit ? (
            <label className="ar-field ar-span2">
              <span>Employee</span>
              <select className="ar-input" value={form.employeeId} onChange={set('employeeId')}>
                <option value="">Select an employee</option>
                {employees.map((e) => (
                  <option key={e._id || e.employeeId} value={e.employeeId}>{e.name} ({e.employeeId})</option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="ar-field"><span>Asset name</span><input className="ar-input" placeholder="e.g. Dell Latitude 5420" value={form.assetName} onChange={set('assetName')} /></label>
          <label className="ar-field"><span>Asset ID</span><input className="ar-input" placeholder="e.g. AST-2041" value={form.assetId} onChange={set('assetId')} /></label>
          <label className="ar-field"><span>Asset type</span>
            <select className="ar-input" value={form.assetType} onChange={set('assetType')}>{ASSET_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <label className="ar-field"><span>What happened</span>
            <select className="ar-input" value={form.incidentType} onChange={set('incidentType')}>{INCIDENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <label className="ar-field"><span>Incident date</span><input className="ar-input" type="date" value={form.incidentDate} onChange={set('incidentDate')} /></label>
          <label className="ar-field"><span>Payment due date</span><input className="ar-input" type="date" value={form.dueDate} onChange={set('dueDate')} /></label>
          <label className="ar-field"><span>Recovery amount (USD)</span><input className="ar-input" type="number" min="0.5" step="0.01" placeholder="0.00" value={form.amount} onChange={set('amount')} /></label>

          <label className="ar-field ar-span2">
            <span>Description</span>
            <textarea className="ar-input" rows="3" maxLength={2000} placeholder="Describe the damage or loss…" value={form.description} onChange={set('description')} />
          </label>

          <div className="ar-field ar-span2">
            <span>Supporting evidence</span>
            <label className="ar-drop">
              <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={addFiles} hidden />
              <strong>Click to attach photos or documents</strong>
              <small>JPG, PNG, WebP or PDF · up to 6 files · 5 MB each</small>
            </label>
            {existing.length || form.files.length ? (
              <ul className="ar-files">
                {existing.map((e) => (<li key={e.id}>📎 {e.name}</li>))}
                {form.files.map((file, i) => (
                  <li key={`${file.name}-${i}`}>📎 {file.name}
                    <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setForm((p) => ({ ...p, files: p.files.filter((_, n) => n !== i) }))}>✕</button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {!isEdit ? (
            <label className="ar-approve-now ar-span2">
              <input type="checkbox" checked={form.approveNow} onChange={(e) => setForm((p) => ({ ...p, approveNow: e.target.checked }))} />
              <span>
                <strong>Approve now and notify the employee</strong>
                <small>
                  {form.approveNow
                    ? 'The employee will see this charge and get a notification straight away.'
                    : 'The employee will not see it until someone approves it from the table.'}
                </small>
              </span>
            </label>
          ) : null}
        </div>

        <footer className="ar-modal-foot">
          <button type="button" className="ar-btn ar-btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="ar-btn ar-btn--primary" disabled={saving}>{saving ? 'Saving...' : isEdit ? 'Save changes' : form.approveNow ? 'Create & notify employee' : 'Create request'}</button>
        </footer>
      </form>
    </div>
  )
}

export default ChargeFormModal
