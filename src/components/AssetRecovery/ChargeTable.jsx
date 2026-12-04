import StatusBadge from './StatusBadge'
import { formatDate, formatMoney, isOverdue } from './assetStore'

function ChargeTable({ charges, onOpen, onApprove, onReject }) {
  return (
    <div className="ar-table-wrap">
      <table className="ar-table">
        <thead>
          <tr>
            <th>Request</th><th>Employee</th><th>Asset</th><th>Incident</th><th>Amount</th><th>Approval</th><th>Payment</th><th>Due</th><th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {charges.map((c) => (
            <tr key={c.id} onClick={() => onOpen(c)} className="ar-row">
              <td><strong>{c.requestNumber}</strong></td>
              <td>
                <div className="ar-name">{c.employeeName}</div>
                <div className="ar-meta">{c.employeeId}</div>
              </td>
              <td>
                <div className="ar-name">{c.assetName}</div>
                <div className="ar-meta">{c.assetId} · {c.assetType}</div>
              </td>
              <td>{c.incidentType}<div className="ar-meta">{formatDate(c.incidentDate)}</div></td>
              <td><strong>{formatMoney(c.amount)}</strong></td>
              <td><StatusBadge status={c.approval} /></td>
              <td><StatusBadge status={c.paymentStatus} /></td>
              <td className={isOverdue(c) ? 'ar-overdue' : ''}>{formatDate(c.dueDate)}{isOverdue(c) ? <div className="ar-meta">Overdue</div> : null}</td>
              <td className="ar-actions" onClick={(e) => e.stopPropagation()}>
                {c.approval === 'Pending Approval' ? (
                  <>
                    <button type="button" className="ar-btn ar-btn--ok" onClick={() => onApprove(c)}>Approve</button>
                    <button type="button" className="ar-btn ar-btn--danger" onClick={() => onReject(c)}>Reject</button>
                  </>
                ) : (
                  <button type="button" className="ar-btn ar-btn--ghost" onClick={() => onOpen(c)}>View</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default ChargeTable
