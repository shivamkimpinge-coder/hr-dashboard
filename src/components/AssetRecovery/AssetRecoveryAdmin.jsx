import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import useApi from '../../hooks/useApi'
import ServerPagination from '../../utils/Pagination/ServerPagination'
import { LoadingRegion, LoadingState } from '../../utils/Loading/LoadingState'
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
  const myId = currentUser?.id || currentUser?._id
  const isAdmin = currentUser?.role === 'Admin'

  const requestId = useRef(0)
  const [charges, setCharges] = useState([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState({})
  const [searchTerm, setSearchTerm] = useState('')
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [payment, setPayment] = useState('')
  const [form, setForm] = useState(undefined) // undefined = closed, null = create, object = edit
  const [selectedId, setSelectedId] = useState(null)
  const [transactions, setTransactions] = useState([])

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setSearchTerm(search.trim()) }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async () => {
    const id = ++requestId.current
    try {
      const [list, stats] = await Promise.all([listAssetRecoveries({ tab, payment: payment || undefined, q: searchTerm || undefined, page, limit: pageSize }), getAssetSummary()])
      if (id !== requestId.current) return
      if (page > (list.totalPages || 1)) { setPage(list.totalPages || 1); return }
      setCharges(list.recoveries || [])
      setTotal(list.total || 0)
      setCounts(list.counts || {})
      setSummary(stats.summary || null)
      setError('')
    } catch (err) {
      if (id === requestId.current) setError(err.message)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [listAssetRecoveries, getAssetSummary, tab, payment, searchTerm, page, pageSize])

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
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`ar-tab${tab === t.id ? ' is-active' : ''}`} onClick={() => { setPage(1); setTab(t.id) }}>
            {t.label} <span className="ar-count">{counts[t.id] ?? 0}</span>
          </button>
        ))}
      </nav>

      <div className="ar-filters">
        <input className="ar-input ar-search" type="search" placeholder="Search by employee, asset or request ID…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <select className="ar-input" value={payment} onChange={(e) => { setPage(1); setPayment(e.target.value) }} aria-label="Payment status">
          <option value="">All payment statuses</option>
          {PAYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {error ? <div className="ar-error">{error}</div> : null}

      {loading && charges.length === 0 ? (
        <LoadingState variant="table" label="Loading recovery records" rows={6} />
      ) : charges.length === 0 ? (
        <div className="ar-empty"><span>📦</span><h4>No records found</h4><p>{total === 0 && counts.all ? 'Try a different tab or clear the filters.' : 'Create the first recovery charge to get started.'}</p></div>
      ) : (
        <LoadingRegion loading={loading} label="Updating recovery records">
        <ChargeTable
          charges={charges}
          onOpen={(c) => setSelectedId(c.id)}
          onApprove={(c) => (isOwnCharge(c) ? toast.error('You cannot approve a charge raised against yourself.') : act(() => approveAssetRecovery(c.id), 'Approved. The employee has been notified.'))}
          onReject={(c) => (isOwnCharge(c) ? toast.error('You cannot reject a charge raised against yourself.') : act(() => rejectAssetRecovery(c.id), 'Request rejected.'))}
        />
        </LoadingRegion>
      )}

      <ServerPagination page={page} pageSize={pageSize} total={total} label="recovery records"
        onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size) }} />

      {form !== undefined ? <ChargeFormModal charge={form} onClose={() => setForm(undefined)} onSubmit={handleSubmit} /> : null}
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
