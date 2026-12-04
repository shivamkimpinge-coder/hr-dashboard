// Constants and display helpers for the Asset Damage & Recovery module.
// All data comes from the backend (/api/asset-recovery) through useApi.

export const PAYMENT_STATUS = {
  PENDING: 'Pending',
  UNPAID: 'Unpaid',
  PROCESSING: 'Processing',
  PAID: 'Paid',
  FAILED: 'Failed',
  REFUNDED: 'Refunded',
  DISPUTED: 'Disputed',
}
export const PAYMENT_STATUSES = Object.values(PAYMENT_STATUS)

export const APPROVAL = { PENDING: 'Pending Approval', APPROVED: 'Approved', REJECTED: 'Rejected' }

export const ASSET_TYPES = ['Laptop', 'Desktop', 'Monitor', 'Keyboard', 'Mouse', 'Mobile Phone', 'Tablet', 'Headset', 'Other']
export const INCIDENT_TYPES = ['Damaged', 'Lost', 'Broken']

// Tone used by the status badge (CSS: ar-badge--<tone>).
export const statusTone = (status) =>
  ({
    Paid: 'green', Approved: 'green',
    Pending: 'amber', 'Pending Approval': 'amber', Processing: 'blue',
    Unpaid: 'purple', Failed: 'red', Rejected: 'red', Disputed: 'orange', Refunded: 'gray',
  })[status] || 'gray'

export const formatMoney = (value) =>
  `$${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export const isOverdue = (c) =>
  c.approval === APPROVAL.APPROVED &&
  [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.FAILED].includes(c.paymentStatus) &&
  Boolean(c.dueDate) &&
  new Date(c.dueDate) < new Date()

export const isPayable = (c) => c.approval === APPROVAL.APPROVED && [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.FAILED].includes(c.paymentStatus)
