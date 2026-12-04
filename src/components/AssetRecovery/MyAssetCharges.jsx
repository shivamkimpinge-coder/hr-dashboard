import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import useApi from '../../hooks/useApi'
import ArStats from './ArStats'
import StatusBadge from './StatusBadge'
import ChargeDetailModal from './ChargeDetailModal'
import DisputeModal from './DisputeModal'
import PaymentResultModal from './PaymentResultModal'
import { PAYMENT_STATUS, formatDate, formatMoney, isOverdue, isPayable } from './assetStore'
import './asset.css'

const VERIFY_EVERY_MS = 2000 // how often we ask the backend (which asks Stripe) right after paying
const VERIFY_TRIES = 20 // ~40 seconds
const LIVE_REFRESH_MS = 20000 // quiet background refresh so new charges/status changes appear
const RELOAD_AFTER_S = 3 // success screen, then the page reloads on its own

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function MyAssetCharges() {
  const {
    listMyAssetRecoveries, listMyAssetTransactions, startAssetCheckout, verifyAssetCheckout,
    raiseAssetDispute, downloadAssetReceipt, downloadAssetEvidence,
  } = useApi()
  const [searchParams, setSearchParams] = useSearchParams()

  const [mine, setMine] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [disputeId, setDisputeId] = useState(null)
  const [paying, setPaying] = useState(null)
  const [result, setResult] = useState(null) // { phase, id, charge }
  const [seconds, setSeconds] = useState(RELOAD_AFTER_S)

  const mounted = useRef(true)
  const handledReturn = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async () => {
    try {
      const [charges, tx] = await Promise.all([listMyAssetRecoveries(), listMyAssetTransactions()])
      if (!mounted.current) return []
      setMine(charges.recoveries || [])
      setHistory(tx.transactions || [])
      setError('')
      return charges.recoveries || []
    } catch (err) {
      if (mounted.current) setError(err.message)
      return []
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [listMyAssetRecoveries, listMyAssetTransactions])

  useEffect(() => {
    load()
  }, [load])

  // Quiet background refresh (no spinner) while the tab is visible.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, LIVE_REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  // ---- Coming back from Stripe ------------------------------------------------
  // The URL only says "the customer left Stripe". The backend asks Stripe whether
  // the session was really paid (and checks the amount); only then does the
  // status become Paid. We keep asking for ~40s, then fall back to a friendly
  // "still waiting" screen — the webhook can still finish the job later.
  const confirmPayment = useCallback(
    async (id) => {
      setResult({ phase: 'confirming', id })
      for (let i = 0; i < VERIFY_TRIES && mounted.current; i += 1) {
        try {
          const data = await verifyAssetCheckout(id)
          if (data.paymentStatus === PAYMENT_STATUS.PAID) {
            await load()
            if (mounted.current) setResult({ phase: 'success', id, charge: data.recovery })
            return
          }
          if (data.paymentStatus === PAYMENT_STATUS.PROCESSING) {
            await load()
            if (mounted.current) setResult({ phase: 'processing', id, charge: data.recovery })
            return
          }
          if (data.outcome === 'expired' || data.outcome === 'no-session') {
            await load()
            if (mounted.current) setResult({ phase: 'cancelled', id, charge: data.recovery })
            return
          }
        } catch {
          /* not confirmed yet (or a brief network hiccup): keep trying */
        }
        await wait(VERIFY_EVERY_MS)
      }
      if (mounted.current) {
        await load()
        setResult({ phase: 'timeout', id })
      }
    },
    [verifyAssetCheckout, load]
  )

  const returned = searchParams.get('payment')
  const returnedId = searchParams.get('request')
  useEffect(() => {
    // Handle each return exactly once. Clearing the URL params re-runs this
    // effect, so the work must not be tied to its cleanup.
    if (!returned || handledReturn.current) return
    handledReturn.current = true
    setSearchParams({}, { replace: true })

    if (returned === 'cancelled') {
      setResult({ phase: 'cancelled', id: returnedId })
      load()
    } else if (returned === 'success' && returnedId) {
      confirmPayment(returnedId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returned])

  // After a successful payment: count down, then reload the page so it shows
  // the fresh "Paid" state from the server.
  useEffect(() => {
    if (result?.phase !== 'success') return undefined
    setSeconds(RELOAD_AFTER_S)
    const tick = setInterval(() => setSeconds((s) => Math.max(s - 1, 0)), 1000)
    const reload = setTimeout(() => window.location.replace(window.location.pathname), RELOAD_AFTER_S * 1000)
    return () => {
      clearInterval(tick)
      clearTimeout(reload)
    }
  }, [result?.phase])

  const due = mine.filter((c) => [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.FAILED, PAYMENT_STATUS.PROCESSING].includes(c.paymentStatus))
  const disputed = mine.filter((c) => c.paymentStatus === PAYMENT_STATUS.DISPUTED)
  const paidTx = history.filter((t) => t.status === 'Paid')
  const sum = (list) => list.reduce((s, c) => s + Number(c.amount || 0), 0)
  const byId = useMemo(() => Object.fromEntries(mine.map((c) => [c.id, c])), [mine])

  const stats = [
    { label: 'Amount due', value: formatMoney(sum(due)), icon: '💳', tone: 'red', hint: `${due.filter(isOverdue).length} overdue` },
    { label: 'Pending charges', value: due.length, icon: '⏳', tone: 'amber' },
    { label: 'Total paid', value: formatMoney(sum(paidTx)), icon: '✅', tone: 'green', hint: `${paidTx.length} receipt${paidTx.length === 1 ? '' : 's'}` },
    { label: 'In dispute', value: disputed.length, icon: '⚖️', tone: 'orange' },
  ]

  const selected = byId[selectedId] || null
  const dispute = byId[disputeId] || null

  const pay = async (charge) => {
    setPaying(charge.id)
    try {
      const { url } = await startAssetCheckout(charge.id)
      if (!/^https:\/\/checkout\.stripe\.com\//.test(url || '')) throw new Error('Received an unexpected payment link.')
      window.location.assign(url)
    } catch (err) {
      toast.error(err.message)
      setPaying(null)
    }
  }

  const submitDispute = async (reason) => {
    try {
      await raiseAssetDispute(disputeId, reason)
      setDisputeId(null)
      toast.success('Dispute submitted. HR will review it.')
      await load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const receipt = (recoveryId) => downloadAssetReceipt(recoveryId).catch((err) => toast.error(err.message))

  const resultCharge = result ? byId[result.id] || result.charge : null

  return (
    <div className="ar-page">
      <header className="ar-header">
        <div>
          <p className="ar-eyebrow">Assets</p>
          <h2>My Asset Charges</h2>
          <p className="ar-subtitle">Recovery charges HR has approved for company assets that were damaged or lost.</p>
        </div>
        <span className="ar-live" title="This page refreshes itself every few seconds"><i /> Live</span>
      </header>

      {due.length ? (
        <div className="ar-alert" role="status">
          <span>🔔</span>
          <div>
            <strong>You have {due.length} recovery charge{due.length > 1 ? 's' : ''} to pay</strong>
            <small>Total {formatMoney(sum(due))}{due.some(isOverdue) ? ' · some are overdue' : ''}</small>
          </div>
        </div>
      ) : null}

      <ArStats items={stats} />
      {error ? <div className="ar-error">{error}</div> : null}

      <section>
        <h3 className="ar-h3">Pending recovery charges</h3>
        {loading ? (
          <p className="ar-loading">Loading your charges...</p>
        ) : due.length === 0 ? (
          <div className="ar-empty"><span>🎉</span><h4>Nothing to pay</h4><p>You have no outstanding asset charges.</p></div>
        ) : (
          <div className="ar-cards">
            {due.map((c) => (
              <article className={`ar-card${isOverdue(c) ? ' is-overdue' : ''}`} key={c.id}>
                <header>
                  <div><strong>{c.assetName}</strong><div className="ar-meta">{c.assetId} · {c.assetType}</div></div>
                  <StatusBadge status={c.paymentStatus} />
                </header>
                <div className="ar-card-amount">{formatMoney(c.amount)}</div>
                <p className="ar-card-text"><b>{c.incidentType}:</b> {c.description}</p>
                <div className={`ar-meta${isOverdue(c) ? ' ar-overdue' : ''}`}>Due {formatDate(c.dueDate)}{isOverdue(c) ? ' · Overdue' : ''}</div>
                <footer>
                  <button type="button" className="ar-btn ar-btn--ghost" onClick={() => setSelectedId(c.id)}>Details</button>
                  {isPayable(c) ? (
                    <button type="button" className="ar-btn ar-btn--primary" disabled={paying === c.id} onClick={() => pay(c)}>
                      {paying === c.id ? 'Opening Stripe…' : 'Pay now'}
                    </button>
                  ) : (
                    <span className="ar-meta">Processing…</span>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>

      {disputed.length ? (
        <section>
          <h3 className="ar-h3">Disputed</h3>
          <div className="ar-cards">
            {disputed.map((c) => (
              <article className="ar-card" key={c.id}>
                <header><div><strong>{c.assetName}</strong><div className="ar-meta">{c.assetId}</div></div><StatusBadge status={c.paymentStatus} /></header>
                <div className="ar-card-amount">{formatMoney(c.amount)}</div>
                <p className="ar-card-text">Waiting for HR to review your dispute.</p>
                <footer><button type="button" className="ar-btn ar-btn--ghost" onClick={() => setSelectedId(c.id)}>Details</button></footer>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <h3 className="ar-h3">Payment history</h3>
        {history.length === 0 ? (
          <div className="ar-empty ar-empty--small"><p>No payments yet.</p></div>
        ) : (
          <div className="ar-table-wrap">
            <table className="ar-table">
              <thead><tr><th>Receipt</th><th>Asset</th><th>Amount</th><th>Date</th><th>Status</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {history.map((t) => {
                  const c = byId[t.recoveryId]
                  return (
                    <tr key={t.id}>
                      <td><strong>{t.receiptNo || '—'}</strong>{t.failureReason ? <div className="ar-meta">{t.failureReason}</div> : null}</td>
                      <td><div className="ar-name">{c?.assetName || '—'}</div><div className="ar-meta">{c?.assetId}</div></td>
                      <td><strong>{formatMoney(t.amount)}</strong></td>
                      <td>{formatDate(t.paidAt || t.createdAt)}</td>
                      <td><StatusBadge status={t.status} /></td>
                      <td className="ar-actions">
                        {c ? <button type="button" className="ar-btn ar-btn--ghost" onClick={() => setSelectedId(c.id)}>View</button> : null}
                        {t.status === 'Paid' || t.status === 'Refunded' ? (
                          <button type="button" className="ar-btn ar-btn--primary" onClick={() => receipt(t.recoveryId)}>⬇ Receipt</button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ChargeDetailModal
        charge={selected}
        showEmployee={false}
        onClose={() => setSelectedId(null)}
        onDownloadEvidence={(c, e) => downloadAssetEvidence(c.id, e.id, e.name).catch((err) => toast.error(err.message))}
        actions={selected ? (
          <>
            <button type="button" className="ar-btn ar-btn--ghost" onClick={() => setSelectedId(null)}>Close</button>
            {isPayable(selected) ? (
              <>
                <button type="button" className="ar-btn ar-btn--danger" onClick={() => { setSelectedId(null); setDisputeId(selected.id) }}>Dispute</button>
                <button type="button" className="ar-btn ar-btn--primary" disabled={paying === selected.id} onClick={() => pay(selected)}>
                  {paying === selected.id ? 'Opening Stripe…' : `Pay ${formatMoney(selected.amount)}`}
                </button>
              </>
            ) : null}
            {selected.paymentStatus === PAYMENT_STATUS.PAID || selected.paymentStatus === PAYMENT_STATUS.REFUNDED ? (
              <button type="button" className="ar-btn ar-btn--primary" onClick={() => receipt(selected.id)}>⬇ Download receipt</button>
            ) : null}
          </>
        ) : null}
      />
      {dispute ? <DisputeModal charge={dispute} onClose={() => setDisputeId(null)} onSubmit={submitDispute} /> : null}

      {result ? (
        <PaymentResultModal
          phase={result.phase}
          charge={resultCharge}
          seconds={seconds}
          onClose={() => setResult(null)}
          onRefresh={() => window.location.replace(window.location.pathname)}
          onReceipt={() => result.id && receipt(result.id)}
          onRetry={() => {
            if (result.phase === 'cancelled' && resultCharge && isPayable(resultCharge)) {
              setResult(null)
              pay(resultCharge)
            } else {
              confirmPayment(result.id)
            }
          }}
        />
      ) : null}
    </div>
  )
}

export default MyAssetCharges
