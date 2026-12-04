import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import useApi from '../../hooks/useApi'
import useEmployeeDirectory from '../../utils/Performance/useEmployeeDirectory'
import ArStats from './ArStats'
import ChargeTable from './ChargeTable'
import ChargeFormModal from './ChargeFormModal'
import ChargeDetailModal from './ChargeDetailModal'
import { APPROVAL, PAYMENT_STATUS, PAYMENT_STATUSES, formatMoney } from './assetStore'
import './asset.css'

const TABS = [
  { id: 'all', label: 'All records', test: () => true },
  { id: 'approval', label: 'Pending approval', test: (c) => c.approval === APPROVAL.PENDING },
  { id: 'outstanding', label: 'Outstanding', test: (c) => c.approval === APPROVAL.APPROVED && [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.FAILED].includes(c.paymentStatus) },
  { id: 'paid', label: 'Paid', test: (c) => c.paymentStatus === PAYMENT_STATUS.PAID || c.paymentStatus === PAYMENT_STATUS.REFUNDED },
  { id: 'disputed', label: 'Disputed', test: (c) => c.paymentStatus === PAYMENT_STATUS.DISPUTED },
]

function AssetRecoveryAdmin({ currentUser }) {
  const {
    listAssetRecoveries, getAssetSummary, listAssetTransactions, createAssetRecovery, updateAssetRecovery,
    approveAssetRecovery, rejectAssetRecovery, resolveAssetDispute, refundAssetRecovery, uploadAssetEvidence, downloadAssetEvidence,
  } = useApi()
  const { employees } = useEmployeeDirectory(currentUser)
  const myId = currentUser?.id || currentUser?._id
  const isAdmin = currentUser?.role === 'Admin'

  const [charges, setCharges] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [payment, setPayment] = useState('')
  const [form, setForm] = useState(undefined) // undefined = closed, null = create, object = edit
  const [selectedId, setSelectedId] = useState(null)
  const [transactions, setTransactions] = useState([])

  const load = useCallback(async () => {
    try {
      const [list, stats] = await Promise.all([listAssetRecoveries(), getAssetSummary()])
      setCharges(list.recoveries || [])
      setSummary(stats.summary || null)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [listAssetRecoveries, getAssetSummary])

  useEffect(() => {
    load()
  }, [load])

  // Quiet background refresh (no spinner) so payments and disputes show up
  // here without anyone reloading the page.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, 15000)
    return () => clearInterval(timer)
  }, [load])

  const selected = charges.find((c) => c.id === selectedId) || null

  // Payment attempts for the open record (refetched whenever the record changes).
  useEffect(() => {
    let cancelled = false
    if (!selectedId) {
      setTransactions([])
      return undefined
    }
    listAssetTransactions({ recovery: selectedId })
      .then((data) => !cancelled && setTransactions(data.transactions || []))
      .catch(() => !cancelled && setTransactions([]))
    return () => {
      cancelled = true
    }
  }, [selectedId, selected?.paymentStatus, listAssetTransactions])

  const stats = useMemo(() => {
    const s = summary || {}
    return [
      { label: 'Total requests', value: s.total ?? '—', icon: '📋', tone: 'purple', hint: `${s.disputed ?? 0} disputed` },
      { label: 'Pending approval', value: s.pendingApproval ?? '—', icon: '⏳', tone: 'amber', hint: 'need a decision' },
      { label: 'Total recovered', value: formatMoney(s.recovered), icon: '✅', tone: 'green', hint: `${s.paidCount ?? 0} payments` },
      { label: 'Outstanding', value: formatMoney(s.outstanding), icon: '💳', tone: 'red', hint: `${s.overdue ?? 0} overdue` },
    ]
  }, [summary])

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, charges.filter(t.test).length])), [charges])

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const test = TABS.find((t) => t.id === tab).test
    return charges.filter(
      (c) =>
        test(c) &&
        (!payment || c.paymentStatus === payment) &&
        (!q || [c.requestNumber, c.employeeName, c.employeeId, c.assetName, c.assetId].join(' ').toLowerCase().includes(q))
    )
  }, [charges, tab, search, payment])

  const act = async (fn, message) => {
    try {
      await fn()
      toast.success(message)
      await load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleSubmit = async ({ data, files }) => {
    try {
      const saved = form ? await updateAssetRecovery(form.id, data) : await createAssetRecovery(data)
      const id = saved.recovery.id
      if (files.length) {
        try {
          await uploadAssetEvidence(id, files)
        } catch (err) {
          toast.error(`Saved, but the evidence upload failed: ${err.message}`)
        }
      }
      toast.success(form ? 'Request updated.' : saved.recovery.approval === APPROVAL.APPROVED ? 'Charge created. The employee has been notified.' : 'Recovery request created. It needs approval before the employee can see it.')
      setForm(undefined)
      await load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const isOwnCharge = (c) => Boolean(myId) && c.employeeObjectId === myId

  const actionsFor = (c) => (
    <>
      <button type="button" className="ar-btn ar-btn--ghost" onClick={() => setSelectedId(null)}>Close</button>
      {c.approval === APPROVAL.PENDING ? (
        <>
          <button type="button" className="ar-btn ar-btn--ghost" onClick={() => { setSelectedId(null); setForm(c) }}>Edit</button>
          {!isOwnCharge(c) ? (
            <>
              <button type="button" className="ar-btn ar-btn--danger" onClick={() => act(() => rejectAssetRecovery(c.id), 'Request rejected.')}>Reject</button>
              <button type="button" className="ar-btn ar-btn--primary" onClick={() => act(() => approveAssetRecovery(c.id), 'Approved. The employee has been notified.')}>Approve &amp; notify employee</button>
            </>
          ) : null}
        </>
      ) : null}
      {c.paymentStatus === PAYMENT_STATUS.DISPUTED ? (
        <>
          <button type="button" className="ar-btn ar-btn--ghost" onClick={() => act(() => resolveAssetDispute(c.id, 'uphold'), 'Dispute rejected. Charge stands.')}>Reject dispute</button>
          <button type="button" className="ar-btn ar-btn--primary" onClick={() => act(() => resolveAssetDispute(c.id, 'waive'), 'Dispute accepted. Charge waived.')}>Accept &amp; waive</button>
        </>
      ) : null}
      {c.paymentStatus === PAYMENT_STATUS.PAID && isAdmin ? (
        <button
          type="button"
          className="ar-btn ar-btn--danger"
          onClick={() => {
            if (window.confirm(`Refund ${formatMoney(c.amount)} to ${c.employeeName}? This sends the money back through Stripe.`)) {
              act(() => refundAssetRecovery(c.id), 'Refund submitted. The status changes once Stripe confirms it.')
            }
          }}
        >
          Refund payment
        </button>
      ) : null}
    </>
  )

  return (
    <div className="ar-page">
      <header className="ar-header">
        <div>
          <p className="ar-eyebrow">Assets</p>
          <h2>Asset Damage &amp; Recovery</h2>
          <p className="ar-subtitle">Review damaged or lost company assets, set recovery charges and track what has been paid.</p>
        </div>
        <div className="ar-header-actions">
          <span className="ar-live" title="This page refreshes itself every few seconds"><i /> Live</span>
          <button type="button" className="ar-btn ar-btn--primary" onClick={() => setForm(null)}>+ New recovery charge</button>
        </div>
      </header>

      <ArStats items={stats} />

      <nav className="ar-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`ar-tab${tab === t.id ? ' is-active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label} <span className="ar-count">{counts[t.id]}</span>
          </button>
        ))}
      </nav>

      <div className="ar-filters">
        <input className="ar-input ar-search" type="search" placeholder="Search by employee, asset or request ID…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <select className="ar-input" value={payment} onChange={(e) => setPayment(e.target.value)} aria-label="Payment status">
          <option value="">All payment statuses</option>
          {PAYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {error ? <div className="ar-error">{error}</div> : null}

      {loading ? (
        <p className="ar-loading">Loading recovery records...</p>
      ) : list.length === 0 ? (
        <div className="ar-empty"><span>📦</span><h4>No records found</h4><p>{charges.length ? 'Try a different tab or clear the filters.' : 'Create the first recovery charge to get started.'}</p></div>
      ) : (
        <ChargeTable
          charges={list}
          onOpen={(c) => setSelectedId(c.id)}
          onApprove={(c) => (isOwnCharge(c) ? toast.error('You cannot approve a charge raised against yourself.') : act(() => approveAssetRecovery(c.id), 'Approved. The employee has been notified.'))}
          onReject={(c) => (isOwnCharge(c) ? toast.error('You cannot reject a charge raised against yourself.') : act(() => rejectAssetRecovery(c.id), 'Request rejected.'))}
        />
      )}

      {form !== undefined ? <ChargeFormModal charge={form} employees={employees} onClose={() => setForm(undefined)} onSubmit={handleSubmit} /> : null}
      <ChargeDetailModal
        charge={selected}
        transactions={transactions}
        onClose={() => setSelectedId(null)}
        onDownloadEvidence={(c, e) => downloadAssetEvidence(c.id, e.id, e.name).catch((err) => toast.error(err.message))}
        actions={selected ? actionsFor(selected) : null}
      />
    </div>
  )
}

export default AssetRecoveryAdmin
